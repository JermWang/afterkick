// When no launcher is configured, the server deploys one itself as soon as its operations wallet (the keeper) holds
// enough HYPE for the gas. Settings come from the environment (TREASURY_ADDRESS is required; the owner defaults to the
// treasury). Every setting is read back from the chain before the server starts using the new launcher.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeDeployData, formatEther, getAddress, isAddress, parseEther } from 'viem';
import { ABI, ADDR, artifacts } from './chain.mjs';

export function startAutoDeploy({ cfg, ely, onDeployed, log = console }) {
  const env = k => String(process.env[k] || '').trim();
  const treasury = env('TREASURY_ADDRESS');
  if (cfg.launcher) return null;
  if (!isAddress(treasury)) { log.warn('Auto-deploy is off: set TREASURY_ADDRESS.'); return null; }
  const owner = isAddress(env('OWNER_ADDRESS')) ? getAddress(env('OWNER_ADDRESS')) : getAddress(treasury);
  const fee = parseEther(env('LAUNCH_FEE_HYPE') || '0.1'), maxFirst = parseEther(env('MAX_FIRST_BUY_HYPE') || '5');
  const tick = Number(env('START_TICK') || -161200), share = BigInt(env('TREASURY_SHARE_BPS') || 2000);
  const args = [owner, ADDR.factory, ADDR.positions, ADDR.whype, ely.signer.address, getAddress(treasury), fee, maxFirst, tick, share];
  const state = { status: 'waiting for gas', fundAddress: ely.keeper.address, needHype: 0, error: '' };
  let busy = false;
  const attempt = async () => {
    if (busy || cfg.launcher) return; busy = true;
    try {
      const data = encodeDeployData({ abi: ABI.launcher, bytecode: artifacts.launcher.bytecode, args });
      const [gas, price, bal] = await Promise.all([ely.pub.estimateGas({ account: ely.keeper.address, data }).catch(() => 6_000_000n), ely.pub.getGasPrice(), ely.pub.getBalance({ address: ely.keeper.address })]);
      const need = gas * 13n / 10n * price * 2n + parseEther('0.01');      // the deploy, plus some gas for fee collection
      state.needHype = Number(formatEther(need));
      if (bal < need) { state.status = 'waiting for gas'; return; }
      state.status = 'deploying';
      const hash = await ely.walletOf(ely.keeper).deployContract({ abi: ABI.launcher, bytecode: artifacts.launcher.bytecode, args, gas: gas * 13n / 10n });
      const rc = await ely.pub.waitForTransactionReceipt({ hash, timeout: 180000 });
      if (rc.status !== 'success' || !rc.contractAddress) throw new Error('the deployment reverted: ' + hash);
      const L = getAddress(rc.contractAddress), r = n => ely.pub.readContract({ address: L, abi: ABI.launcher, functionName: n });
      const ok = getAddress(await r('signer')) === getAddress(ely.signer.address) && getAddress(await r('treasury')) === getAddress(treasury)
        && getAddress(await r('owner')) === owner && await r('launchFee') === fee && Number(await r('startTick')) === tick && await r('PROTOCOL_SHARE_BPS') === share
        && getAddress(await r('factory')) === getAddress(ADDR.factory) && getAddress(await r('whype')) === getAddress(ADDR.whype);
      if (!ok) throw new Error('the deployed settings do not match');
      writeFileSync(join(cfg.dataDir, 'launcher.json'), JSON.stringify({ address: L, block: String(rc.blockNumber), tx: hash, owner, treasury, at: new Date().toISOString() }, null, 2));
      cfg.launcher = L; cfg.launcherBlock = rc.blockNumber;
      state.status = 'deployed'; state.tx = hash; state.address = L;
      log.log(`Deployed the launcher at ${L} (tx ${hash})`);
      onDeployed && onDeployed(L);
    } catch (e) { state.error = String(e.shortMessage || e.message).slice(0, 200); state.status = 'retrying'; log.warn('auto-deploy: ' + state.error); }
    finally { busy = false; }
  };
  const timer = setInterval(attempt, 30000); attempt();
  return { state, stop: () => clearInterval(timer) };
}
