// The server's own bootstrap, on a local fork of Elysium mainnet: no keys and no launcher in the environment.
// It creates its keys on its volume, waits for gas, deploys and checks the launcher itself, opens launches, and after a
// restart keeps the same keys and launcher.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { parseEther, getAddress } from 'viem';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { forkElysium } from './anvil.mjs';
import { ABI } from '../server/chain.mjs';

let F, dataDir, port, srv;
const treasury = privateKeyToAccount(generatePrivateKey()).address;
async function freePort() { const s = createServer(); s.listen(0, '127.0.0.1'); await once(s, 'listening'); const { port } = s.address(); await new Promise(r => s.close(r)); return port; }
async function start() {
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dataDir, ELYSIUM_RPC_URL: F.rpc, TREASURY_ADDRESS: treasury, SITE_URL: 'http://127.0.0.1:' + port, ENGINE_PAUSED: '1', DROP_WINDOW_HOURS: '0.05' };
  for (const k of ['MASTER_MNEMONIC', 'LAUNCH_SIGNER_KEY', 'KEEPER_PRIVATE_KEY', 'ADMIN_TOKEN', 'LAUNCHER_ADDRESS', 'LAUNCHER_BLOCK']) delete env[k];
  srv = spawn(process.execPath, ['server/main.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', d => out += d); srv.stderr.on('data', d => out += d);
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return; } catch { } await delay(150); if (srv.exitCode !== null) throw new Error(out); }
  throw new Error('server did not start: ' + out);
}
const health = async () => (await fetch(`http://127.0.0.1:${port}/api/health`)).json();
const config = async () => (await fetch(`http://127.0.0.1:${port}/api/config`)).json();

before(async () => { F = await forkElysium(); dataDir = mkdtempSync(join(tmpdir(), 'afterkick-boot-')); port = await freePort(); });
after(async () => { srv && srv.kill(); await F?.close(); await delay(800); try { rmSync(dataDir, { recursive: true, force: true }); } catch { } });

let fundAddress, launcher;
test('first boot: creates its own keys on the volume and waits for gas', async () => {
  await start();
  const h = await health();
  assert.ok(existsSync(join(dataDir, 'keys.json')), 'keys.json written');
  if (process.platform !== 'win32') assert.equal(statSync(join(dataDir, 'keys.json')).mode & 0o777, 0o600);
  assert.deepEqual(h.missing, ['LAUNCHER_ADDRESS']);
  assert.equal(h.setup.status, 'waiting for gas');
  fundAddress = h.setup.fundAddress;
  const keys = JSON.parse(readFileSync(join(dataDir, 'keys.json'), 'utf8'));
  assert.equal(getAddress(fundAddress), privateKeyToAccount(keys.keeper).address);
  const c = await config();
  assert.equal(c.live, false);
  assert.ok(!JSON.stringify(c).includes(keys.keeper.slice(2)) && !JSON.stringify(h).includes(keys.keeper.slice(2)), 'no secret in public responses');
});

test('once its wallet holds gas, it deploys and checks the launcher, and launches open', async () => {
  await F.test.setBalance({ address: fundAddress, value: parseEther('1') });
  for (let i = 0; i < 60 && (await health()).setup.status !== 'deployed'; i++) await delay(1000);
  const h = await health();
  assert.equal(h.setup.status, 'deployed', JSON.stringify(h.setup));
  assert.deepEqual(h.missing, []);
  launcher = h.setup.address;
  const keys = JSON.parse(readFileSync(join(dataDir, 'keys.json'), 'utf8'));
  const r = n => F.pub.readContract({ address: launcher, abi: ABI.launcher, functionName: n });
  assert.equal(getAddress(await r('treasury')), getAddress(treasury));
  assert.equal(getAddress(await r('owner')), getAddress(treasury), 'owner defaults to the treasury wallet');
  assert.equal(getAddress(await r('signer')), privateKeyToAccount(keys.signer).address);
  const c = await config();
  assert.equal(c.live, true); assert.equal(getAddress(c.launcher), getAddress(launcher)); assert.equal(c.launchFee, 0.1);
});

test('after a restart it keeps the same keys and launcher', async () => {
  srv.kill(); await delay(800);
  await start();
  const h = await health(), c = await config();
  assert.deepEqual(h.missing, []);
  assert.equal(h.setup, null, 'nothing left to set up');
  assert.equal(getAddress(c.launcher), getAddress(launcher));
});
