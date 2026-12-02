// Hyperliquid: market data for the site, and the trading a coin's round does from that coin's own account.
import { HttpTransport, InfoClient, ExchangeClient } from '@nktkas/hyperliquid';

const transport = new HttpTransport({ timeout: 15000 });
export const info = new InfoClient({ transport });
export const exchangeFor = (wallet, opt = {}) => new ExchangeClient({ transport, wallet, ...opt });

// ------------------------------------------------------------------ markets (cached)
let MK = null, MK_AT = 0, MK_P = null;
export async function markets() {
  if (MK && Date.now() - MK_AT < 8000) return MK;
  if (MK_P) return MK_P;
  MK_P = (async () => {
    const [meta, ctx] = await info.metaAndAssetCtxs();
    const list = meta.universe.map((u, i) => ({ u, c: ctx[i], i })).filter(x => !x.u.isDelisted && x.c && x.c.markPx).map(({ u, c, i }) => ({
      coin: u.name, asset: i, szDecimals: u.szDecimals, hlMaxLev: u.maxLeverage, maxLev: Math.min(10, u.maxLeverage), onlyIsolated: !!u.onlyIsolated,
      mark: +c.markPx, mid: c.midPx ? +c.midPx : +c.markPx, prevDay: +c.prevDayPx, change24h: +c.prevDayPx ? (+c.markPx / +c.prevDayPx - 1) * 100 : 0,
      volume24h: +c.dayNtlVlm, funding: +c.funding, openInterest: +c.openInterest * +c.markPx
    })).sort((a, b) => b.volume24h - a.volume24h);
    MK = list; MK_AT = Date.now(); return list;
  })().finally(() => { MK_P = null; });
  return MK_P;
}
export async function market(coin) {
  const m = (await markets()).find(x => x.coin === coin);
  if (!m) throw new Error(coin + ' is not a live Hyperliquid perp');
  return m;
}
const candleCache = new Map(), candleWait = []; let candleBusy = 0;
export async function candles(coin, interval = '1h') {
  const k = coin + ':' + interval, c = candleCache.get(k);
  if (c && Date.now() - c.at < 60000) return c.d;
  const ms = { '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5 }[interval] || 36e5, end = Date.now();
  // at most 3 candle requests in flight (a page asks for ~24 at once; Hyperliquid rate-limits bursts), one retry
  while (candleBusy >= 3) await new Promise(r => candleWait.push(r));
  candleBusy++;
  let raw;
  try { raw = await info.candleSnapshot({ coin, interval, startTime: end - ms * 48, endTime: end }).catch(async () => { await new Promise(r => setTimeout(r, 600)); return info.candleSnapshot({ coin, interval, startTime: end - ms * 48, endTime: end }); }); }
  finally { candleBusy--; const next = candleWait.shift(); if (next) next(); }
  const d = raw.map(k => ({ t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v }));
  candleCache.set(k, { at: Date.now(), d });
  if (candleCache.size > 400) candleCache.delete(candleCache.keys().next().value);
  return d;
}
export async function hypeUsd() { const m = await market('HYPE'); return m.mid || m.mark; }

// ------------------------------------------------------------------ number formats Hyperliquid accepts
// perps: at most 5 significant figures and at most (6 - szDecimals) decimals; integers are always fine
export function pxStr(px, szDecimals) {
  if (!(px > 0)) throw new Error('bad price');
  let s = Number(px.toPrecision(5));
  const dec = Math.max(0, 6 - szDecimals);
  s = Number(s.toFixed(dec));
  return trim(s.toFixed(dec));
}
export function szStr(sz, szDecimals) {
  const f = 10 ** szDecimals, v = Math.floor(sz * f + 1e-9) / f;
  return trim(v.toFixed(szDecimals));
}
const trim = s => s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;

// ------------------------------------------------------------------ a coin's account
export async function account(user) {
  const st = await info.clearinghouseState({ user });
  return {
    value: +st.marginSummary.accountValue, withdrawable: +st.withdrawable,
    positions: st.assetPositions.map(p => p.position).filter(p => +p.szi !== 0).map(p => ({
      coin: p.coin, size: +p.szi, entry: +p.entryPx, pnl: +p.unrealizedPnl, roe: +p.returnOnEquity * 100, margin: +p.marginUsed, liq: p.liquidationPx ? +p.liquidationPx : null, lev: p.leverage && p.leverage.value
    }))
  };
}

/** Opens one leg: isolated leverage, an IOC entry near the mid, then a take-profit and a stop on the whole position. */
export async function openLeg(wallet, leg, marginUsd, r) {
  const m = await market(leg.coin), ex = exchangeFor(wallet);
  const lev = Math.min(leg.lev, m.maxLev, r.levMax), isBuy = leg.side === 'long';
  const notional = marginUsd * lev;
  if (notional < 11) return { skip: `the round needs at least $11 of position; ${leg.coin} at ${lev}x on $${marginUsd.toFixed(2)} is $${notional.toFixed(2)}` };
  await ex.updateLeverage({ asset: m.asset, isCross: false, leverage: lev });
  const ref = m.mid || m.mark, sz = szStr(notional / ref, m.szDecimals);
  if (!(+sz > 0)) return { skip: `${leg.coin}: the position rounds to zero` };
  const limit = pxStr(ref * (isBuy ? 1 + r.slippage : 1 - r.slippage), m.szDecimals);
  const res = await ex.order({ orders: [{ a: m.asset, b: isBuy, p: limit, s: sz, r: false, t: { limit: { tif: 'Ioc' } } }], grouping: 'na' });
  const st = res.response.data.statuses[0];
  if (!st || !st.filled || !(+st.filled.totalSz > 0)) return { skip: `${leg.coin}: the entry did not fill (${JSON.stringify(st)})` };
  const entry = +st.filled.avgPx, size = +st.filled.totalSz;
  // TP / SL as % of margin: price move = roe / lev
  const tp = entry * (isBuy ? 1 + r.tpRoe / 100 / lev : 1 - r.tpRoe / 100 / lev);
  const sl = entry * (isBuy ? 1 - r.slRoe / 100 / lev : 1 + r.slRoe / 100 / lev);
  const trig = (px, tpsl) => ({ a: m.asset, b: !isBuy, p: pxStr(px * (isBuy ? 0.9 : 1.1), m.szDecimals), s: szStr(size, m.szDecimals), r: true, t: { trigger: { isMarket: true, triggerPx: pxStr(px, m.szDecimals), tpsl } } });
  let protect = null;
  try { protect = await ex.order({ orders: [trig(tp, 'tp'), trig(sl, 'sl')], grouping: 'positionTpsl' }); }
  catch (e) {
    // a position without its stop is not allowed to stand: close it now
    await closeLeg(wallet, leg.coin).catch(() => { });
    throw new Error(`${leg.coin}: the take-profit and stop were refused, so the position was closed: ${e.message}`);
  }
  return { coin: leg.coin, side: leg.side, lev, entry, size, margin: marginUsd, tp: +pxStr(tp, m.szDecimals), sl: +pxStr(sl, m.szDecimals), oid: st.filled.oid, protect: protect.response.data.statuses };
}

/** Whether a send with this nonce left the account (Hyperliquid's ledger). Throws on network errors. */
export async function sentWithNonce(user, nonce, since) {
  const L = await info.userNonFundingLedgerUpdates({ user, startTime: Math.max(0, since) });
  return L.some(e => e.delta && e.delta.type === 'send' && Number(e.delta.nonce) === Number(nonce));
}

/** Closes whatever is open on this coin (reduce-only IOC) and cancels its leftover trigger orders. */
export async function closeLeg(wallet, coin) {
  const m = await market(coin), ex = exchangeFor(wallet), user = wallet.address;
  const acct = await account(user), p = acct.positions.find(x => x.coin === coin);
  let res = null;
  if (p) {
    const isBuy = p.size < 0, ref = m.mid || m.mark;
    res = await ex.order({ orders: [{ a: m.asset, b: isBuy, p: pxStr(ref * (isBuy ? 1.03 : 0.97), m.szDecimals), s: szStr(Math.abs(p.size), m.szDecimals), r: true, t: { limit: { tif: 'Ioc' } } }], grouping: 'na' });
  }
  await cancelAll(wallet, coin);
  return res;
}
export async function cancelAll(wallet, coin) {
  const m = await market(coin), oo = await info.frontendOpenOrders({ user: wallet.address });
  const mine = oo.filter(o => o.coin === coin);
  if (mine.length) await exchangeFor(wallet).cancel({ cancels: mine.map(o => ({ a: m.asset, o: o.oid })) }).catch(() => { });
}

/** The fills of one leg: realized pnl, fees, exit price, and the fill hashes (Hyperliquid explorer links). */
export async function legFills(user, coin, since) {
  const fills = (await info.userFillsByTime({ user, startTime: since - 2000, aggregateByTime: false })).filter(f => f.coin === coin);
  const funding = (await info.userFunding({ user, startTime: since - 2000 }).catch(() => [])).filter(x => x.delta && x.delta.coin === coin).reduce((s, x) => s + +x.delta.usdc, 0);
  const closes = fills.filter(f => /^Close|Liquidat/i.test(f.dir) || +f.closedPnl !== 0);
  const pnl = fills.reduce((s, f) => s + +f.closedPnl, 0), fees = fills.reduce((s, f) => s + +f.fee, 0);
  const exitSz = closes.reduce((s, f) => s + +f.sz, 0), exit = exitSz ? closes.reduce((s, f) => s + +f.px * +f.sz, 0) / exitSz : null;
  return { pnl, fees, funding, net: pnl - fees + funding, exit, hashes: [...new Set(fills.map(f => f.hash))], liquidated: fills.some(f => /liquidat/i.test(f.dir) || f.liquidation) };
}
