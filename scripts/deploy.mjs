// Deploys AfterkickLauncher to Elysium mainnet, then reads every setting back from the chain.
//   npm run deploy:launcher -- --fork      rehearsal on a local fork of Elysium (no real money)
//   npm run deploy:launcher -- --mainnet   the real deployment
// Env: DEPLOYER_PRIVATE_KEY, TREASURY_ADDRESS, and LAUNCH_SIGNER_KEY (or LAUNCH_SIGNER_ADDRESS). Optional: OWNER_ADDRESS
// (defaults to the deployer), LAUNCH_FEE_HYPE (0.1), MAX_FIRST_BUY_HYPE (5), START_TICK (-161200, about 100 HYPE of value
// at launch), TREASURY_SHARE_BPS (2000 = 20% of the HYPE-side fees), ELYSIUM_RPC_URL.
import { createPublicClient, createWalletClient, http, parseEther, formatEther, getAddress, isAddress, encodeDeployData } from 'viem';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { ADDR, ABI, artifacts, elysium, PUBLIC_RPC, ELYSIUM_ID, EXPLORER } from '../server/chain.mjs';

const mainnet = process.argv.includes('--mainnet'), fork = process.argv.includes('--fork');
if (mainnet === fork) { console.error('Pass --fork for a rehearsal or --mainnet for the real deployment.'); process.exit(1); }
const env = k => String(process.env[k] || '').trim();
const die = m => { console.error(m); process.exit(1); };

let deployer = env('DEPLOYER_PRIVATE_KEY'), signerAddr = env('LAUNCH_SIGNER_ADDRESS'), treasury = env('TREASURY_ADDRESS');
if (env('LAUNCH_SIGNER_KEY')) signerAddr = privateKeyToAccount(env('LAUNCH_SIGNER_KEY')).address;
let F = null, rpc = env('ELYSIUM_RPC_URL') || PUBLIC_RPC;
if (fork) {
  const { forkElysium } = await import('../test/anvil.mjs');
  F = await forkElysium(); rpc = F.rpc;
  deployer ||= generatePrivateKey(); signerAddr ||= privateKeyToAccount(generatePrivateKey()).address; treasury ||= privateKeyToAccount(generatePrivateKey()).address;
  await F.test.setBalance({ address: privateKeyToAccount(deployer).address, value: parseEther('1') });
}
if (!/^0x[0-9a-fA-F]{64}$/.test(deployer)) die('Set DEPLOYER_PRIVATE_KEY.');
if (!isAddress(signerAddr)) die('Set LAUNCH_SIGNER_KEY or LAUNCH_SIGNER_ADDRESS.');
if (!isAddress(treasury)) die('Set TREASURY_ADDRESS to Afterkick\'s own treasury wallet.');
const acct = privateKeyToAccount(deployer), owner = env('OWNER_ADDRESS') ? getAddress(env('OWNER_ADDRESS')) : acct.address;
const fee = parseEther(env('LAUNCH_FEE_HYPE') || '0.1'), maxFirst = parseEther(env('MAX_FIRST_BUY_HYPE') || '5');
const tick = Number(env('START_TICK') || -161200), share = BigInt(env('TREASURY_SHARE_BPS') || 2000);
if (getAddress(treasury) === acct.address || getAddress(treasury) === getAddress(signerAddr)) die('The treasury must be its own wallet, not the deployer or the signer.');

const chain = elysium(rpc), pub = createPublicClient({ chain, transport: http(rpc) }), wal = createWalletClient({ account: acct, chain, transport: http(rpc) });
if (await pub.getChainId() !== ELYSIUM_ID) die('That RPC is not Elysium (99901).');
for (const [n, a] of Object.entries({ factory: ADDR.factory, positions: ADDR.positions, whype: ADDR.whype })) if ((await pub.getCode({ address: a }) || '0x') === '0x') die(`${n} has no code at ${a}.`);
const bal = await pub.getBalance({ address: acct.address });
console.log(`${fork ? 'REHEARSAL on a local fork' : 'MAINNET'} deployment\n  deployer ${acct.address} (${formatEther(bal)} HYPE)\n  owner    ${owner}\n  signer   ${signerAddr}\n  treasury ${treasury}\n  launch fee ${formatEther(fee)} HYPE, first buy up to ${formatEther(maxFirst)} HYPE, start tick ${tick} (~${Math.round(1.0001 ** tick * 1e9)} HYPE), treasury share ${Number(share) / 100}%`);
const args = [owner, ADDR.factory, ADDR.positions, ADDR.whype, getAddress(signerAddr), getAddress(treasury), fee, maxFirst, tick, share];
const gas = await pub.estimateGas({ account: acct.address, data: encodeDeployData({ abi: ABI.launcher, bytecode: artifacts.launcher.bytecode, args }) });
const price = await pub.getGasPrice();
if (bal < gas * price * 2n) die(`The deployer needs about ${formatEther(gas * price * 2n)} HYPE for gas.`);
const hash = await wal.deployContract({ abi: ABI.launcher, bytecode: artifacts.launcher.bytecode, args, gas: gas * 13n / 10n });
console.log('  tx ' + hash);
const rc = await pub.waitForTransactionReceipt({ hash, timeout: 180000 });
if (rc.status !== 'success' || !rc.contractAddress) die('The deployment reverted.');
const L = rc.contractAddress, r = n => pub.readContract({ address: L, abi: ABI.launcher, functionName: n });
const got = { factory: await r('factory'), positions: await r('positions'), whype: await r('whype'), signer: await r('signer'), treasury: await r('treasury'), owner: await r('owner'), launchFee: await r('launchFee'), maxFirstBuy: await r('maxFirstBuy'), startTick: await r('startTick'), share: await r('PROTOCOL_SHARE_BPS') };
const ok = getAddress(got.factory) === getAddress(ADDR.factory) && getAddress(got.positions) === getAddress(ADDR.positions) && getAddress(got.whype) === getAddress(ADDR.whype)
  && getAddress(got.signer) === getAddress(signerAddr) && getAddress(got.treasury) === getAddress(treasury) && getAddress(got.owner) === owner && got.launchFee === fee && got.maxFirstBuy === maxFirst && Number(got.startTick) === tick && got.share === share;
if (!ok) die('The deployed settings do not match: ' + JSON.stringify(got, (_, v) => typeof v === 'bigint' ? v.toString() : v));
console.log(`\nDeployed and checked.\n  LAUNCHER_ADDRESS=${L}\n  LAUNCHER_BLOCK=${rc.blockNumber}\n  ${EXPLORER}/address/${L}`);
if (F) await F.close();
