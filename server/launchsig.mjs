// The launch authorization the AfterkickLauncher checks: an EIP-712 signature by the server's launch signer.
import { encodeFunctionData } from 'viem';
import { ABI, ELYSIUM_ID } from './chain.mjs';

export const LAUNCH_TYPES = {
  Launch: [
    { name: 'creator', type: 'address' }, { name: 'feeWallet', type: 'address' }, { name: 'name', type: 'string' },
    { name: 'symbol', type: 'string' }, { name: 'lineup', type: 'string' }, { name: 'meta', type: 'string' },
    { name: 'salt', type: 'bytes32' }, { name: 'deadline', type: 'uint256' }
  ]
};

export async function signLaunch(signer, launcher, p, chainId = ELYSIUM_ID) {
  return signer.signTypedData({
    domain: { name: 'AfterkickLauncher', version: '1', chainId, verifyingContract: launcher },
    types: LAUNCH_TYPES, primaryType: 'Launch',
    message: { creator: p.creator, feeWallet: p.feeWallet, name: p.name, symbol: p.symbol, lineup: p.lineup, meta: p.meta, salt: p.salt, deadline: BigInt(p.deadline) }
  });
}

export function launchCalldata(p, signature) {
  return encodeFunctionData({
    abi: ABI.launcher, functionName: 'launch',
    args: [{ feeWallet: p.feeWallet, name: p.name, symbol: p.symbol, lineup: p.lineup, meta: p.meta, salt: p.salt, deadline: BigInt(p.deadline) }, signature]
  });
}

// "BTC:long:5,HYPE:short:3" <-> [{ coin, side, lev }]
export const lineupText = L => L.map(l => `${l.coin}:${l.side}:${l.lev}`).join(',');
export function parseLineup(s) {
  return String(s || '').split(',').filter(Boolean).map(x => { const [coin, side, lev] = x.split(':'); return { coin, side, lev: Number(lev) }; });
}
