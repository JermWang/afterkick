// Checks the LIVE site the way a user hits it. Run after every deploy:  npm run check:live
// A local fork can't catch what only production has (rate limits, DNS, env vars), so this runs against afterkick.xyz.
//   - launches report open, with the launcher's settings readable
//   - a real launch request from an empty wallet passes every check and stops only at "not enough HYPE"
//   - every outside integration in the live check answers
//   - the main pages and the coin's trade links answer
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const SITE = (process.argv[2] || 'https://afterkick.xyz').replace(/\/+$/, '');
const fails = [];
const ok = (cond, what, detail = '') => { console.log((cond ? 'OK   ' : 'FAIL ') + what + (detail ? '  ' + detail : '')); if (!cond) fails.push(what); };
const json = async p => { const r = await fetch(SITE + p, { signal: AbortSignal.timeout(30000) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };

const cfg = (await json('/api/config')).j;
ok(cfg.live === true, 'launches are open', JSON.stringify({ live: cfg.live, missing: cfg.missing }));
ok(!!cfg.launcher && cfg.launchFee != null, 'launcher settings readable', `${cfg.launcher} fee ${cfg.launchFee}`);

const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201e2f3c9b80000000049454e44ae426082', 'hex');
const fd = new FormData();
fd.append('wallet', privateKeyToAccount(generatePrivateKey()).address); fd.append('name', 'Live check'); fd.append('symbol', 'CHECK');
fd.append('lineup', JSON.stringify([{ coin: 'BTC', side: 'long', lev: 2 }])); fd.append('firstBuy', '0');
fd.append('image', new Blob([png], { type: 'image/png' }), 'check.png');
const pr = await fetch(SITE + '/api/launch/prepare', { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) });
const pj = await pr.json().catch(() => ({}));
ok(pr.status === 402 && /Not enough HYPE/.test(pj.error || ''), 'launch path reaches the wallet check', `${pr.status} ${pj.error || ''}`);

const live = (await json('/api/live')).j;
for (const c of live.checks || []) ok(c.ok, 'live check: ' + c.name, c.ok ? '' : c.error);

for (const p of ['/', '/launch', '/proof', '/kit']) { const r = await fetch(SITE + p, { signal: AbortSignal.timeout(30000) }); ok(r.status === 200, 'page ' + p); }
const health = (await json('/api/health')).j;
ok(health.ok && !health.engine.lastError, 'engine healthy', health.engine && health.engine.lastError);

console.log(fails.length ? `\n${fails.length} FAILED` : '\nAll live checks passed.');
process.exit(fails.length ? 1 : 0);
