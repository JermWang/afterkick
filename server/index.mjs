// Afterkick server: the site, its public data API, launch preparation, trade quotes, and the engine (engine.mjs).
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { extname, resolve, sep, join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { getAddress, isAddress, parseEther, formatEther, verifyMessage, toHex } from 'viem';
import { cfg, missing } from './config.mjs';
import { openStore } from './store.mjs';
import { makeChain } from './elysium.mjs';
import { makeEngine } from './engine.mjs';
import { ABI, ADDR, ELYSIUM_ID, PUBLIC_RPC, EXPLORER, SUPPLY } from './chain.mjs';
import { signLaunch, launchCalldata, lineupText } from './launchsig.mjs';
import * as hl from './hl.mjs';
import * as relay from './relay.mjs';
import { startAutoDeploy } from './autodeploy.mjs';

const root = resolve(import.meta.dirname, '../public');
const imgDir = join(cfg.dataDir, 'img'); mkdirSync(imgDir, { recursive: true });
const store = openStore(cfg.dataDir);
const ely = makeChain(cfg);
const engine = makeEngine({ cfg, store, ely });
const S = () => store.s;
const H = n => Number(formatEther(BigInt(n)));

// ------------------------------------------------------------------ launcher settings (read from the chain, cached)
let LCFG = null, LCFG_AT = 0, boot = null;
async function launcherCfg() {
  if (!cfg.launcher) return null;
  if (LCFG && Date.now() - LCFG_AT < 600000) return LCFG;
  try {
    const r = n => ely.pub.readContract({ address: cfg.launcher, abi: ABI.launcher, functionName: n });
    const v = {};
    for (const n of ['launchFee', 'maxFirstBuy', 'startTick', 'PROTOCOL_SHARE_BPS', 'signer', 'treasury', 'coinCount', 'owner']) v[n] = await r(n);
    LCFG = { launchFee: v.launchFee, maxFirstBuy: v.maxFirstBuy, startTick: Number(v.startTick), shareBps: Number(v.PROTOCOL_SHARE_BPS), signer: v.signer, treasury: v.treasury, count: Number(v.coinCount), owner: v.owner, startFdvHype: Math.pow(1.0001, Number(v.startTick)) * 1e9 };
    LCFG_AT = Date.now(); return LCFG;
  } catch (e) {
    console.warn('launcher settings: ' + String(e.shortMessage || e.message).slice(0, 160));
    if (LCFG) return LCFG;      // keep the last good copy
    throw e;
  }
}

// ------------------------------------------------------------------ public shapes
const priceCache = new Map();
async function price(c) {
  const k = c.token, p = priceCache.get(k);
  if (p && Date.now() - p.at < 15000) return p.v;
  const st = await ely.poolState(c.token, c.pool).catch(() => null);
  const usd = await hl.hypeUsd().catch(() => null);
  const v = st ? { hype: st.hypePerToken, usd: usd ? st.hypePerToken * usd : null, mcapHype: st.hypePerToken * 1e9, mcapUsd: usd ? st.hypePerToken * 1e9 * usd : null } : null;
  priceCache.set(k, { at: Date.now(), v }); return v;
}
function legPublic(l) {
  if (!l) return null;
  return { id: l.id, i: l.i, coin: l.coin, side: l.side, lev: l.lev, margin: l.margin, entry: l.entry, mark: l.mark ?? null, tp: l.tp, sl: l.sl, openAt: l.openAt, until: l.until, pnl: l.pnl ?? null, roe: l.roe ?? null,
    status: l.status || 'open', exit: l.exit ?? null, pnlUsd: l.pnlUsd ?? null, why: l.why || '', closedAt: l.closedAt || null, hashes: l.hashes || [] };
}
async function coinPublic(c, full) {
  const out = {
    token: c.token, symbol: c.symbol, name: c.name, image: c.image, description: c.meta && c.meta.description || '', links: { x: c.meta && c.meta.x || '', telegram: c.meta && c.meta.telegram || '', website: c.meta && c.meta.website || '' },
    creator: c.creator, feeWallet: c.feeWallet, pool: c.pool, lineup: c.lineup, turn: c.turn, rounds: c.rounds, wins: c.wins, losses: c.losses, reached: c.reached,
    leg: legPublic(c.leg), wait: c.wait, bridging: c.bridge ? c.bridge.dir : null, launchedAt: c.launchedAt, launchTx: c.launchTx, bankroll: c.hl ? c.hl.value : null, feeHype: c.hype,
    last: c.legs[0] ? { result: c.legs[0].status === 'won' ? 'win' : 'loss', coin: c.legs[0].coin, side: c.legs[0].side, lev: c.legs[0].lev, roe: c.legs[0].roe, at: c.legs[0].closedAt } : null,
    price: await price(c)
  };
  if (full) out.legs = c.legs.slice(0, 60).map(legPublic);
  return out;
}
const evPublic = e => { const c = S().coins[e.token] || {}; return { ...e, symbol: c.symbol || '', name: c.name || '', image: c.image || '' }; };

// ------------------------------------------------------------------ http helpers
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.sol': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.vtt': 'text/vtt; charset=utf-8', '.zip': 'application/zip' };
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY' };
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...SEC });
  res.end(JSON.stringify(body, (_, v) => typeof v === 'bigint' ? v.toString() : v));
}
class HttpError extends Error { constructor(status, msg, field) { super(msg); this.status = status; this.field = field; } }
const bad = (msg, field) => { throw new HttpError(400, msg, field); };
async function body(req, limit) {
  const chunks = []; let n = 0;
  for await (const ch of req) { n += ch.length; if (n > limit) throw new HttpError(413, 'Too large.'); chunks.push(ch); }
  return Buffer.concat(chunks);
}
const jsonBody = async req => { try { return JSON.parse((await body(req, 65536)).toString('utf8') || '{}'); } catch (e) { if (e instanceof HttpError) throw e; bad('Bad JSON.'); } };
const hits = new Map();
function limit(req, key, n, perMs) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean);
  const ip = xff.length ? xff[xff.length - 1] : String(req.socket.remoteAddress || ''), k = key + ':' + ip, now = Date.now();
  const L = (hits.get(k) || []).filter(t => now - t < perMs); L.push(now); hits.set(k, L);
  if (hits.size > 50000) for (const [hk, v] of hits) if (!v.length || now - v[v.length - 1] > 600000) hits.delete(hk);
  if (L.length > n) throw new HttpError(429, 'Too many requests. Try again in a minute.');
}

// ------------------------------------------------------------------ launch preparation
const IMG = [[/^\x89PNG/, 'png'], [/^\xff\xd8\xff/, 'jpg'], [/^GIF8/, 'gif'], [/^RIFF....WEBP/s, 'webp']];
const url = (v, field) => { v = String(v || '').trim(); if (!v) return ''; if (!/^https:\/\/[^\s"<>]{3,200}$/.test(v)) bad('Links must start with https://', field); return v; };
async function prepare(req) {
  if (missing().length) throw new HttpError(503, 'Launches are not open yet.');
  limit(req, 'prepare', 12, 600000);
  const raw = await body(req, 1_300_000);
  const form = await new Request('http://x/', { method: 'POST', headers: { 'content-type': req.headers['content-type'] || '' }, body: raw }).formData().catch(() => bad('Send the launch as a form.'));
  const f = k => String(form.get(k) ?? '').trim();
  const wallet = f('wallet'); if (!isAddress(wallet)) bad('Connect a wallet first.', 'wallet');
  const creator = getAddress(wallet);
  const name = f('name'); if (!name || Buffer.byteLength(name) > 32) bad('The name is 1 to 32 characters.', 'name');
  const symbol = f('symbol').replace(/^\$/, '').toUpperCase(); if (!/^[A-Z0-9]{1,10}$/.test(symbol)) bad('Ticker: 1 to 10 letters or digits.', 'symbol');
  const description = f('description').slice(0, 300);
  const x = url(f('twitter'), 'twitter'), telegram = url(f('telegram'), 'telegram'), website = url(f('website'), 'website');
  let firstBuy; try { firstBuy = parseEther(f('firstBuy') || '0'); } catch { bad('The first buy is an amount of HYPE.', 'firstBuy'); }
  const L = await launcherCfg();
  if (firstBuy < 0n || firstBuy > L.maxFirstBuy) bad(`The first buy can be up to ${H(L.maxFirstBuy)} HYPE.`, 'firstBuy');
  let lineup; try { lineup = JSON.parse(f('lineup') || '[]'); } catch { bad('The lineup did not read.', 'lineup'); }
  if (!Array.isArray(lineup) || !lineup.length || lineup.length > 10) bad('Link 1 to 10 Hyperliquid perps.', 'lineup');
  const mk = await hl.markets(), seen = new Set();
  lineup = lineup.map(l => {
    const m = mk.find(x => x.coin.toUpperCase() === String(l && l.coin || '').toUpperCase()); if (!m) bad(`${l && l.coin} is not a live Hyperliquid perp.`, 'lineup');
    if (seen.has(m.coin)) bad(`${m.coin} is in the lineup twice.`, 'lineup'); seen.add(m.coin);
    const side = String(l.side); if (side !== 'long' && side !== 'short') bad(`Pick long or short for ${m.coin}.`, 'lineup');
    const lev = Number(l.lev), top = Math.min(cfg.round.levMax, m.maxLev); if (!Number.isInteger(lev) || lev < 1 || lev > top) bad(`${m.coin} leverage is 1x to ${top}x.`, 'lineup');
    return { coin: m.coin, side, lev };
  });
  const file = form.get('image'); if (!file || typeof file.arrayBuffer !== 'function' || !file.size) bad('Add a coin image.', 'image');
  const img = Buffer.from(await file.arrayBuffer()), kind = IMG.find(([re]) => re.test(img.subarray(0, 12).toString('latin1')));
  if (!kind) bad('Use a PNG, JPG, GIF or WebP image.', 'image');
  if (img.length > 1_000_000) bad('The image is too large (1 MB at most).', 'image');
  const sha = createHash('sha256').update(img).digest('hex'), imgName = sha + '.' + kind[1];
  const site = cfg.site;
  const meta = JSON.stringify({ image: site + '/img/' + imgName, sha256: sha, description, x, telegram, website });
  if (meta.length > 1500) bad('The description and links are too long together.', 'description');

  // a fresh fee wallet: the next index whose address no coin uses (checked on-chain), saved before it is handed out
  const bal0 = await ely.pub.getBalance({ address: creator });
  if (bal0 < L.launchFee + firstBuy) throw new HttpError(402, `Not enough HYPE on Elysium: this launch needs ${H(L.launchFee + firstBuy)} HYPE plus gas; the wallet holds ${H(bal0)}.`);
  const known = new Set(Object.values(S().coins).map(c => c.feeWallet));
  let index, feeWallet;
  for (;;) {
    index = S().nextIndex++; feeWallet = ely.coinAccount(index).address;
    if (!known.has(feeWallet) && !await ely.pub.readContract({ address: cfg.launcher, abi: ABI.launcher, functionName: 'feeWalletUsed', args: [feeWallet] })) break;
  }
  store.save(true);
  const salt = toHex(randomBytes(32)), deadline = Math.floor(Date.now() / 1000) + 30 * 60;
  const p = { creator, feeWallet, name, symbol, lineup: lineupText(lineup), meta, salt, deadline };
  const signature = await signLaunch(ely.signer, cfg.launcher, p);
  const data = launchCalldata(p, signature), value = L.launchFee + firstBuy;
  const token = await ely.pub.readContract({ address: cfg.launcher, abi: ABI.launcher, functionName: 'predictToken', args: [{ feeWallet, name, symbol, lineup: p.lineup, meta, salt, deadline: BigInt(deadline) }] });
  // a dry run before the wallet opens: a launch that would fail never reaches the wallet
  const bal = await ely.pub.getBalance({ address: creator });
  if (bal < value) throw new HttpError(402, `Not enough HYPE on Elysium: this launch needs ${H(value)} HYPE plus gas; the wallet holds ${H(bal)}.`);
  let gas; try { gas = await ely.pub.estimateGas({ account: creator, to: cfg.launcher, data, value }); }
  catch (e) { throw new HttpError(400, 'This launch would fail on Elysium right now, so your wallet was not asked to sign: ' + String(e.shortMessage || e.message).slice(0, 160)); }
  if (!existsSync(join(imgDir, imgName))) writeFileSync(join(imgDir, imgName), img);
  for (const [k, v] of Object.entries(S().prepared)) if (Date.now() - v.at > 2 * 864e5) delete S().prepared[k];
  S().prepared[salt] = { index, feeWallet, creator, name, symbol, lineup: p.lineup, meta, at: Date.now() };
  store.save(true);
  return { to: cfg.launcher, data, value: toHex(value), gas: toHex(gas * 13n / 10n), chainId: toHex(ELYSIUM_ID), token, feeWallet, salt, deadline, launchFee: H(L.launchFee), firstBuy: H(firstBuy), lineup, image: site + '/img/' + imgName };
}

// ------------------------------------------------------------------ live check (cached; exercises every real integration)
let LIVE = null, LIVE_AT = 0, LIVE_P = null;
async function live() {
  if (LIVE && Date.now() - LIVE_AT < 30000) return LIVE;
  if (LIVE_P) return LIVE_P;
  LIVE_P = (async () => {
    const t = async (name, fn) => { const t0 = Date.now(); try { const result = await fn(); return { name, ok: true, ms: Date.now() - t0, result }; } catch (e) { return { name, ok: false, ms: Date.now() - t0, error: String(e.shortMessage || e.message).slice(0, 200) }; } };
    const L = await launcherCfg().catch(() => null);
    const user = L ? L.treasury : '0x000000000000000000000000000000000000dEaD';
    const checks = await Promise.all([
      t('Elysium RPC', async () => { const [id, b] = await Promise.all([ely.pub.getChainId(), ely.pub.getBlockNumber()]); return { chainId: id, block: Number(b) }; }),
      t('Afterkick launcher', async () => { if (!L) throw new Error('not deployed yet'); return { address: cfg.launcher, coins: L.count, launchFeeHype: H(L.launchFee), treasuryShareBps: L.shareBps, signer: L.signer, treasury: L.treasury, owner: L.owner }; }),
      t('Uniswap v3 QuoterV2: 1 HYPE quoted against the first Afterkick coin', async () => {
        const c = Object.values(S().coins)[0]; if (!c) return { note: 'no coin launched yet', whype: ADDR.whype };
        const out = await ely.quote(ADDR.whype, c.token, parseEther('1')); return { coin: c.symbol, tokensFor1Hype: H(out) };
      }),
      t('Hyperliquid markets', async () => { const m = await hl.markets(); const h = m.find(x => x.coin === 'HYPE'); return { perps: m.length, hypeMark: h && h.mark }; }),
      t('Relay quote: 1 HYPE on Elysium -> USDC on Hyperliquid', async () => relay.summary(await relay.quote({ user, from: 'elysium', to: 'hyperliquid', amount: parseEther('1') }))),
      t('Relay quote: 50 USDC on Hyperliquid -> HYPE on Elysium', async () => relay.summary(await relay.quote({ user, from: 'hyperliquid', to: 'elysium', amount: 5_000_000_000n })))
    ]);
    LIVE = { at: Date.now(), checks }; LIVE_AT = Date.now(); return LIVE;
  })().finally(() => { LIVE_P = null; });
  return LIVE_P;
}

// ------------------------------------------------------------------ routes
const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
async function api(req, res, u) {
  const p = u.pathname, m = req.method;
  if (m === 'GET' && p === '/api/health') return json(res, 200, { ok: true, engine: engine.status(), missing: missing(), setup: boot ? boot.state : null });
  if (m === 'GET' && p === '/api/config') {
    const L = await launcherCfg().catch(() => null);
    return json(res, 200, {
      chain: { id: ELYSIUM_ID, name: 'Elysium', rpc: PUBLIC_RPC, explorer: EXPLORER, symbol: 'HYPE' },
      launcher: cfg.launcher, live: !missing().length && !!L, missing: missing(), paused: engine.status().paused, setup: boot && !cfg.launcher ? boot.state.status : null,
      launchFee: L ? H(L.launchFee) : null, maxFirstBuy: L ? H(L.maxFirstBuy) : null, treasuryShareBps: L ? L.shareBps : null, treasury: L ? L.treasury : null, startFdvHype: L ? L.startFdvHype : null,
      round: cfg.round, winMinUsd: cfg.winMinUsd, dropMax: cfg.dropMax, dropWindowH: cfg.dropWindowH, dropMinBuyHype: H(cfg.dropMinBuyWei), botMaxSwaps: cfg.botMaxSwaps, bridgeMinHype: H(cfg.bridgeMinHype),
      ca: cfg.flagship, x: cfg.x, site: cfg.site, repo: cfg.repo, contracts: { ...ADDR, launcher: cfg.launcher }
    });
  }
  if (m === 'GET' && p === '/api/markets') return json(res, 200, { markets: await hl.markets() });
  let mm;
  if (m === 'GET' && (mm = p.match(/^\/api\/markets\/([A-Za-z0-9]{1,20})\/candles$/))) {
    limit(req, 'candles', 240, 60000);
    const i = ['15m', '1h', '4h', '1d'].includes(u.searchParams.get('i')) ? u.searchParams.get('i') : '1h';
    if (!(await hl.markets()).some(m => m.coin === mm[1])) return json(res, 404, { error: 'Not a live Hyperliquid perp.' });
    return json(res, 200, { candles: await hl.candles(mm[1], i) });
  }
  if (m === 'GET' && p === '/api/coins') {
    const L = Object.values(S().coins).sort((a, b) => b.launchedAt - a.launchedAt);
    return json(res, 200, { coins: await Promise.all(L.map(c => coinPublic(c, false))) });
  }
  if (m === 'GET' && (mm = p.match(/^\/api\/coin\/(0x[0-9a-fA-F]{40})$/))) {
    const c = S().coins[getAddress(mm[1])]; if (!c) return json(res, 404, { error: 'No Afterkick coin at that address.' });
    return json(res, 200, { coin: await coinPublic(c, true), log: S().events.filter(e => e.token === c.token).slice(-200).reverse() });
  }
  if (m === 'GET' && p === '/api/feed') return json(res, 200, { feed: S().events.slice(-150).reverse().map(evPublic) });
  if (m === 'GET' && p === '/api/proof') {
    const kinds = new Set(['launch', 'claim', 'fees', 'open', 'win', 'loss', 'out', 'home', 'buy', 'drop']);
    return json(res, 200, { events: S().events.filter(e => kinds.has(e.kind)).slice(-400).reverse().map(evPublic) });
  }
  if (m === 'GET' && p === '/api/live') { limit(req, 'live', 20, 60000); return json(res, 200, await live()); }
  if (m === 'GET' && p === '/api/lookup') {
    const w = u.searchParams.get('wallet') || ''; if (!ADDR_RE.test(w)) bad('That is not an Elysium (EVM) address.', 'wallet');
    const a = getAddress(w), sw = S().swappers[a];
    const got = (S().received[a] || []).slice().reverse().map(r => { const c = S().coins[r.token] || {}; return { ...r, symbol: c.symbol || '', name: c.name || '', image: c.image || '' }; });
    return json(res, 200, { wallet: a, optedOut: !!S().optouts[a], activeTrader: !!sw, lastTrade: sw ? sw.last : null, reached: got });
  }
  if (m === 'GET' && p === '/api/trade') {
    limit(req, 'trade', 60, 60000);
    const token = u.searchParams.get('token') || '', side = u.searchParams.get('side'), wallet = u.searchParams.get('wallet') || '';
    if (!ADDR_RE.test(token) || !S().coins[getAddress(token)]) bad('Unknown coin.', 'token');
    if (side !== 'buy' && side !== 'sell') bad('Buy or sell.', 'side');
    if (!ADDR_RE.test(wallet)) bad('Connect a wallet first.', 'wallet');
    let amount; try { amount = parseEther(u.searchParams.get('amount') || ''); } catch { bad('Enter an amount.', 'amount'); }
    if (amount <= 0n) bad('Enter an amount.', 'amount');
    const t = await ely.tradeTx({ token: getAddress(token), side, amount, wallet: getAddress(wallet) });
    const hex = tx => tx && { to: tx.to, data: tx.data, value: toHex(tx.value) };
    return json(res, 200, { out: H(t.out), min: H(t.min), tx: hex(t.tx), approve: hex(t.approve), chainId: toHex(ELYSIUM_ID) });
  }
  if (m === 'POST' && p === '/api/launch/prepare') return json(res, 200, await prepare(req));
  if (m === 'POST' && p === '/api/launch/confirm') {
    limit(req, 'confirm', 30, 60000);
    const b = await jsonBody(req); if (!/^0x[0-9a-fA-F]{64}$/.test(String(b.tx || ''))) bad('Unknown transaction.', 'tx');
    const rc = await ely.pub.waitForTransactionReceipt({ hash: b.tx, timeout: 60000 }).catch(() => null);
    if (!rc) return json(res, 202, { status: 'pending' });
    if (rc.status !== 'success') return json(res, 400, { status: 'failed', error: 'The launch transaction reverted on Elysium. Nothing was created; only gas was spent.' });
    const logs = await ely.launcherLogs(rc.blockNumber, rc.blockNumber);
    for (const l of logs) if (l.transactionHash === b.tx) await engine.onLauncherLog(l);
    const ev = logs.find(l => l.transactionHash === b.tx && l.ev.eventName === 'Launched');
    if (!ev) return json(res, 400, { status: 'failed', error: 'That transaction did not launch an Afterkick coin.' });
    store.save();
    return json(res, 200, { status: 'live', token: getAddress(ev.ev.args.token) });
  }
  if (m === 'POST' && p === '/api/optout') {
    limit(req, 'optout', 10, 600000);
    const b = await jsonBody(req), w = String(b.wallet || ''); if (!ADDR_RE.test(w)) bad('Connect the wallet that opts out.', 'wallet');
    const a = getAddress(w), mt = String(b.msg || '').match(/^Afterkick: switch drops off for (0x[0-9a-fA-F]{40}) · (\d{4}-\d\d-\d\dT\d\d:\d\dZ)$/);
    if (!mt || getAddress(mt[1]) !== a || Math.abs(Date.parse(mt[2].replace('Z', ':00Z')) - Date.now()) > 10 * 60e3) bad('The signed message is not current. Try again.');
    if (!await verifyMessage({ address: a, message: b.msg, signature: b.sig }).catch(() => false)) throw new HttpError(403, 'The signature does not match the wallet.');
    S().optouts[a] = Date.now(); store.save();
    return json(res, 200, { ok: true, wallet: a });
  }
  if (m === 'POST' && p === '/api/admin/pause') {
    if (!cfg.adminToken || req.headers['x-admin-token'] !== cfg.adminToken) throw new HttpError(403, 'Forbidden.');
    const b = await jsonBody(req); engine.setPaused(!!b.paused); return json(res, 200, engine.status());
  }
  throw new HttpError(404, 'Unknown route.');
}

const PAGES = /^\/(launch|proof|coin\/0x[0-9a-fA-F]{40})?\/?$/;
async function serveFile(req, res, file, cache) {
  const info = await stat(file).catch(() => null);
  if (!info || !info.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain', ...SEC }); return res.end('Not found'); }
  let start = 0, end = info.size - 1, status = 200;
  const headers = { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': cache, ...SEC };
  const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(end, Number(range[2])) : end;
    if (start > end) { res.writeHead(416, { 'Content-Range': 'bytes */' + info.size }); return res.end(); }
    status = 206; headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
  }
  headers['Content-Length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !info.size) return res.end();
  const s = createReadStream(file, { start, end }); res.on('close', () => s.destroy()); s.on('error', () => res.destroy()).pipe(res);
}

const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname.startsWith('/api/')) return await api(req, res, u);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
    const im = u.pathname.match(/^\/img\/([0-9a-f]{64}\.(png|jpg|gif|webp))$/);
    if (im) return await serveFile(req, res, join(imgDir, im[1]), 'public, max-age=31536000, immutable');
    // a Hyperliquid market without its own icon gets a lettered badge instead of a 404
    const ci = u.pathname.match(/^\/assets\/coins\/([A-Za-z0-9]{1,20})\.svg$/);
    if (ci && !existsSync(join(root, 'assets/coins', ci[1] + '.svg'))) {
      const letter = ci[1].replace(/^k(?=[A-Z])/, '').slice(0, 1).toUpperCase();
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400', ...SEC });
      return res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#1c39ba"/><text x="32" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="700" fill="#f7f3e8">${letter}</text></svg>`);
    }
    if (/^\/kit\/?$/.test(u.pathname)) return await serveFile(req, res, join(root, 'kit', 'index.html'), 'no-cache');
    const page = PAGES.test(u.pathname);
    if (page && cfg.site) {     // link previews need absolute image URLs
      const html = (await readFile(join(root, 'index.html'), 'utf8')).replaceAll('content="/afterkick-share.png"', `content="${cfg.site}/afterkick-share.png"`);
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache', ...SEC });
      return res.end(req.method === 'HEAD' ? undefined : html);
    }
    const file = resolve(root, '.' + (page ? '/index.html' : decodeURIComponent(u.pathname)));
    if (!file.startsWith(root + sep)) throw new HttpError(404, 'Not found.');
    return await serveFile(req, res, file, page || /\.(js|css|json|sol)$/.test(file) ? 'no-cache' : 'public, max-age=86400');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 502;
    if (!(e instanceof HttpError)) console.warn(req.method, req.url, e && e.message);
    if (!res.headersSent) json(res, status, { error: e instanceof HttpError ? e.message : 'Something upstream did not answer. Try again in a moment.', field: e.field });
    else res.destroy();
  }
});

server.listen(cfg.port, cfg.host, () => {
  console.log(`Afterkick on http://${cfg.host}:${cfg.port}`);
  boot = startAutoDeploy({ cfg, ely, onDeployed: () => { LCFG = null; LIVE = null; } });
  if (boot) console.log('No launcher yet: it deploys itself once ' + boot.state.fundAddress + ' holds enough HYPE on Elysium for gas.');
  const m = missing();
  if (m.length) console.log('Engine not trading. Set: ' + m.join(', '));
  engine.start();
});
let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => {
  if (stopping) return; stopping = true;
  engine.stop(); server.close();
  await engine.idle(90000);      // never exit in the middle of a money movement
  store.flush(); process.exit(0);
});
