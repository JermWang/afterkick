// Starts a local Anvil fork of Elysium mainnet: the real Uniswap v3 deployment and WHYPE, with local test accounts.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createPublicClient, createTestClient, http } from 'viem';
import { elysium, PUBLIC_RPC } from '../server/chain.mjs';

async function freePort() {
  const s = createServer(); s.listen(0, '127.0.0.1'); await once(s, 'listening');
  const { port } = s.address(); await new Promise(r => s.close(r)); return port;
}

export async function forkElysium() {
  const port = await freePort();
  const arch = process.arch === 'x64' ? 'amd64' : process.arch, ext = process.platform === 'win32' ? '.exe' : '';
  const bin = fileURLToPath(new URL(`../node_modules/@foundry-rs/anvil-${process.platform}-${arch}/bin/anvil${ext}`, import.meta.url));
  const args = ['--host', '127.0.0.1', '--port', String(port), '--fork-url', process.env.ELYSIUM_RPC_URL || PUBLIC_RPC, '--chain-id', '99901', '--silent', '--no-rate-limit'];
  const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let err = ''; child.stderr.on('data', d => { err = (err + d).slice(-3000); });
  const rpc = `http://127.0.0.1:${port}`, chain = elysium(rpc);
  const pub = createPublicClient({ chain, transport: http(rpc, { retryCount: 0, timeout: 60_000 }), pollingInterval: 50 });
  const test = createTestClient({ chain, mode: 'anvil', transport: http(rpc) });
  const close = async () => { if (child.exitCode === null) { const s = once(child, 'exit'); child.kill(); await s; } };
  for (let i = 0; i < 300; i++) {
    if (child.exitCode !== null) throw new Error('anvil exited: ' + err);
    try { if (await pub.getChainId() === 99901) return { rpc, chain, pub, test, close }; } catch { }
    await delay(100);
  }
  await close(); throw new Error('anvil did not start: ' + err);
}
