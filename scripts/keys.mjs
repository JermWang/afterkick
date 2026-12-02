// Creates Afterkick's own, fresh keys (never reuse another project's wallets) and writes them to a file OUTSIDE this
// project, in your user folder. Prints public addresses only.
//   npm run keys
import { mkdirSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { generateMnemonic, english, mnemonicToAccount, generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const dir = join(homedir(), '.afterkick');
const file = join(dir, 'secrets.env');
if (existsSync(file)) { console.error(`${file} already exists. Move it aside first; this never overwrites keys.`); process.exit(1); }
mkdirSync(dir, { recursive: true });
const mnemonic = generateMnemonic(english);
const k = { deployer: generatePrivateKey(), signer: generatePrivateKey(), keeper: generatePrivateKey(), treasury: generatePrivateKey() };
const admin = randomBytes(24).toString('hex');
writeFileSync(file, [
  '# Afterkick secrets. Keep this file private and backed up offline. Paste each value into the host\'s dashboard.',
  '# MASTER_MNEMONIC derives every coin\'s wallet (index 1, 2, ...): losing it loses access to every coin\'s Hyperliquid account.',
  `MASTER_MNEMONIC=${mnemonic}`,
  `LAUNCH_SIGNER_KEY=${k.signer}`,
  `KEEPER_PRIVATE_KEY=${k.keeper}`,
  `ADMIN_TOKEN=${admin}`,
  '# Only for deploying the launcher (scripts/deploy.mjs). Not needed on the host.',
  `DEPLOYER_PRIVATE_KEY=${k.deployer}`,
  '# The treasury wallet\'s key: import it into a hardware or browser wallet. Not needed on the host.',
  `TREASURY_PRIVATE_KEY=${k.treasury}`,
  ''
].join('\n'));
try { chmodSync(file, 0o600); } catch { }
const a = pk => privateKeyToAccount(pk).address;
console.log(`Wrote ${file}\n`);
console.log('Public addresses:');
console.log('  deployer  ' + a(k.deployer) + '   fund with ~0.05 HYPE on Elysium to deploy');
console.log('  treasury  ' + a(k.treasury) + '   TREASURY_ADDRESS (receives launch fees and the treasury share)');
console.log('  signer    ' + a(k.signer) + '   signs launch authorizations; holds nothing');
console.log('  keeper    ' + a(k.keeper) + '   pays gas for fee collection; fund with ~1 HYPE on Elysium');
console.log('  coin #1   ' + mnemonicToAccount(mnemonic, { addressIndex: 1 }).address + '   the first coin\'s wallet');
