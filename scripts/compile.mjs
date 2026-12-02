// Compiles the contracts with solc-js and writes artifacts/*.json plus a reproducible public build (public/source/).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import solc from 'solc';
import { keccak256 } from 'viem';

const root = resolve(import.meta.dirname, '..');
const files = ['contracts/AfterkickToken.sol', 'contracts/AfterkickLauncher.sol'];
const settings = {
  optimizer: { enabled: true, runs: 200 },
  viaIR: true,
  evmVersion: 'cancun',
  outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } }
};
const imported = new Map();
const sources = Object.fromEntries(await Promise.all(files.map(async f => [f, { content: await readFile(resolve(root, f), 'utf8') }])));
const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources, settings }), {
  import(file) {
    if (!file.startsWith('@openzeppelin/contracts/')) return { error: 'Unsupported import ' + file };
    try { const contents = readFileSync(resolve(root, 'node_modules', file), 'utf8'); imported.set(file, contents); return { contents }; }
    catch { return { error: 'Import not found ' + file }; }
  }
}));
for (const e of out.errors ?? []) if (e.severity === 'error' || !/SPDX|unreachable|promoted to keyword/i.test(e.message)) console.error(e.formattedMessage);
if (out.errors?.some(e => e.severity === 'error')) process.exit(1);

await mkdir(resolve(root, 'artifacts'), { recursive: true });
const build = { compiler: solc.version(), settings: { optimizer: settings.optimizer, viaIR: settings.viaIR, evmVersion: settings.evmVersion }, contracts: {} };
for (const f of files) {
  const name = f.split('/').pop().replace('.sol', '');
  const { abi, evm } = out.contracts[f][name];
  const art = { abi, bytecode: '0x' + evm.bytecode.object, deployedBytecode: '0x' + evm.deployedBytecode.object };
  art.runtimeHash = keccak256(art.deployedBytecode);
  await writeFile(resolve(root, 'artifacts', name + '.json'), JSON.stringify(art, null, 2));
  build.contracts[name] = { source: f, runtimeHash: art.runtimeHash, creationCodeHash: keccak256(art.bytecode) };
}
// public, reproducible build: the exact compiler input, so anyone can rebuild and compare with the deployed code
await mkdir(resolve(root, 'public/source'), { recursive: true });
const input = { language: 'Solidity', sources: { ...sources, ...Object.fromEntries([...imported].sort().map(([p, c]) => [p, { content: c }])) }, settings };
await writeFile(resolve(root, 'public/source/solc-input.json'), JSON.stringify(input));
await writeFile(resolve(root, 'public/source/build.json'), JSON.stringify(build, null, 2) + '\n');
for (const f of files) await writeFile(resolve(root, 'public/source', f.split('/').pop()), sources[f].content);
console.log('Compiled with solc ' + solc.version());
