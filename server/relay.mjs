// Relay (relay.link) moves a coin's money between Elysium and Hyperliquid in about a second:
//   fees in:  Elysium HYPE  -> Hyperliquid USDC (perps), to the same address (the coin's wallet is its Hyperliquid account)
//   wins out: Hyperliquid USDC (perps) -> Elysium HYPE, back to the coin's wallet, which buys the coin with it
// Nothing Relay returns is signed unless it matches exactly: the quote's recipient is the coin's own wallet; on Elysium the
// one transaction goes to Relay's known router with its known entry point and exactly the amount as value (the router
// can spend only that attached HYPE: coin wallets never approve it for anything); on Hyperliquid the USDC goes only to
// Relay's known deposit address.
// If Relay changes those addresses, the engine stops moving money and says so; it never signs an unknown destination.
import { getAddress } from 'viem';
import { exchangeFor } from './hl.mjs';

const API = 'https://api.relay.link';
export const CHAIN = { elysium: 99901, hyperliquid: 1337 };
export const CUR = { hype: '0x0000000000000000000000000000000000000000', usdcPerps: '0x00000000000000000000000000000000' };
// Seen in Relay's quotes on 2026-12-02; overridable if Relay rotates them (the engine refuses anything else).
export const KNOWN = {
  elysiumRouter: getAddress(process.env.RELAY_ELYSIUM_ROUTER || '0x0729e2a4716d9f7dd17858d5d504426d228697f7'),
  elysiumSelector: (process.env.RELAY_ELYSIUM_SELECTOR || '0xcd6e13f7').toLowerCase(),
  hyperliquidDeposit: getAddress(process.env.RELAY_HL_DEPOSIT || '0x66cf0aace1b4e562593bec10ec7868fba9932224'),
  usdcToken: 'USDC:0x6d1e7cde53ba9467b783cb7c530ce054'
};

async function j(path, body) {
  const r = await fetch(API + path, body === undefined ? { signal: AbortSignal.timeout(20000) } : {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000)
  });
  const t = await r.text(); let x; try { x = JSON.parse(t); } catch { x = { message: t.slice(0, 200) }; }
  if (!r.ok) throw Object.assign(new Error('Relay ' + r.status + ': ' + (x.message || t.slice(0, 200))), { http: r.status });
  return x;
}

export async function quote({ user, from, amount }) {
  const dir = from === 'elysium'
    ? { originChainId: CHAIN.elysium, destinationChainId: CHAIN.hyperliquid, originCurrency: CUR.hype, destinationCurrency: CUR.usdcPerps }
    : { originChainId: CHAIN.hyperliquid, destinationChainId: CHAIN.elysium, originCurrency: CUR.usdcPerps, destinationCurrency: CUR.hype };
  return j('/quote', { user, recipient: user, ...dir, amount: String(amount), tradeType: 'EXACT_INPUT' });
}

export const summary = q => ({
  requestId: q.steps && q.steps[0] && q.steps[0].requestId,
  in: q.details && q.details.currencyIn && { amount: q.details.currencyIn.amountFormatted, symbol: q.details.currencyIn.currency.symbol, usd: q.details.currencyIn.amountUsd },
  out: q.details && q.details.currencyOut && { amount: q.details.currencyOut.amountFormatted, symbol: q.details.currencyOut.currency.symbol, usd: q.details.currencyOut.amountUsd, raw: q.details.currencyOut.amount },
  seconds: q.details && q.details.timeEstimate
});

function checkQuote(q, user, inChain, outChain) {
  const d = q.details || {};
  if (d.recipient && getAddress(d.recipient) !== getAddress(user)) throw new Error('Relay quote pays someone else');
  if (d.sender && getAddress(d.sender) !== getAddress(user)) throw new Error('Relay quote is for another sender');
  if (!d.currencyIn || d.currencyIn.currency.chainId !== inChain || !d.currencyOut || d.currencyOut.currency.chainId !== outChain) throw new Error('Relay quote is for other chains');
  const ids = new Set(q.steps.map(s => s.requestId)); if (ids.size !== 1) throw new Error('Relay quote has mixed requests');
}

/** Elysium HYPE -> Hyperliquid USDC: one call to Relay's router, value = exactly the amount. */
export async function feesIn({ wallet, pub, amountWei }) {
  const user = wallet.account.address, q = await quote({ user, from: 'elysium', amount: amountWei });
  checkQuote(q, user, CHAIN.elysium, CHAIN.hyperliquid);
  const sum = summary(q);
  const items = q.steps.flatMap(s => { if (s.kind !== 'transaction') throw new Error('Relay asked for an unexpected step: ' + s.id); return s.items; });
  if (items.length !== 1) throw new Error('Relay asked for ' + items.length + ' transactions; expected one deposit');
  const d = items[0].data;
  if (Number(d.chainId) !== CHAIN.elysium) throw new Error('Relay step on the wrong chain: ' + d.chainId);
  if (getAddress(d.from) !== getAddress(user)) throw new Error('Relay step from the wrong account');
  if (getAddress(d.to) !== KNOWN.elysiumRouter) throw new Error('Relay deposit goes to an unknown contract: ' + d.to);
  if (String(d.data).slice(0, 10).toLowerCase() !== KNOWN.elysiumSelector) throw new Error('Relay deposit calls an unknown function: ' + String(d.data).slice(0, 10));
  if (BigInt(d.value || 0) !== BigInt(amountWei)) throw new Error('Relay deposit value differs from the amount');
  if (!String(d.data).toLowerCase().includes(user.slice(2).toLowerCase())) throw new Error('Relay deposit does not name the coin wallet');
  const gas = await pub.estimateGas({ account: user, to: d.to, data: d.data, value: BigInt(d.value) });
  const hash = await wallet.sendTransaction({ to: getAddress(d.to), data: d.data, value: BigInt(d.value), gas: gas * 13n / 10n });
  const rc = await pub.waitForTransactionReceipt({ hash, timeout: 120000 });
  if (rc.status !== 'success') throw new Error('The Relay deposit reverted: ' + hash);
  return { ...sum, txs: [hash] };
}

/** Hyperliquid USDC -> Elysium HYPE, step 1: quote and check. Nothing is signed yet; the caller saves the plan first. */
export async function planOut({ user, usd }) {
  const amount = BigInt(Math.floor(usd * 1e8)), q = await quote({ user, from: 'hyperliquid', amount });
  checkQuote(q, user, CHAIN.hyperliquid, CHAIN.elysium);
  const sum = summary(q), sig = q.steps.find(s => s.kind === 'signature'), dep = q.steps.find(s => s.kind === 'transaction');
  if (!sig || !dep || q.steps.length !== 2 || sig.items.length !== 1 || dep.items.length !== 1) throw new Error('Relay returned an unexpected plan for the win');
  const s = sig.items[0].data.sign, post = sig.items[0].data.post, d = dep.items[0].data, p = d.action && d.action.parameters;
  if (s.signatureKind !== 'eip712' || s.primaryType !== 'NonceMapping' || s.domain.name !== 'RelayNonceMapping' || s.domain.verifyingContract !== '0x0000000000000000000000000000000000000000') throw new Error('Relay asked to sign something unexpected');
  if (getAddress(s.value.wallet) !== getAddress(user) || getAddress(s.value.depositor) !== getAddress(user) || !/^0x[0-9a-f]{64}$/i.test(s.value.id) || s.value.chainId !== 'hyperliquid') throw new Error('Relay nonce mapping has unexpected terms');
  if (!/^\/[a-z0-9/_-]{1,40}$/i.test(post.endpoint)) throw new Error('Relay gave an unexpected endpoint');
  if (!d.action || d.action.type !== 'sendAsset' || !p) throw new Error('Relay deposit is not a sendAsset');
  if (p.hyperliquidChain !== 'Mainnet' || getAddress(p.destination) !== KNOWN.hyperliquidDeposit || p.token !== KNOWN.usdcToken || p.sourceDex !== '' || p.destinationDex !== '' || p.fromSubAccount !== '') throw new Error('Relay sendAsset has unexpected terms: ' + JSON.stringify(p));
  if (Math.abs(Number(p.amount) - usd) > 0.011) throw new Error(`Relay asked to send ${p.amount} USDC, not ${usd}`);
  if (Number(d.nonce) !== Number(s.value.nonce) || Number(p.nonce) !== Number(d.nonce)) throw new Error('Relay nonces do not match');
  return { ...sum, nonce: Number(d.nonce), sign: s, post, params: p };
}

/** Step 2: sign the nonce mapping, post it, then send the USDC with exactly that nonce. */
export async function runOut({ account, plan }) {
  const s = plan.sign;
  const signature = await account.signTypedData({ domain: s.domain, types: s.types, primaryType: s.primaryType, message: s.value });
  await j(plan.post.endpoint + '?signature=' + signature, plan.post.body);
  const p = plan.params, ex = exchangeFor(account, { nonceManager: () => plan.nonce });
  await ex.sendAsset({ destination: p.destination, sourceDex: p.sourceDex, destinationDex: p.destinationDex, token: p.token, amount: p.amount, fromSubAccount: p.fromSubAccount });
}

/** 'success' | 'failure' | 'refund' | 'pending' | 'waiting' | 'unknown'. Throws on network errors (never read as "not sent"). */
export async function status(requestId) {
  const r = await j('/intents/status/v3?requestId=' + encodeURIComponent(requestId));
  return { status: r.status || 'unknown', inTxs: (r.inTxHashes || []), outTxs: (r.txHashes || []), details: r.details || null };
}
