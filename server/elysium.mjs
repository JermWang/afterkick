// Elysium side: reading the launcher, coin wallets, fee collection, the swap that buys a coin with a win, drops, and the
// index of recent traders that drops go to.
import { createPublicClient, createWalletClient, http, encodeFunctionData, decodeEventLog, getAddress, parseAbiItem, maxUint256, formatEther } from 'viem';
import { mnemonicToAccount, privateKeyToAccount } from 'viem/accounts';
import { ADDR, ABI, elysium, POOL_FEE } from './chain.mjs';

export function makeChain(cfg) {
  const chain = elysium(cfg.rpc);
  // no JSON-RPC batching: Elysium's public RPC rate-limits batches. Calls go one by one and retry with backoff.
  const pub = createPublicClient({ chain, transport: http(cfg.rpc, { retryCount: 4, retryDelay: 400, timeout: 20000 }) });
  const walletOf = account => createWalletClient({ account, chain, transport: http(cfg.rpc, { retryCount: 1, timeout: 30000 }) });
  const coinAccount = index => mnemonicToAccount(cfg.mnemonic, { addressIndex: index });
  const keeper = cfg.keeperKey ? privateKeyToAccount(cfg.keeperKey) : null;
  const signer = cfg.signerKey ? privateKeyToAccount(cfg.signerKey) : null;

  async function send(account, tx) {
    const gas = await pub.estimateGas({ account: account.address, ...tx });
    const hash = await walletOf(account).sendTransaction({ ...tx, gas: gas * 13n / 10n });
    const rc = await pub.waitForTransactionReceipt({ hash, timeout: 120000 });
    if (rc.status !== 'success') throw new Error('transaction reverted: ' + hash);
    return rc;
  }
  const write = (account, address, abi, functionName, args, value) => send(account, { to: address, data: encodeFunctionData({ abi, functionName, args }), value });

  // ---------------------------------------------------------------- launcher events
  const LAUNCHED = ABI.launcher.find(x => x.type === 'event' && x.name === 'Launched');
  const COLLECTED = ABI.launcher.find(x => x.type === 'event' && x.name === 'Collected');
  const DROPPED = ABI.launcher.find(x => x.type === 'event' && x.name === 'Dropped');
  async function launcherLogs(from, to) {
    const logs = await pub.getLogs({ address: cfg.launcher, events: [LAUNCHED, COLLECTED, DROPPED], fromBlock: from, toBlock: to });
    return logs.map(l => ({ ...l, ev: decodeEventLog({ abi: ABI.launcher, data: l.data, topics: l.topics }) }));
  }

  // ---------------------------------------------------------------- fees
  /** what collect() would pay right now, without sending anything */
  async function pendingFees(token) {
    const { result } = await pub.simulateContract({ account: keeper ? keeper.address : undefined, address: cfg.launcher, abi: ABI.launcher, functionName: 'collect', args: [token] });
    return { toCoin: result[0], toTreasury: result[1], tokens: result[2] };
  }
  async function collect(token) {
    const rc = await write(keeper, cfg.launcher, ABI.launcher, 'collect', [token]);
    const ev = rc.logs.map(l => { try { return decodeEventLog({ abi: ABI.launcher, data: l.data, topics: l.topics }); } catch { return null; } }).find(e => e && e.eventName === 'Collected');
    return { tx: rc.transactionHash, ...(ev ? ev.args : {}) };
  }

  // ---------------------------------------------------------------- price, quotes, and the user's own trades
  async function poolState(token, pool) {
    const [slot, t0] = await Promise.all([pub.readContract({ address: pool, abi: ABI.pool, functionName: 'slot0' }), pub.readContract({ address: pool, abi: ABI.pool, functionName: 'token0' })]);
    const p = Number(slot[0]) / 2 ** 96, raw = p * p;            // token1 per token0 (both 18 decimals)
    const hypePerToken = getAddress(t0) === getAddress(token) ? raw : 1 / raw;
    return { hypePerToken, tick: slot[1] };
  }
  async function quote(tokenIn, tokenOut, amountIn) {
    const { result } = await pub.simulateContract({ address: ADDR.quoter, abi: ABI.quoter, functionName: 'quoteExactInputSingle', args: [{ tokenIn, tokenOut, amountIn, fee: POOL_FEE, sqrtPriceLimitX96: 0n }] });
    return result[0];
  }
  /** an unsigned buy or sell for the user's wallet to sign: SwapRouter02, with a minimum out and a deadline */
  async function tradeTx({ token, side, amount, wallet, slippageBps = 300, minOut = 0n }) {
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
    if (side === 'buy') {
      const out = await quote(ADDR.whype, token, amount); let min = out * BigInt(10000 - slippageBps) / 10000n;
      if (minOut > min) min = minOut;     // a floor set earlier (the engine's buy with a win) can only tighten it
      const data = encodeFunctionData({ abi: ABI.router, functionName: 'multicall', args: [deadline, [encodeFunctionData({ abi: ABI.router, functionName: 'exactInputSingle', args: [{ tokenIn: ADDR.whype, tokenOut: token, fee: POOL_FEE, recipient: wallet, amountIn: amount, amountOutMinimum: min, sqrtPriceLimitX96: 0n }] })]] });
      return { out, min, tx: { to: ADDR.router, data, value: amount } };
    }
    const out = await quote(token, ADDR.whype, amount), min = out * BigInt(10000 - slippageBps) / 10000n;
    const data = encodeFunctionData({ abi: ABI.router, functionName: 'multicall', args: [deadline, [
      encodeFunctionData({ abi: ABI.router, functionName: 'exactInputSingle', args: [{ tokenIn: token, tokenOut: ADDR.whype, fee: POOL_FEE, recipient: '0x0000000000000000000000000000000000000002', amountIn: amount, amountOutMinimum: min, sqrtPriceLimitX96: 0n }] }),
      encodeFunctionData({ abi: ABI.router, functionName: 'unwrapWETH9', args: [min, wallet] })
    ]] });
    const allowance = await pub.readContract({ address: token, abi: ABI.erc20, functionName: 'allowance', args: [wallet, ADDR.router] });
    const approve = allowance < amount ? { to: token, data: encodeFunctionData({ abi: ABI.erc20, functionName: 'approve', args: [ADDR.router, maxUint256] }), value: 0n } : null;
    return { out, min, approve, tx: { to: ADDR.router, data, value: 0n } };
  }

  // ---------------------------------------------------------------- the engine's buy with a win, and the drop
  async function buyWithWin(account, token, amountWei, floor = 0n) {
    const t = await tradeTx({ token, side: 'buy', amount: amountWei, wallet: account.address, slippageBps: 300, minOut: floor });
    const before = await pub.readContract({ address: token, abi: ABI.erc20, functionName: 'balanceOf', args: [account.address] });
    const rc = await send(account, t.tx);
    const after = await pub.readContract({ address: token, abi: ABI.erc20, functionName: 'balanceOf', args: [account.address] });
    return { tx: rc.transactionHash, tokens: after - before };
  }
  async function approveDrop(account, token, amount) {
    const allowance = await pub.readContract({ address: token, abi: ABI.erc20, functionName: 'allowance', args: [account.address, cfg.launcher] });
    if (allowance < amount) await write(account, token, ABI.erc20, 'approve', [cfg.launcher, maxUint256]);
  }
  async function drop(account, token, wallets, each) {
    const rc = await write(account, cfg.launcher, ABI.launcher, 'drop', [token, wallets, each]);
    return { tx: rc.transactionHash };
  }

  // ---------------------------------------------------------------- recent traders (who drops go to)
  // Recent traders: buys on any Uniswap v3 pool against WHYPE on Elysium, of at least DROP_MIN_BUY_HYPE, where the wallet
  // that sent the transaction is the wallet that received the coin. Contracts are filtered out later.
  const SWAP = parseAbiItem('event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)');
  const WHYPE_TRANSFER = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)');
  async function swapRecipients(from, to) {
    // a buy pays WHYPE into the pool in the same transaction: one log query for those payments, no per-pool calls
    const [swaps, pays] = await Promise.all([
      pub.getLogs({ event: SWAP, fromBlock: from, toBlock: to }),
      pub.getLogs({ address: ADDR.whype, event: WHYPE_TRANSFER, fromBlock: from, toBlock: to })
    ]);
    const paid = new Map();
    for (const p of pays) { const k = p.transactionHash + ':' + getAddress(p.args.to); paid.set(k, (paid.get(k) || 0n) + p.args.value); }
    const out = [];
    for (const l of swaps) {
      const hypeIn = paid.get(l.transactionHash + ':' + getAddress(l.address)) || 0n;
      if (hypeIn < cfg.dropMinBuyWei) continue;
      out.push({ wallet: getAddress(l.args.recipient), tx: l.transactionHash, block: l.blockNumber });
    }
    return out;
  }
  /** whether this wallet sent the transaction itself (checked when a drop is picked, not for every swap) */
  const senderCache = new Map();
  async function sentBy(tx, wallet) {
    if (!senderCache.has(tx)) { try { senderCache.set(tx, getAddress((await pub.getTransaction({ hash: tx })).from)); } catch { return false; } }
    if (senderCache.size > 50000) senderCache.clear();
    return senderCache.get(tx) === wallet;
  }
  const codeCache = new Map();
  async function isWallet(a) {
    if (codeCache.has(a)) return codeCache.get(a);
    let code;
    try { code = await pub.getCode({ address: a }); } catch { return false; }     // unknown: skip this time, ask again later
    // no code, or an EIP-7702 delegation (0xef0100...), is a person's wallet
    const ok = !code || code === '0x' || /^0xef0100/i.test(code);
    codeCache.set(a, ok);
    return ok;
  }
  async function balances(token, wallets) {
    const res = await pub.multicall({ contracts: wallets.map(w => ({ address: token, abi: ABI.erc20, functionName: 'balanceOf', args: [w] })), allowFailure: true });
    return res.map(r => r.status === 'success' ? r.result : null);
  }

  return { chain, pub, walletOf, send, write, coinAccount, keeper, signer, launcherLogs, pendingFees, collect, poolState, quote, tradeTx, buyWithWin, approveDrop, drop, swapRecipients, sentBy, isWallet, balances, formatEther };
}
