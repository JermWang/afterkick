// The engine. For every coin, on every tick, in this order:
//   1. collect the pool's trading fees when they are worth the gas (anyone can; the keeper pays the gas)
//   2. wait for a Relay transfer in flight
//   3. watch the open leg on Hyperliquid; close it at its time limit; settle it when it is gone (TP, stop, time, liquidation)
//   4. after a win came home: buy the coin with it and drop the coin to recent Elysium traders who don't hold it
//   5. move the coin wallet's HYPE fees to its Hyperliquid account (Relay)
//   6. open the next leg of the lineup once the account holds enough
// Every money movement is written to the play-by-play with its transaction hash.
import { getAddress, formatEther, keccak256, toHex } from 'viem';
import { randomInt } from 'node:crypto';
import { ABI, ADDR } from './chain.mjs';
import { parseLineup } from './launchsig.mjs';
import * as hl from './hl.mjs';
import * as relay from './relay.mjs';

const H = n => Number(formatEther(BigInt(n)));
const errText = e => String((e && (e.shortMessage || e.message)) || e).slice(0, 300);

export function makeEngine({ cfg, store, ely, log = console }) {
  const S = () => store.s;
  let running = false, timer = null, lastTick = 0, lastError = '', paused = process.env.ENGINE_PAUSED === '1';

  // ---------------------------------------------------------------- indexers
  async function indexLaunches() {
    if (!cfg.launcher) return;
    const latest = await ely.pub.getBlockNumber();
    let from = S().cursor.launches != null ? BigInt(S().cursor.launches) + 1n : cfg.launcherBlock;
    while (from <= latest) {
      const to = from + 50000n > latest ? latest : from + 50000n;
      const logs = await ely.launcherLogs(from, to);
      for (const l of logs) await onLauncherLog(l);
      S().cursor.launches = String(to); store.save();
      from = to + 1n;
    }
  }
  const seen = new Set();
  async function onLauncherLog(l) {
    const key = l.transactionHash + ':' + l.logIndex; if (seen.has(key)) return; seen.add(key);
    const { eventName: kind, args: a } = l.ev;
    if (kind === 'Launched') {
      const token = getAddress(a.token);
      if (S().coins[token]) return;
      const block = await ely.pub.getBlock({ blockNumber: l.blockNumber });
      const index = findIndex(getAddress(a.feeWallet));
      let meta = {}; try { meta = JSON.parse(a.meta); } catch { }
      S().coins[token] = {
        token, pool: getAddress(a.pool), positionId: String(a.positionId), feeWallet: getAddress(a.feeWallet), creator: getAddress(a.creator), index,
        name: a.name, symbol: a.symbol, lineupText: a.lineup, lineup: parseLineup(a.lineup), meta, image: meta.image || '',
        launchedAt: Number(block.timestamp) * 1000, launchTx: l.transactionHash, firstBuyHype: String(a.firstBuyHype), firstBuyTokens: String(a.firstBuyTokens),
        turn: 0, rounds: 0, wins: 0, losses: 0, reached: 0, leg: null, legs: [], bridge: null, roll: null, wait: index == null ? 'This coin\'s fee wallet is not one this engine holds.' : 'Waiting for the first fees.',
        lastCheck: 0, lastCollect: 0, collectedSince: '0', hl: null, hype: null
      };
      store.event({ kind: 'launch', token, at: Number(block.timestamp) * 1000, tx: l.transactionHash, lineup: a.lineup, firstBuyHype: H(a.firstBuyHype) });
    } else if (kind === 'Collected') {
      const token = getAddress(a.token), c = S().coins[token]; if (!c) return;
      if (a.hypeToCoin > 0n || a.tokensToCoin > 0n) store.event({ kind: 'claim', token, tx: l.transactionHash, hype: H(a.hypeToCoin), treasury: H(a.hypeToTreasury), tokens: H(a.tokensToCoin) });
    } else if (kind === 'Dropped') {
      const token = getAddress(a.token); if (!S().coins[token]) return;
      store.event({ kind: 'drop', token, tx: l.transactionHash, count: Number(a.wallets), each: H(a.each) });
    }
  }
  function findIndex(feeWallet) {
    for (const p of Object.values(S().prepared)) if (getAddress(p.feeWallet) === feeWallet) return p.index;
    if (!cfg.mnemonic) return null;
    for (let i = 1; i < S().nextIndex + 200; i++) if (ely.coinAccount(i).address === feeWallet) return i;
    return null;
  }

  // Two cursors: the head moves forward over new blocks every tick; the backfill walks down from the first block seen
  // until it passes the drop window. New trades are always indexed first.
  async function indexSwappers() {
    const latest = await ely.pub.getBlockNumber(), now = Date.now(), windowMs = cfg.dropWindowH * 36e5, CH = 5000n;
    const cur = S().cursor;
    if (cur.swaps == null) { cur.swaps = String(latest > 1n ? latest - 1n : 0n); cur.swapsBack = cur.swaps; cur.backDone = false; }
    const add = (rows, t) => {
      if (t <= now - windowMs) return;
      for (const r of rows) {
        const x = S().swappers[r.wallet] || (S().swappers[r.wallet] = { last: 0, b: {} });
        x.last = Math.max(x.last, t); const h = Math.floor(t / 36e5); x.b[h] = (x.b[h] || 0) + 1;
        x.tx = r.tx;
      }
    };
    const scan = async (from, to) => { const [rows, blk] = await Promise.all([ely.swapRecipients(from, to), ely.pub.getBlock({ blockNumber: to })]); add(rows, Number(blk.timestamp) * 1000); return Number(blk.timestamp) * 1000; };
    let from = BigInt(cur.swaps) + 1n, budget = 30;
    while (from <= latest && budget-- > 0) {
      const to = from + CH > latest ? latest : from + CH;
      await scan(from, to); cur.swaps = String(to); from = to + 1n;
    }
    let back = BigInt(cur.swapsBack);
    while (!cur.backDone && back > 0n && budget-- > 0) {
      const lo = back > CH ? back - CH : 0n;
      const t = await scan(lo, back - 1n > lo ? back - 1n : lo);
      cur.swapsBack = String(lo); back = lo;
      if (t < now - windowMs || lo === 0n) cur.backDone = true;
    }
    const oldest = Math.floor((now - windowMs) / 36e5);
    for (const [w, x] of Object.entries(S().swappers)) {
      for (const h of Object.keys(x.b)) if (+h < oldest) delete x.b[h];
      if (x.last < now - windowMs) delete S().swappers[w];
    }
    store.save();
  }

  // ---------------------------------------------------------------- per coin
  const acctOf = c => ely.coinAccount(c.index);
  const legId = c => keccak256(toHex(c.token + ':' + c.rounds + ':' + Date.now())).slice(0, 18);

  async function collectStep(c) {
    if (Date.now() - c.lastCheck < 5 * 60e3) return;
    c.lastCheck = Date.now();
    const f = await ely.pendingFees(c.token);
    const due = f.toCoin >= cfg.collectMinHype || ((f.toCoin > 0n || f.tokens > 0n) && Date.now() - c.lastCollect > cfg.collectEveryH * 36e5);
    if (!due) return;
    await ely.collect(c.token);
    c.lastCollect = Date.now();
  }

  async function bridgeStep(c) {
    const b = c.bridge, st = await relay.status(b.requestId).catch(e => ({ status: 'unknown', err: errText(e) }));
    if (st.status === 'success') {
      c.bridge = null;
      if (b.dir === 'in') store.event({ kind: 'fees', token: c.token, hype: b.hype, usd: b.usd, tx: b.txs[0], relay: b.requestId, outTx: st.outTxs[0] || '' });
      else {
        // the buy spends what Relay quoted for the win (it delivers that amount), never more than the wallet can spare
        const bal = await ely.pub.getBalance({ address: c.feeWallet });
        let got = BigInt(b.expectOut || 0);
        if (got > bal - cfg.gasReserveHype) got = bal - cfg.gasReserveHype;
        if (got < 0n) got = 0n;
        c.roll = { hype: String(got), minTokens: b.minTokens || '0', quoted: String(b.expectOut || 0), at: Date.now() };
        store.event({ kind: 'home', token: c.token, usd: b.usd, hype: H(got), relay: b.requestId, outTx: st.outTxs[0] || '' });
        store.save(true);
      }
      return;
    }
    if (st.status === 'failure' || st.status === 'refund') {
      c.bridge = null;
      store.event({ kind: 'note', token: c.token, text: `The Relay transfer ${b.dir === 'in' ? 'to Hyperliquid' : 'back to Elysium'} ended in ${st.status}. ${st.status === 'refund' ? 'Relay refunded it to the coin\'s account.' : 'The money stays where it was.'}`, relay: b.requestId });
      return;
    }
    if (Date.now() - b.at > 30 * 60e3 && !b.slowNoted) { b.slowNoted = true; store.event({ kind: 'note', token: c.token, text: 'A Relay transfer is taking longer than usual. It is being watched.', relay: b.requestId }); }
    c.wait = 'Moving money between Elysium and Hyperliquid.';
  }

  async function legStep(c) {
    const leg = c.leg, acct = await hl.account(c.feeWallet), p = acct.positions.find(x => x.coin === leg.coin);
    c.hl = { value: acct.value, withdrawable: acct.withdrawable, at: Date.now() };
    if (p) {
      leg.mark = (await hl.market(leg.coin)).mark; leg.pnl = p.pnl; leg.roe = p.roe;
      // at the time limit: close it (again a minute later if the first close did not fill completely)
      if (Date.now() >= leg.until && (!leg.closing || Date.now() - (leg.closeTry || 0) > 60e3)) {
        leg.closing = 'time'; leg.closeTry = Date.now();
        await hl.closeLeg(acctOf(c), leg.coin);
      }
      c.wait = null; return;
    }
    // the position is gone: settle it
    await hl.cancelAll(acctOf(c), leg.coin).catch(() => { });
    const f = await hl.legFills(c.feeWallet, leg.coin, leg.openAt);
    const why = f.liquidated ? 'liquidation' : leg.closing === 'time' ? 'time' : f.exit && Math.abs(f.exit - leg.tp) < Math.abs(f.exit - leg.sl) ? 'tp' : 'sl';
    const net = Math.round(f.net * 100) / 100, roe = leg.margin ? net / leg.margin * 100 : 0, win = net > 0;
    const done = { ...leg, status: win ? 'won' : 'lost', exit: f.exit, pnlUsd: net, roe, why, closedAt: Date.now(), hashes: f.hashes, mark: undefined, closing: undefined };
    c.legs.unshift(done); c.legs = c.legs.slice(0, 300);
    c.leg = null; c.rounds++; win ? c.wins++ : c.losses++;
    c.turn = (c.turn + 1) % c.lineup.length;
    store.event({ kind: win ? 'win' : 'loss', token: c.token, leg: done.id, coin: leg.coin, side: leg.side, lev: leg.lev, entry: leg.entry, exit: f.exit, roe, usd: net, why, hl: f.hashes.slice(-1)[0] || '' });
    store.save(true);
    // every win rolls: small wins are saved up and go home together once they reach WIN_MIN_USD
    if (win) c.unrolled = Math.round(((c.unrolled || 0) + net) * 100) / 100;
    if (win && c.unrolled >= cfg.winMinUsd) { c.pendingOut = { usd: Math.floor(c.unrolled * 100) / 100, leg: done.id, tries: 0, at: Date.now() }; c.unrolled = 0; store.save(true); await outStep(c); }
    else if (win) store.event({ kind: 'note', token: c.token, text: 'A $' + net.toFixed(2) + ' win is saved up; it rolls with the next win once the total reaches $' + cfg.winMinUsd + '.' });
  }

  // Sends a win home, exactly once:
  //   1. plan: Relay quote, checked, saved to disk before anything is signed
  //   2. Hyperliquid's ledger is asked whether a send with the plan's nonce exists: if yes, it went, track it
  //   3. otherwise sign and send (once per plan); a plan that never reached the ledger is replaced only after 5 minutes
  // Network errors never count as "not sent": the step just waits for the next tick.
  async function outStep(c) {
    const p = c.pendingOut, user = c.feeWallet;
    if (!p.plan) {
      const acct = await hl.account(user);
      if (acct.withdrawable + 0.01 < p.usd) { c.pendingOut = null; store.event({ kind: 'note', token: c.token, text: 'The $' + p.usd.toFixed(2) + ' win is no longer free to move, so it stays in the bankroll.' }); return; }
      const plan = await relay.planOut({ user, usd: p.usd });
      // a price floor for the buy, taken now, before anyone can see the win coming: 95% of what the quoted HYPE buys now
      let minTokens = 0n; try { minTokens = (await ely.quote(ADDR.whype, c.token, BigInt(plan.out.raw))) * 95n / 100n; } catch { }
      p.plan = { requestId: plan.requestId, nonce: plan.nonce, expectOut: plan.out.raw, minTokens: String(minTokens), at: Date.now(), body: plan };
      store.save(true);
    }
    const plan = p.plan;
    const track = () => {
      c.pendingOut = null;
      c.bridge = { dir: 'out', requestId: plan.requestId, at: Date.now(), usd: p.usd, leg: p.leg, expectOut: plan.expectOut, minTokens: plan.minTokens };
      store.save(true);
    };
    if (await hl.sentWithNonce(user, plan.nonce, plan.at - 60e3)) return track();
    if (plan.sentAt) {
      if (Date.now() - plan.sentAt < 5 * 60e3) { c.wait = 'Waiting for Hyperliquid to show the transfer of the win.'; return; }
      p.tries = (p.tries || 0) + 1; p.plan = null; store.save(true);
      if (p.tries >= 5) { c.pendingOut = null; store.event({ kind: 'note', token: c.token, text: 'Sending the $' + p.usd.toFixed(2) + ' win home did not go through after 5 tries. It stays in the bankroll.' }); }
      return;
    }
    plan.sentAt = Date.now(); store.save(true);
    try { await relay.runOut({ account: acctOf(c), plan: plan.body }); }
    catch (e) { c.wait = 'The transfer of the win was not confirmed yet: ' + errText(e); return; }
    if (await hl.sentWithNonce(user, plan.nonce, plan.at - 60e3).catch(() => false)) track();
  }

  // Buys the coin with the win, then drops it. Each transaction's wallet nonce is saved first, so after a crash the
  // engine knows whether it went out and never buys or drops twice.
  async function rollStep(c) {
    const acct = acctOf(c), r = c.roll, nonceNow = () => ely.pub.getTransactionCount({ address: c.feeWallet });
    if (!r.bought) {
      if (r.buyNonce != null && await nonceNow() > r.buyNonce) { r.bought = 'sent'; store.event({ kind: 'note', token: c.token, text: 'The buy with the win went out before a restart.' }); }
      else {
        const bal = await ely.pub.getBalance({ address: c.feeWallet });
        let spend = BigInt(r.hype); if (spend > bal - cfg.gasReserveHype) spend = bal - cfg.gasReserveHype;
        if (spend > 0n) {
          // the floor taken when the win was planned, scaled to what is actually spent
          const floor = BigInt(r.quoted || 0) > 0n ? BigInt(r.minTokens || 0) * spend / BigInt(r.quoted) : 0n;
          r.buyNonce = await nonceNow(); store.save(true);
          const b = await ely.buyWithWin(acct, c.token, spend, floor);
          r.bought = String(b.tokens); store.save(true);
          store.event({ kind: 'buy', token: c.token, tx: b.tx, hype: H(spend), tokens: H(b.tokens) });
        } else r.bought = '0';
      }
    }
    if (r.drop) {
      if (await nonceNow() > r.drop.nonce) { recordDrop(c, r.drop.wallets, BigInt(r.drop.each), ''); c.roll = null; return; }
    } else {
      const have = await ely.pub.readContract({ address: c.token, abi: ABI.erc20, functionName: 'balanceOf', args: [c.feeWallet] });
      if (have === 0n) { c.roll = null; return; }
      const wallets = await eligible(c, cfg.dropMax);
      if (!wallets.length) { c.wait = "No new traders to drop to yet. The coins wait in the coin's wallet for the next drop."; c.roll = null; return; }
      const each = have / BigInt(wallets.length);
      if (each === 0n) { c.roll = null; return; }
      await ely.approveDrop(acct, c.token, have);
      r.drop = { wallets, each: String(each), nonce: await nonceNow() }; store.save(true);
    }
    const d = await ely.drop(acct, c.token, r.drop.wallets, BigInt(r.drop.each));
    recordDrop(c, r.drop.wallets, BigInt(r.drop.each), d.tx);
    c.roll = null;
  }
  function recordDrop(c, wallets, each, tx) {
    const list = S().drops[c.token] || (S().drops[c.token] = []);
    for (const w of wallets) { list.push(w); (S().received[w] || (S().received[w] = [])).push({ token: c.token, at: Date.now(), tx, amount: H(each) }); }
    c.reached += wallets.length; store.save(true);
  }

  /** Recent Elysium traders who don't hold the coin: wallets (no contract code), not opted out, not dropped this coin before, not bots. */
  async function eligible(c, max) {
    const skip = new Set([c.feeWallet, c.creator, cfg.launcher, ADDR.router, ADDR.positions, ...(ely.keeper ? [ely.keeper.address] : []), ...Object.values(S().coins).map(x => x.feeWallet)].map(a => getAddress(a)));
    const done = new Set(S().drops[c.token] || []), out = [];
    const cands = Object.entries(S().swappers).filter(([w, x]) => !skip.has(w) && !done.has(w) && !S().optouts[w] && Object.values(x.b).reduce((s, n) => s + n, 0) <= cfg.botMaxSwaps)
      .map(([w]) => w);
    // picked at random among everyone eligible, so nobody gains by trading right before a drop
    for (let i = cands.length - 1; i > 0; i--) { const k = randomInt(i + 1); [cands[i], cands[k]] = [cands[k], cands[i]]; }
    for (let i = 0; i < cands.length && out.length < max; i += 150) {
      const chunk = cands.slice(i, i + 150), bals = await ely.balances(c.token, chunk);
      for (let k = 0; k < chunk.length && out.length < max; k++) {
        const w = chunk[k], x = S().swappers[w];
        if (bals[k] === 0n && x && x.tx && await ely.isWallet(w) && await ely.sentBy(x.tx, w)) out.push(w);
      }
    }
    return out;
  }

  async function feesInStep(c) {
    const bal = await ely.pub.getBalance({ address: c.feeWallet });
    c.hype = H(bal);
    if (bal - cfg.gasReserveHype < cfg.bridgeMinHype) return;
    const amount = bal - cfg.gasReserveHype;
    const r = await relay.feesIn({ wallet: ely.walletOf(acctOf(c)), pub: ely.pub, amountWei: amount });
    c.bridge = { dir: 'in', requestId: r.requestId, at: Date.now(), txs: r.txs, hype: H(amount), usd: r.out && Number(r.out.amount) };
    c.wait = 'Fees on their way to Hyperliquid.';
  }

  async function openStep(c) {
    const acct = await hl.account(c.feeWallet);
    c.hl = { value: acct.value, withdrawable: acct.withdrawable, at: Date.now() };
    if (acct.positions.length) {
      // a position the engine has no record of (a restart mid-open): it is closed rather than left without a plan
      for (const p of acct.positions) { await hl.closeLeg(acctOf(c), p.coin); store.event({ kind: 'note', token: c.token, text: `Closed an untracked ${p.coin} position after a restart.` }); }
      return;
    }
    if (acct.withdrawable < cfg.round.minUsd) {
      c.wait = acct.withdrawable > 0 ? `Bankroll $${acct.withdrawable.toFixed(2)}. The next round opens at $${cfg.round.minUsd}.` : 'Waiting for fees.';
      return;
    }
    const margin = Math.floor(Math.min(acct.withdrawable * 0.97, cfg.round.maxUsd) * 100) / 100;
    const link = c.lineup[c.turn];
    const live = await hl.markets().then(L => L.find(m => m.coin === link.coin));
    if (!live) { store.event({ kind: 'note', token: c.token, text: `${link.coin} is no longer a live Hyperliquid perp, so its turn is skipped.` }); c.turn = (c.turn + 1) % c.lineup.length; return; }
    const now = Date.now();     // before the entry order, so the settlement counts the entry's fill and fee
    const r = await hl.openLeg(acctOf(c), link, margin, cfg.round);
    if (r.skip) { c.wait = r.skip; return; }
    c.leg = { id: legId(c), i: c.turn, coin: r.coin, side: r.side, lev: r.lev, margin, entry: r.entry, size: r.size, tp: r.tp, sl: r.sl, openAt: now, until: now + cfg.round.hours * 36e5, oid: r.oid };
    c.wait = null;
    store.event({ kind: 'open', token: c.token, leg: c.leg.id, coin: r.coin, side: r.side, lev: r.lev, entry: r.entry, tp: r.tp, sl: r.sl, usd: margin });
  }

  async function tickCoin(c) {
    if (c.index == null) return;
    await collectStep(c).catch(e => log.warn('collect', c.symbol, errText(e)));
    if (c.bridge) { await bridgeStep(c); store.save(); if (c.bridge) return; }
    if (c.leg) { await legStep(c); return; }
    if (c.pendingOut) { await outStep(c); return; }
    if (c.roll) { await rollStep(c); return; }
    await feesInStep(c);
    if (c.bridge) return;
    await openStep(c);
  }

  async function tick() {
    if (running) return; running = true;
    try {
      await indexLaunches().catch(e => { lastError = 'index: ' + errText(e); log.warn(lastError); });
      await indexSwappers().catch(e => log.warn('swappers', errText(e)));
      if (!paused && ely.keeper && cfg.mnemonic) {
        for (const c of Object.values(S().coins)) {
          try { await tickCoin(c); c.err = null; }
          catch (e) { c.err = errText(e); c.wait = 'Paused on an error; retrying: ' + c.err; log.warn(c.symbol, c.err); }
          store.save();
        }
      }
      lastTick = Date.now();
    } finally { running = false; }
  }

  return {
    start() { if (!timer) { timer = setInterval(() => tick().catch(() => { }), cfg.tickMs); tick().catch(() => { }); } },
    stop() { clearInterval(timer); timer = null; },
    async idle(ms = 90000) { const t = Date.now(); while (running && Date.now() - t < ms) await new Promise(r => setTimeout(r, 200)); },
    tick, eligible, steps: { collectStep, rollStep, feesInStep, openStep, legStep, bridgeStep, indexSwappers, indexLaunches },
    status: () => ({ running: !!timer, paused, lastTick, lastError }),
    setPaused(v) { paused = !!v; },
    onLauncherLog
  };
}
