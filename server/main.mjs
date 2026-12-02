// Entry point. Before the server loads its settings, it makes sure it has its own keys:
//   - environment variables win when they are set (MASTER_MNEMONIC, LAUNCH_SIGNER_KEY, KEEPER_PRIVATE_KEY, ADMIN_TOKEN);
//   - otherwise the keys are read from DATA_DIR/keys.json, created there on first boot.
// keys.json lives only on the server's private volume (file mode 600); nobody has to paste a secret anywhere.
// A launcher deployed by this server (DATA_DIR/launcher.json) is picked up the same way.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { generateMnemonic, english, generatePrivateKey } from 'viem/accounts';

const dataDir = resolve(process.env.DATA_DIR || './data');
mkdirSync(dataDir, { recursive: true });
const keysFile = join(dataDir, 'keys.json');
const blank = k => !String(process.env[k] || '').trim();

if (blank('MASTER_MNEMONIC') || blank('LAUNCH_SIGNER_KEY') || blank('KEEPER_PRIVATE_KEY') || blank('ADMIN_TOKEN')) {
  let keys;
  if (existsSync(keysFile)) keys = JSON.parse(readFileSync(keysFile, 'utf8'));
  else {
    keys = { createdAt: new Date().toISOString(), mnemonic: generateMnemonic(english), signer: generatePrivateKey(), keeper: generatePrivateKey(), admin: randomBytes(24).toString('hex') };
    writeFileSync(keysFile, JSON.stringify(keys, null, 2), { mode: 0o600 });
    try { chmodSync(keysFile, 0o600); } catch { }
    console.log('Created this server\'s own keys in ' + keysFile);
  }
  if (blank('MASTER_MNEMONIC')) process.env.MASTER_MNEMONIC = keys.mnemonic;
  if (blank('LAUNCH_SIGNER_KEY')) process.env.LAUNCH_SIGNER_KEY = keys.signer;
  if (blank('KEEPER_PRIVATE_KEY')) process.env.KEEPER_PRIVATE_KEY = keys.keeper;
  if (blank('ADMIN_TOKEN')) process.env.ADMIN_TOKEN = keys.admin;
}

const launcherFile = join(dataDir, 'launcher.json');
if (blank('LAUNCHER_ADDRESS') && existsSync(launcherFile)) {
  const l = JSON.parse(readFileSync(launcherFile, 'utf8'));
  process.env.LAUNCHER_ADDRESS = l.address; process.env.LAUNCHER_BLOCK = String(l.block);
}

await import('./index.mjs');
