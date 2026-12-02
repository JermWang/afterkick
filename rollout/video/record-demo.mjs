// Records the product walkthrough from the real UI, driven by Playwright, against a local fork of Elysium mainnet
// (npm run local:fork must be running). A test wallet bound to the fork signs; no real funds move. The video says so.
//   node rollout/video/record-demo.mjs <fork rpc url> [site url]
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const RPC = process.argv[2], SITE = process.argv[3] || 'http://127.0.0.1:4178';
if (!RPC) { console.error('usage: node rollout/video/record-demo.mjs <fork rpc url>'); process.exit(1); }
const dir = fileURLToPath(new URL('./', import.meta.url));
await mkdir(dir + 'raw', { recursive: true });
const W = 1600, H = 900;
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: dir + 'raw', size: { width: W, height: H } }, deviceScaleFactor: 1, timezoneId: 'UTC' });
// test wallet: Anvil dev account 0 on the local fork (unlocked there, worthless anywhere else)
await ctx.addInitScript(({ RPC }) => {
  const ACC = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'; let id = 1;
  const rpc = async (method, params) => { const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: id++, method, params: params || [] }) }).then(r => r.json()); if (r.error) throw Object.assign(new Error(r.error.message), r.error); return r.result; };
  const provider = { on() { }, removeListener() { }, async request({ method, params }) { if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [ACC]; if (method.startsWith('wallet_')) return null; await new Promise(r => setTimeout(r, 700)); return rpc(method, params); } };
  const icon = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#101935"/><text x="16" y="21" text-anchor="middle" font-family="Arial" font-size="14" font-weight="700" fill="#ff994c">T</text></svg>');
  const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info: { uuid: 'fork-test', name: 'Test wallet (local fork)', icon, rdns: 'test.fork' }, provider }) }));
  window.addEventListener('eip6963:requestProvider', announce); setTimeout(announce, 0);
}, { RPC });

const page = await ctx.newPage();
const scenes = [], clicks = []; let t0 = 0, pointer = { x: W - 200, y: H - 200 };
const now = () => (Date.now() - t0) / 1000;
const scene = (title, text) => { scenes.push({ at: now(), title, text }); console.log(now().toFixed(1), title); };
const hold = s => page.waitForTimeout(s * 1000);
async function move(x, y) { await page.mouse.move(x, y, { steps: 28 }); pointer = { x, y }; }
async function click(loc) { await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(); await move(b.x + b.width / 2, b.y + b.height / 2); await hold(.2); clicks.push({ at: now(), ...pointer }); await loc.click(); await hold(.4); }
async function type(loc, text) { await click(loc); await loc.pressSequentially(text, { delay: 90 }); await hold(.3); }
async function glide(y, ms = 1400) { await page.evaluate(([y, ms]) => new Promise(done => { const s = scrollY, d = y - s, t = performance.now(); const f = n => { const k = Math.min(1, (n - t) / ms), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; scrollTo(0, s + d * e); k < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); }), [y, ms]); }
const topOf = sel => page.evaluate(s => document.querySelector(s).getBoundingClientRect().top + scrollY, sel);

try {
  await page.goto(SITE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { try { sessionStorage.setItem('ak:notice-x', 'paused'); } catch (_) { } const n = document.querySelector('#notice'); if (n) n.hidden = true; });
  await hold(1.5); t0 = Date.now();

  scene('AFTERKICK', 'Coins on Elysium whose trading fees play a lineup of Hyperliquid perps.');
  await hold(3.5);
  await click(page.locator('#sheetRows li').nth(2)); await hold(1.2);
  scene('01 / HOW A ROUND PLAYS', 'Fees open the next perp. A win buys the coin and drops it to new traders.');
  const play = await topOf('#play'); await glide(play, 1200); await hold(.6);
  await glide(play + 900, 3800); await glide(play + 1900, 3800); await hold(1);

  scene('02 / SCOUT THE PERPS', 'Live Hyperliquid markets. Add any perp, long or short.');
  await glide(await topOf('#perps') - 40, 1500); await hold(1.2);
  await click(page.locator('.perp[data-c="BTC"] button[data-side="long"]'));
  await page.waitForURL('**/launch'); await hold(1);

  scene('03 / BUILD THE LINEUP', 'Name the coin, then set each link: market, side and leverage.');
  await page.locator('#imgIn').setInputFiles(dir + 'demo-coin.png'); await hold(.6);
  await type(page.locator('#fName'), 'Long Ball FC');
  await type(page.locator('#fSym'), 'LBFC');
  await type(page.locator('#pickQ'), 'HYPE'); await click(page.locator('#pickList button[data-c="HYPE"]'));
  await type(page.locator('#pickQ'), 'ETH'); await click(page.locator('#pickList button[data-c="ETH"]'));
  await click(page.locator('#lineup li[data-i="2"] button[data-a="short"]'));
  for (let i = 0; i < 2; i++) await click(page.locator('#lineup li[data-i="0"] button[data-a="+"]'));
  await click(page.locator('#buySeg button[data-v="1"]')); await hold(1.2);

  scene('04 / CONNECT AND LAUNCH', 'Your wallet signs one transaction on Elysium. The first buy lands in it, before anyone else.');
  await click(page.locator('#wBtn')); await click(page.locator('#wl button').first()); await hold(.8);
  await click(page.locator('#lnBtn'));
  await page.locator('#stDone .big').waitFor({ timeout: 90000 }); await hold(2.5);

  scene('05 / THE COIN\'S BOARD', 'Price from its pool, the lineup in order, and every round with its transaction.');
  await click(page.locator('#stView')); await page.locator('#tdAmt').waitFor(); await hold(3);
  await type(page.locator('#tdAmt'), '2'); await hold(1.5);
  await click(page.locator('#tdGo'));
  await page.locator('#tdQ a.pl').waitFor({ timeout: 60000 }); await hold(2);

  scene('06 / CHECK IT YOURSELF', 'The proof page calls Elysium, Hyperliquid and Relay live and lists every transaction.');
  await click(page.locator('#acts a[href="/proof"]')); await page.locator('#pfLive details').first().waitFor({ timeout: 30000 }); await hold(2);
  await click(page.locator('#pfLive details').nth(4).locator('summary')); await hold(3.5);

  scene('PICK A SIDE. PLAY THE LINEUP.', 'Perps carry real risk. Every round is on the board, wins and losses.');
  await click(page.locator('.bug-brand')); await hold(3.5);

  const duration = now();
  await writeFile(dir + 'timing.json', JSON.stringify({ duration, scenes, clicks, recorded: 'Local fork of Elysium mainnet, test wallet, no real funds.' }, null, 2));
  const path = await page.video().path(); await ctx.close(); await writeFile(dir + 'raw-path.txt', path);
  console.log(JSON.stringify({ duration, path }));
} finally { await browser.close(); }
