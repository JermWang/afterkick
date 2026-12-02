// Contract tests on a local fork of Elysium mainnet: the real Uniswap v3 factory, position manager, SwapRouter02 and WHYPE.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createWalletClient, http, parseEther, keccak256, toHex, getAddress, decodeEventLog, encodeFunctionData, maxUint256 } from 'viem';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { forkElysium } from './anvil.mjs';
import { ADDR, ABI, artifacts, SUPPLY, POOL_FEE } from '../server/chain.mjs';
import { signLaunch } from '../server/launchsig.mjs';

let F, launcher, owner, signer, treasury, creator, trader, feeWallet;
const acct = () => privateKeyToAccount(generatePrivateKey());
const wallet = a => createWalletClient({ account: a, chain: F.chain, transport: http(F.rpc) });
async function send(a, tx) {
  const gas = await F.pub.estimateGas({ account: a.address, ...tx });
  const hash = await wallet(a).sendTransaction({ ...tx, gas: gas * 13n / 10n });
  const r = await F.pub.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error('reverted');
  return r;
}
async function call(a, address, abi, functionName, args, value) {
  return send(a, { to: address, data: encodeFunctionData({ abi, functionName, args }), value });
}
const START_TICK = -161200, LAUNCH_FEE = parseEther('0.5'), MAX_FIRST = parseEther('5');

before(async () => {
  F = await forkElysium();
  [owner, signer, treasury, creator, trader, feeWallet] = [acct(), acct(), acct(), acct(), acct(), acct()];
  for (const a of [owner, creator, trader, feeWallet]) await F.test.setBalance({ address: a.address, value: parseEther('1000') });
  const hash = await wallet(owner).deployContract({
    abi: ABI.launcher, bytecode: artifacts.launcher.bytecode,
    args: [owner.address, ADDR.factory, ADDR.positions, ADDR.whype, signer.address, treasury.address, LAUNCH_FEE, MAX_FIRST, START_TICK, 2000n]
  });
  launcher = (await F.pub.waitForTransactionReceipt({ hash })).contractAddress;
});
after(async () => { await F?.close(); });

let n = 0;
async function params(over = {}) {
  const block = await F.pub.getBlock();
  return { creator: creator.address, feeWallet: acct().address, name: 'Kickers', symbol: 'KICK', lineup: 'BTC:long:5,HYPE:short:3',
    meta: '{"image":"https://example.test/a.png"}', salt: keccak256(toHex('salt-' + (n++) + '-' + Math.random())), deadline: block.timestamp + 600n, ...over };
}
const launchArgs = p => [{ feeWallet: p.feeWallet, name: p.name, symbol: p.symbol, lineup: p.lineup, meta: p.meta, salt: p.salt, deadline: p.deadline }];

async function launch(p, value, who = creator) {
  const sig = await signLaunch(signer, launcher, p);
  const predicted = await F.pub.readContract({ address: launcher, abi: ABI.launcher, functionName: 'predictToken', args: launchArgs(p) });
  const r = await call(who, launcher, ABI.launcher, 'launch', [...launchArgs(p), sig], value);
  const ev = r.logs.filter(l => getAddress(l.address) === getAddress(launcher)).map(l => { try { return decodeEventLog({ abi: ABI.launcher, ...l }); } catch { return null; } }).find(e => e && e.eventName === 'Launched');
  return { r, ev: ev.args, predicted };
}

test('launch: token, locked pool, first buy before anyone else, launch fee to treasury', async () => {
  const p = await params();
  const tBefore = await F.pub.getBalance({ address: treasury.address });
  const { ev, predicted } = await launch(p, LAUNCH_FEE + parseEther('1'));
  assert.equal(getAddress(ev.token), getAddress(predicted), 'predicted address');
  assert.equal(ev.lineup, p.lineup);
  assert.equal(await F.pub.readContract({ address: ev.token, abi: ABI.token, functionName: 'lineup' }), p.lineup);
  assert.equal(await F.pub.readContract({ address: ev.token, abi: ABI.token, functionName: 'totalSupply' }), SUPPLY);
  assert.equal(await F.pub.getBalance({ address: treasury.address }) - tBefore, LAUNCH_FEE);
  // the position NFT belongs to the launcher, which has no function to move it or remove liquidity
  assert.equal(getAddress(await F.pub.readContract({ address: ADDR.positions, abi: ABI.positions, functionName: 'ownerOf', args: [ev.positionId] })), getAddress(launcher));
  const fns = ABI.launcher.filter(x => x.type === 'function').map(x => x.name);
  assert.ok(!fns.some(f => /withdraw|remove|decrease|rescue|sweep|transferPosition/i.test(f)), 'no liquidity exit: ' + fns.join(','));
  // the creator's first buy landed in the same transaction
  const bought = await F.pub.readContract({ address: ev.token, abi: ABI.erc20, functionName: 'balanceOf', args: [creator.address] });
  assert.equal(bought, ev.firstBuyTokens); assert.ok(bought > 0n);
  // 1 HYPE at a ~100 HYPE starting value buys a bit under 1% of supply
  assert.ok(bought > SUPPLY / 200n && bought < SUPPLY / 100n, 'first buy size ' + bought);
  // nothing stays in the launcher
  assert.equal(await F.pub.readContract({ address: ev.token, abi: ABI.erc20, functionName: 'balanceOf', args: [launcher] }), 0n);
  assert.equal(await F.pub.getBalance({ address: launcher }), 0n);
});

test('launch refuses: wrong signer, expired, reused salt, a first buy over the cap, a short payment', async () => {
  const p = await params();
  const bad = await signLaunch(acct(), launcher, p);
  await assert.rejects(call(creator, launcher, ABI.launcher, 'launch', [...launchArgs(p), bad], LAUNCH_FEE));
  // a signature for one creator does not work for another
  const sig = await signLaunch(signer, launcher, p);
  await assert.rejects(call(trader, launcher, ABI.launcher, 'launch', [...launchArgs(p), sig], LAUNCH_FEE));
  const old = await params({ deadline: 1n });
  await assert.rejects(call(creator, launcher, ABI.launcher, 'launch', [...launchArgs(old), await signLaunch(signer, launcher, old)], LAUNCH_FEE));
  await assert.rejects(call(creator, launcher, ABI.launcher, 'launch', [...launchArgs(p), sig], LAUNCH_FEE - 1n));
  await assert.rejects(call(creator, launcher, ABI.launcher, 'launch', [...launchArgs(p), sig], LAUNCH_FEE + MAX_FIRST + 1n));
  await call(creator, launcher, ABI.launcher, 'launch', [...launchArgs(p), sig], LAUNCH_FEE);
  await assert.rejects(call(creator, launcher, ABI.launcher, 'launch', [...launchArgs(p), sig], LAUNCH_FEE));
});

test('trading through SwapRouter02, fee collection split, drops only from the fee wallet', async () => {
  const p = await params({ name: 'Second', symbol: 'TWO', feeWallet: feeWallet.address });
  const { ev } = await launch(p, LAUNCH_FEE);
  const token = ev.token;
  // buy 10 HYPE of the coin with native HYPE through the real router
  const buy = encodeFunctionData({ abi: ABI.router, functionName: 'exactInputSingle', args: [{ tokenIn: ADDR.whype, tokenOut: token, fee: POOL_FEE, recipient: trader.address, amountIn: parseEther('10'), amountOutMinimum: 1n, sqrtPriceLimitX96: 0n }] });
  await send(trader, { to: ADDR.router, data: buy, value: parseEther('10') });
  const got = await F.pub.readContract({ address: token, abi: ABI.erc20, functionName: 'balanceOf', args: [trader.address] });
  assert.ok(got > 0n);
  // sell half back to native HYPE: swap to the router, then unwrap to the trader
  await call(trader, token, ABI.erc20, 'approve', [ADDR.router, maxUint256]);
  const sell = [
    encodeFunctionData({ abi: ABI.router, functionName: 'exactInputSingle', args: [{ tokenIn: token, tokenOut: ADDR.whype, fee: POOL_FEE, recipient: '0x0000000000000000000000000000000000000002', amountIn: got / 2n, amountOutMinimum: 1n, sqrtPriceLimitX96: 0n }] }),
    encodeFunctionData({ abi: ABI.router, functionName: 'unwrapWETH9', args: [1n, trader.address] })
  ];
  const hb = await F.pub.getBalance({ address: trader.address });
  const block = await F.pub.getBlock();
  await call(trader, ADDR.router, ABI.router, 'multicall', [block.timestamp + 600n, sell]);
  assert.ok(await F.pub.getBalance({ address: trader.address }) > hb, 'sold for HYPE');

  // anyone can collect: 1% of the 10 HYPE buy -> 0.1 HYPE of fees, 80% to the coin's fee wallet, 20% to the treasury
  const fw0 = await F.pub.getBalance({ address: feeWallet.address }), tr0 = await F.pub.getBalance({ address: treasury.address });
  const r = await call(trader, launcher, ABI.launcher, 'collect', [token]);
  const c = r.logs.map(l => { try { return decodeEventLog({ abi: ABI.launcher, ...l }); } catch { return null; } }).find(e => e && e.eventName === 'Collected').args;
  assert.equal(await F.pub.getBalance({ address: feeWallet.address }) - fw0, c.hypeToCoin);
  assert.equal(await F.pub.getBalance({ address: treasury.address }) - tr0, c.hypeToTreasury);
  const total = c.hypeToCoin + c.hypeToTreasury;
  assert.ok(total >= parseEther('0.0999') && total <= parseEther('0.1'), 'hype fees ' + total);
  assert.equal(c.hypeToTreasury, total * 2000n / 10000n);
  assert.ok(c.tokensToCoin > 0n, 'coin-side fees from the sell');

  // drops: the fee wallet approves the launcher and sends equal slices; nobody else can drop this coin
  const to = [acct().address, acct().address, acct().address], each = c.tokensToCoin / 3n;
  await call(feeWallet, token, ABI.erc20, 'approve', [launcher, maxUint256]);
  await call(feeWallet, launcher, ABI.launcher, 'drop', [token, to, each]);
  for (const w of to) assert.equal(await F.pub.readContract({ address: token, abi: ABI.erc20, functionName: 'balanceOf', args: [w] }), each);
  await assert.rejects(call(trader, launcher, ABI.launcher, 'drop', [token, to, 1n]));
});

test('owner settings change future launches only, and need the owner', async () => {
  await assert.rejects(call(trader, launcher, ABI.launcher, 'setConfig', [trader.address, 0n, 0n, START_TICK]));
  await assert.rejects(call(owner, launcher, ABI.launcher, 'setConfig', [signer.address, 0n, 0n, -161201]));
  await call(owner, launcher, ABI.launcher, 'setConfig', [signer.address, parseEther('0.25'), MAX_FIRST, START_TICK]);
  assert.equal(await F.pub.readContract({ address: launcher, abi: ABI.launcher, functionName: 'launchFee' }), parseEther('0.25'));
});

test('one fee wallet per coin: a second launch with the same fee wallet is refused', async () => {
  const w = acct().address;
  await launch(await params({ feeWallet: w }), LAUNCH_FEE);
  const p = await params({ feeWallet: w });
  await assert.rejects(call(creator, launcher, ABI.launcher, 'launch', [...launchArgs(p), await signLaunch(signer, launcher, p)], LAUNCH_FEE));
});

test('a treasury that rejects payments never blocks a coin\'s fees: its share is kept for payTreasury()', async () => {
  // a launcher whose treasury is a contract with no receive function (WHYPE's position manager works: it rejects plain HYPE)
  const hash = await wallet(owner).deployContract({ abi: ABI.launcher, bytecode: artifacts.launcher.bytecode,
    args: [owner.address, ADDR.factory, ADDR.positions, ADDR.whype, signer.address, ADDR.factory, LAUNCH_FEE, MAX_FIRST, START_TICK, 2000n] });
  const L2 = (await F.pub.waitForTransactionReceipt({ hash })).contractAddress;
  const fw = acct(); await F.test.setBalance({ address: fw.address, value: parseEther('1') });
  const p = await params({ feeWallet: fw.address });
  const r = await call(creator, L2, ABI.launcher, 'launch', [...launchArgs(p), await signLaunch(signer, L2, p)], LAUNCH_FEE);
  assert.equal(await F.pub.readContract({ address: L2, abi: ABI.launcher, functionName: 'treasuryOwed' }), LAUNCH_FEE);
  const ev = r.logs.map(l => { try { return decodeEventLog({ abi: ABI.launcher, ...l }); } catch { return null; } }).find(e => e && e.eventName === 'Launched').args;
  const buy = encodeFunctionData({ abi: ABI.router, functionName: 'exactInputSingle', args: [{ tokenIn: ADDR.whype, tokenOut: ev.token, fee: POOL_FEE, recipient: trader.address, amountIn: parseEther('5'), amountOutMinimum: 1n, sqrtPriceLimitX96: 0n }] });
  await send(trader, { to: ADDR.router, data: buy, value: parseEther('5') });
  const b0 = await F.pub.getBalance({ address: fw.address });
  await call(trader, L2, ABI.launcher, 'collect', [ev.token]);
  assert.ok(await F.pub.getBalance({ address: fw.address }) > b0, 'the coin still got its fees');
  assert.ok(await F.pub.readContract({ address: L2, abi: ABI.launcher, functionName: 'treasuryOwed' }) > LAUNCH_FEE);
});
