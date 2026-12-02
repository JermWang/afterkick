// Local development only: forks Elysium mainnet with Anvil (the real Uniswap v3 deployment and WHYPE, test balances),
// deploys the launcher there with throwaway keys, and runs the site against the fork with the round engine paused
// (Relay and Hyperliquid can't see a local fork, so nothing that moves real money runs here).
//   npm run local:fork        -> site on http://127.0.0.1:4178, fork RPC printed below
// Anvil's well-known dev accounts are unlocked on the fork; never use them anywhere else.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createWalletClient, http, parseEther } from 'viem';
import { privateKeyToAccount, generatePrivateKey, generateMnemonic, english } from 'viem/accounts';
import { forkElysium } from '../test/anvil.mjs';
import { ADDR, ABI, artifacts } from '../server/chain.mjs';

const F = await forkElysium();
const owner = privateKeyToAccount(generatePrivateKey()), signer = generatePrivateKey(), keeper = generatePrivateKey(), treasury = privateKeyToAccount(generatePrivateKey()).address;
for (const a of [owner.address, privateKeyToAccount(keeper).address]) await F.test.setBalance({ address: a, value: parseEther('100') });
const w = createWalletClient({ account: owner, chain: F.chain, transport: http(F.rpc) });
const hash = await w.deployContract({ abi: ABI.launcher, bytecode: artifacts.launcher.bytecode,
  args: [owner.address, ADDR.factory, ADDR.positions, ADDR.whype, privateKeyToAccount(signer).address, treasury, parseEther('0.5'), parseEther('5'), -161200, 2000n] });
const rc = await F.pub.waitForTransactionReceipt({ hash });
const port = Number(process.env.PORT || 4178), dataDir = resolve('.tmpdata/fork-' + Date.now());
mkdirSync(dataDir, { recursive: true });
console.log(`Elysium fork RPC ${F.rpc}\nLauncher ${rc.contractAddress}\nSite http://127.0.0.1:${port}`);
const srv = spawn(process.execPath, ['server/index.mjs'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dataDir, ELYSIUM_RPC_URL: F.rpc, LAUNCHER_ADDRESS: rc.contractAddress, LAUNCHER_BLOCK: String(rc.blockNumber),
    MASTER_MNEMONIC: generateMnemonic(english), LAUNCH_SIGNER_KEY: signer, KEEPER_PRIVATE_KEY: keeper, ENGINE_PAUSED: '1', SITE_URL: 'http://127.0.0.1:' + port, DROP_WINDOW_HOURS: '1' }
});
const stop = async () => { srv.kill(); await F.close(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop); srv.on('exit', stop);
