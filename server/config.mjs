// Runtime settings. Secrets come only from the environment; nothing secret is ever sent to the browser.
import { resolve } from 'node:path';
import { isAddress, getAddress, parseEther } from 'viem';
import { PUBLIC_RPC } from './chain.mjs';

const env = (k, d = '') => String(process.env[k] ?? d).trim();
const num = (k, d) => { const v = Number(env(k, String(d))); return Number.isFinite(v) ? v : d; };
const addr = k => { const v = env(k); return isAddress(v) ? getAddress(v) : null; };
const key = k => { const v = env(k); return /^0x[0-9a-fA-F]{64}$/.test(v) ? v : null; };

export const cfg = {
  port: num('PORT', 4177),
  host: env('HOST') || (env('RAILWAY_ENVIRONMENT_ID') ? '0.0.0.0' : '127.0.0.1'),
  dataDir: resolve(env('DATA_DIR', './data')),
  site: env('SITE_URL').replace(/\/+$/, ''),
  x: env('X_HANDLE').replace(/^@/, ''),
  repo: env('SOURCE_REPO'),
  flagship: addr('FLAGSHIP_TOKEN'),

  rpc: env('ELYSIUM_RPC_URL') || PUBLIC_RPC,
  launcher: addr('LAUNCHER_ADDRESS'),
  launcherBlock: BigInt(Math.max(0, num('LAUNCHER_BLOCK', 0))),

  // secrets (create them blank on the host, then fill them in on the dashboard)
  mnemonic: env('MASTER_MNEMONIC').split(/\s+/).filter(Boolean).length >= 12 ? env('MASTER_MNEMONIC') : null,
  signerKey: key('LAUNCH_SIGNER_KEY'),
  keeperKey: key('KEEPER_PRIVATE_KEY'),
  adminToken: env('ADMIN_TOKEN'),

  // the game
  round: {
    tpRoe: num('ROUND_TP_ROE', 30),           // take-profit, % return on margin
    slRoe: num('ROUND_SL_ROE', 20),           // stop, % of margin
    hours: num('ROUND_HOURS', 12),            // time limit
    minUsd: num('ROUND_MIN_USD', 20),         // a round opens once the coin's Hyperliquid account holds this much
    maxUsd: num('ROUND_MAX_USD', 2000),       // the most margin one round uses
    levMax: Math.min(10, num('LEV_MAX', 10)),
    slippage: num('ROUND_SLIPPAGE', 0.01)
  },
  winMinUsd: num('WIN_MIN_USD', 5),           // smaller wins are saved up and go home together once they reach this
  dropMax: num('DROP_MAX_WALLETS', 50),
  dropWindowH: num('DROP_WINDOW_HOURS', 24),
  botMaxSwaps: num('BOT_MAX_SWAPS', 150),     // a wallet with more swaps than this in the window is treated as a bot
  dropMinBuyWei: parseEther(String(num('DROP_MIN_BUY_HYPE', 0.1))),   // the smallest buy that makes a wallet eligible
  bridgeMinHype: parseEther(String(num('BRIDGE_MIN_HYPE', 0.3))),
  gasReserveHype: parseEther(String(num('GAS_RESERVE_HYPE', 0.05))),
  collectMinHype: parseEther(String(num('COLLECT_MIN_HYPE', 0.02))),
  collectEveryH: num('COLLECT_EVERY_HOURS', 6),
  tickMs: num('ENGINE_TICK_MS', 15000)
};

// What is missing for live money. The site shows this list; it never pretends to run without it.
export function missing() {
  const m = [];
  if (!cfg.launcher) m.push('LAUNCHER_ADDRESS');
  if (!cfg.mnemonic) m.push('MASTER_MNEMONIC');
  if (!cfg.signerKey) m.push('LAUNCH_SIGNER_KEY');
  if (!cfg.keeperKey) m.push('KEEPER_PRIVATE_KEY');
  if (!/^https?:\/\/[^\s/]+$/.test(cfg.site)) m.push('SITE_URL');      // coin image links are written on-chain from it
  return m;
}
