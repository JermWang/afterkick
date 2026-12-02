// End to end on a local fork of Elysium mainnet (the real Uniswap v3 deployment and WHYPE):
// the server prepares a launch, a wallet signs it, the server confirms it, traders buy and sell through the server's
// trade quotes, the keeper collects fees, and the engine buys the coin with a win and drops it to recent traders.
// Hyperliquid and Relay are not touched here: those need real money (see test/hl-signing.test.mjs for the signing check).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { createWalletClient, http, parseEther, getAddress, formatEther } from 'viem';
import { privateKeyToAccount, generatePrivateKey, generateMnemonic, english } from 'viem/accounts';
import { forkElysium } from './anvil.mjs';
import { ADDR, ABI, artifacts } from '../server/chain.mjs';

let F, srv, base, dataDir, launcher, deployBlock;
const keys = { signer: generatePrivateKey(), keeper: generatePrivateKey(), owner: generatePrivateKey() };
const mnemonic = generateMnemonic(english);
const acct = () => privateKeyToAccount(generatePrivateKey());
const creator = acct(), traders = [acct(), acct(), acct(), acct(), acct()];
const treasury = acct().address;
const wallet = a => createWalletClient({ account: a, chain: F.chain, transport: http(F.rpc) });
async function sendTx(a, tx) {
  const gas = tx.gas ? BigInt(tx.gas) : (await F.pub.estimateGas({ account: a.address, to: tx.to, data: tx.data, value: BigInt(tx.value || 0) })) * 13n / 10n;
  const hash = await wallet(a).sendTransaction({ to: tx.to, data: tx.data, value: BigInt(tx.value || 0), gas });
  const r = await F.pub.waitForTransactionReceipt({ hash });
  assert.equal(r.status, 'success', 'tx ' + hash);
  return hash;
}
const get = async p => { const r = await fetch(base + p); return { status: r.status, j: await r.json() }; };
const post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, j: await r.json() }; };
// a real 1x1 PNG
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201e2f3c9b80000000049454e44ae426082', 'hex');

async function freePort() { const s = createServer(); s.listen(0, '127.0.0.1'); await once(s, 'listening'); const { port } = s.address(); await new Promise(r => s.close(r)); return port; }
function env(port) {
  return { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dataDir, ELYSIUM_RPC_URL: F.rpc, LAUNCHER_ADDRESS: launcher, LAUNCHER_BLOCK: String(deployBlock),
    MASTER_MNEMONIC: mnemonic, LAUNCH_SIGNER_KEY: keys.signer, KEEPER_PRIVATE_KEY: keys.keeper, ENGINE_PAUSED: '1', ENGINE_TICK_MS: '1500', SITE_URL: 'http://127.0.0.1:' + port, DROP_MAX_WALLETS: '200', DROP_WINDOW_HOURS: '0.25' };
}

before(async () => {
  F = await forkElysium();
  dataDir = mkdtempSync(join(tmpdir(), 'afterkick-'));
  const owner = privateKeyToAccount(keys.owner);
  for (const a of [owner, creator, ...traders, privateKeyToAccount(keys.keeper)]) await F.test.setBalance({ address: a.address, value: parseEther('500') });
  const hash = await wallet(owner).deployContract({ abi: ABI.launcher, bytecode: artifacts.launcher.bytecode,
    args: [owner.address, ADDR.factory, ADDR.positions, ADDR.whype, privateKeyToAccount(keys.signer).address, treasury, parseEther('0.5'), parseEther('5'), -161200, 2000n] });
  const rc = await F.pub.waitForTransactionReceipt({ hash }); launcher = rc.contractAddress; deployBlock = rc.blockNumber;
  const port = await freePort(); base = 'http://127.0.0.1:' + port;
  srv = spawn(process.execPath, ['server/index.mjs'], { env: env(port), stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', d => out += d); srv.stderr.on('data', d => out += d);
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch { } await delay(150); if (srv.exitCode !== null) throw new Error(out); }
});
after(async () => { srv && srv.kill(); await F?.close(); await delay(800); try { rmSync(dataDir, { recursive: true, force: true }); } catch { } });

let tokenA, tokenB;
async function launchVia(name, symbol, lineup, firstBuy) {
  const fd = new FormData();
  fd.append('wallet', creator.address); fd.append('name', name); fd.append('symbol', symbol); fd.append('description', 'A test club');
  fd.append('website', 'https://example.org'); fd.append('firstBuy', firstBuy); fd.append('lineup', JSON.stringify(lineup));
  fd.append('image', new Blob([PNG], { type: 'image/png' }), 'coin.png');
  const r = await fetch(base + '/api/launch/prepare', { method: 'POST', body: fd }), j = await r.json();
  assert.equal(r.status, 200, JSON.stringify(j));
  assert.equal(getAddress(j.to), getAddress(launcher));
  const tx = await sendTx(creator, j);
  const c = await post('/api/launch/confirm', { tx });
  assert.equal(c.status, 200, JSON.stringify(c.j));
  assert.equal(getAddress(c.j.token), getAddress(j.token), 'the token the server predicted is the token created');
  return { token: getAddress(c.j.token), prep: j };
}

test('config says live once the launcher and keys are set', async () => {
  const { j } = await get('/api/config');
  assert.equal(j.live, true, JSON.stringify(j.missing));
  assert.equal(j.launchFee, 0.5); assert.equal(j.treasuryShareBps, 2000);
  assert.ok(j.startFdvHype > 90 && j.startFdvHype < 110, 'start value ' + j.startFdvHype);
  assert.ok(!JSON.stringify(j).includes(keys.signer.slice(2)), 'no secret in config');
});

test('launch refuses bad input before the wallet opens', async () => {
  const fd = new FormData();
  fd.append('wallet', creator.address); fd.append('name', 'X'); fd.append('symbol', 'X'); fd.append('lineup', JSON.stringify([{ coin: 'NOTAPERP', side: 'long', lev: 2 }]));
  fd.append('image', new Blob([PNG], { type: 'image/png' }), 'a.png');
  const r = await fetch(base + '/api/launch/prepare', { method: 'POST', body: fd });
  assert.equal(r.status, 400); assert.equal((await r.json()).field, 'lineup');
  const fd2 = new FormData();
  fd2.append('wallet', creator.address); fd2.append('name', 'X'); fd2.append('symbol', 'X'); fd2.append('lineup', JSON.stringify([{ coin: 'BTC', side: 'long', lev: 11 }]));
  fd2.append('image', new Blob([Buffer.from('not an image')], { type: 'image/png' }), 'a.png');
  assert.equal((await fetch(base + '/api/launch/prepare', { method: 'POST', body: fd2 })).status, 400);
});

test('launch through the server: prepared, signed by the wallet, confirmed, indexed with its lineup and image', async () => {
  ({ token: tokenA } = await launchVia('Kickers FC', 'KICK', [{ coin: 'BTC', side: 'long', lev: 5 }, { coin: 'HYPE', side: 'short', lev: 3 }], '1'));
  ({ token: tokenB } = await launchVia('Second XI', 'TWO', [{ coin: 'ETH', side: 'long', lev: 2 }], '0'));
  const { j } = await get('/api/coin/' + tokenA);
  assert.equal(j.coin.symbol, 'KICK');
  assert.deepEqual(j.coin.lineup, [{ coin: 'BTC', side: 'long', lev: 5 }, { coin: 'HYPE', side: 'short', lev: 3 }]);
  assert.ok(j.coin.price && j.coin.price.hype > 0, 'pool price');
  assert.ok(j.log.some(e => e.kind === 'launch'));
  const img = await fetch(j.coin.image); assert.equal(img.status, 200); assert.deepEqual(Buffer.from(await img.arrayBuffer()), PNG);
  assert.equal((await get('/api/coins')).j.coins.length, 2);
});

test('trading through the server quotes: buy, then sell back to HYPE with an approval', async () => {
  for (const t of traders.slice(0, 3)) {
    const q = (await get(`/api/trade?token=${tokenB}&side=buy&amount=2&wallet=${t.address}`)).j;   // traders 0-2 trade coin B only
    assert.ok(q.out > 0); await sendTx(t, q.tx);
  }
  // trader 3 buys coin A and sells all of it: an active trader who doesn't hold A
  const t3 = traders[3];
  const q = (await get(`/api/trade?token=${tokenA}&side=buy&amount=3&wallet=${t3.address}`)).j; await sendTx(t3, q.tx);
  const bal = await F.pub.readContract({ address: tokenA, abi: ABI.erc20, functionName: 'balanceOf', args: [t3.address] });
  const s = (await get(`/api/trade?token=${tokenA}&side=sell&amount=${formatEther(bal)}&wallet=${t3.address}`)).j;
  assert.ok(s.approve, 'first sell needs an approval'); await sendTx(t3, s.approve);
  const before = await F.pub.getBalance({ address: t3.address });
  await sendTx(t3, s.tx);
  assert.ok(await F.pub.getBalance({ address: t3.address }) > before - parseEther('0.01'), 'got HYPE back');
  // trader 4 keeps coin A: a holder, never dropped to
  const q4 = (await get(`/api/trade?token=${tokenA}&side=buy&amount=1&wallet=${traders[4].address}`)).j; await sendTx(traders[4], q4.tx);
});

test('opt-out: a signed message switches drops off for a wallet', async () => {
  const t = traders[2], minute = new Date().toISOString().slice(0, 16) + 'Z', msg = `Afterkick: switch drops off for ${t.address} · ${minute}`;
  const sig = await t.signMessage({ message: msg });
  assert.equal((await post('/api/optout', { wallet: t.address, msg, sig })).status, 200);
  const other = traders[1], sig2 = await other.signMessage({ message: msg });   // someone else's signature
  assert.equal((await post('/api/optout', { wallet: t.address, msg, sig: sig2 })).status, 403);
});

test('engine: collects fees, buys the coin with a win, drops it to recent traders who do not hold it', async () => {
  await delay(4000);                         // let the server's indexer see the swaps
  srv.kill(); await delay(500);
  Object.assign(process.env, env(0));
  const { cfg } = await import('../server/config.mjs');
  const { openStore } = await import('../server/store.mjs');
  const { makeChain } = await import('../server/elysium.mjs');
  const { makeEngine } = await import('../server/engine.mjs');
  const store = openStore(cfg.dataDir), ely = makeChain(cfg), engine = makeEngine({ cfg, store, ely, log: { warn() { } } });
  await engine.steps.indexLaunches(); await engine.steps.indexSwappers();
  const c = store.s.coins[tokenA];
  assert.ok(c && c.index != null, 'coin A held by this engine');
  for (const t of traders) assert.ok(store.s.swappers[t.address], 'indexed trader ' + t.address);

  // fees: the keeper collects; 80% of the HYPE side lands in the coin's wallet
  const before = await F.pub.getBalance({ address: c.feeWallet });
  c.lastCheck = 0; c.lastCollect = 0; await engine.steps.collectStep(c);
  const got = await F.pub.getBalance({ address: c.feeWallet }) - before;
  assert.ok(got > 0n, 'fees collected');

  // a win came home: the coin wallet holds 2 HYPE more (on mainnet Relay delivers this)
  await F.test.setBalance({ address: c.feeWallet, value: (await F.pub.getBalance({ address: c.feeWallet })) + parseEther('2') });
  c.roll = { hype: String(parseEther('2')), at: Date.now() };
  await engine.steps.rollStep(c);
  assert.equal(c.roll, null);
  const dropped = store.s.drops[tokenA] || [];
  // eligible: traders 0, 1 (traded B, hold no A) and 3 (sold all A). Not 2 (opted out), not 4 (holds A), not the creator.
  // The fork carries real Elysium history, so real recent traders who don't hold A can be in the drop too (up to the cap).
  for (const t of [traders[0], traders[1], traders[3]]) assert.ok(dropped.includes(t.address), 'dropped to ' + t.address);
  for (const w of [traders[2].address, traders[4].address, creator.address, c.feeWallet]) assert.ok(!dropped.includes(w), 'not dropped to ' + w);
  assert.ok(dropped.length <= 200);
  for (const w of dropped) assert.ok(await F.pub.readContract({ address: tokenA, abi: ABI.erc20, functionName: 'balanceOf', args: [w] }) > 0n);
  assert.equal(c.reached, dropped.length);
  const kinds = store.s.events.filter(e => e.token === tokenA).map(e => e.kind);
  assert.ok(kinds.includes('buy'), kinds.join(','));
  // the indexer turns the on-chain Dropped and Collected events into the play-by-play
  await engine.steps.indexLaunches();
  const k2 = store.s.events.filter(e => e.token === tokenA).map(e => e.kind);
  assert.ok(k2.includes('drop') && k2.includes('claim'), k2.join(','));
  // a second drop never goes to the same wallets
  const next = await engine.eligible(c, 200);
  for (const w of next) assert.ok(!dropped.includes(w), 'dropped twice: ' + w);
  store.flush();
});
