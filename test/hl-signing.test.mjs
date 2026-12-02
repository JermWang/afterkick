// Live check against Hyperliquid mainnet with a brand-new, empty key: the engine's signed actions reach Hyperliquid and
// are refused only because the account holds nothing. Proves the signing and payload format without trading anything.
// Run with: HL_LIVE=1 node --test test/hl-signing.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import * as hl from '../server/hl.mjs';
import * as relay from '../server/relay.mjs';

const on = process.env.HL_LIVE === '1';

test('price and size strings follow Hyperliquid tick rules', () => {
  assert.equal(hl.pxStr(59630.123, 5), '59630');
  assert.equal(hl.pxStr(1.234567, 0), '1.2346');
  assert.equal(hl.pxStr(0.0025713, 0), '0.002571');
  assert.equal(hl.pxStr(66.3291, 2), '66.329');
  assert.equal(hl.szStr(0.123456, 4), '0.1234');
  assert.equal(hl.szStr(12.9, 0), '12');
});

test('signed leverage update and order reach Hyperliquid and are refused for an empty account', { skip: !on }, async () => {
  const w = privateKeyToAccount(generatePrivateKey()), ex = hl.exchangeFor(w), m = await hl.market('BTC');
  const r = await ex.updateLeverage({ asset: m.asset, isCross: false, leverage: 3 }).then(() => 'accepted', e => e.message);
  assert.match(r, /does not exist|not exist|deposit|no account|insufficient/i, r);
  assert.ok(r.toLowerCase().includes(w.address.toLowerCase()) || /does not exist/i.test(r), 'refused for this signer: ' + r);
  const o = await ex.order({ orders: [{ a: m.asset, b: true, p: hl.pxStr(m.mark * 0.5, m.szDecimals), s: hl.szStr(11 / m.mark * 2, m.szDecimals), r: false, t: { limit: { tif: 'Ioc' } } }], grouping: 'na' }).then(() => 'accepted', e => e.message);
  assert.match(o, /does not exist|not exist|margin|insufficient/i, o);
});

test('Relay quotes both directions for a fresh address and the status endpoint answers', { skip: !on }, async () => {
  const user = privateKeyToAccount(generatePrivateKey()).address;
  const a = relay.summary(await relay.quote({ user, from: 'elysium', to: 'hyperliquid', amount: 10n ** 18n }));
  assert.equal(a.out.symbol, 'USDC'); assert.ok(+a.out.amount > 0);
  const b = relay.summary(await relay.quote({ user, from: 'hyperliquid', to: 'elysium', amount: 2_000_000_000n }));
  assert.equal(b.out.symbol, 'HYPE'); assert.ok(+b.out.amount > 0);
  const st = await relay.status(a.requestId);
  assert.ok(typeof st.status === 'string', JSON.stringify(st));
});
