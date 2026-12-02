// Elysium (Kinetiq's HYPE-gas L2 on Hyperliquid) and the contracts Afterkick uses there.
// Sources: Kinetiq contract addresses (elysium.kinetiq.xyz/docs/contract-addresses) and Uniswap's v3 Elysium deployments
// (developers.uniswap.org/docs/protocols/v3/deployments/v3-elysium-deployments). WHYPE is checked on-chain: SwapRouter02.WETH9()
// and NonfungiblePositionManager.WETH9() both return it.
import { readFileSync } from 'node:fs';
import { defineChain, parseAbi } from 'viem';

export const ELYSIUM_ID = 99901;
export const PUBLIC_RPC = 'https://rpc.elysium.kinetiq.xyz';
export const EXPLORER = 'https://elysium.kinetiq.xyz';

export const ADDR = {
  factory: '0x1707327F626496A7b5b3872e7E4d2879Df7d7a9f',
  positions: '0xF025e0Fe9E331A0eF05c2ad3C4E9C64b625cda6f',
  router: '0x2d01411773c8C24805306E89A41F7855C3c4Fe65',     // SwapRouter02
  quoter: '0x204FAca1764B154221e35c0d20aBb3c525710498',     // QuoterV2
  whype: '0xbA876237B0F021A6c6D852d6c26E107997cC5E81',
  multicall3: '0xcA11bde05977b3631167028862bE2a173976CA11'
};

export function elysium(rpc) {
  return defineChain({
    id: ELYSIUM_ID, name: 'Elysium',
    nativeCurrency: { name: 'HYPE', symbol: 'HYPE', decimals: 18 },
    rpcUrls: { default: { http: [rpc || PUBLIC_RPC] } },
    blockExplorers: { default: { name: 'Elysium Explorer', url: EXPLORER } },
    contracts: { multicall3: { address: ADDR.multicall3 } }
  });
}

const art = name => JSON.parse(readFileSync(new URL('../artifacts/' + name + '.json', import.meta.url), 'utf8'));
export const artifacts = { launcher: art('AfterkickLauncher'), token: art('AfterkickToken') };

export const ABI = {
  launcher: artifacts.launcher.abi,
  token: artifacts.token.abi,
  erc20: parseAbi([
    'function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)',
    'function approve(address,uint256) returns (bool)', 'function decimals() view returns (uint8)', 'function symbol() view returns (string)',
    'event Transfer(address indexed from, address indexed to, uint256 value)'
  ]),
  pool: parseAbi([
    'function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16, uint16, uint16, uint8, bool)',
    'function liquidity() view returns (uint128)', 'function token0() view returns (address)',
    'event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)'
  ]),
  router: parseAbi([
    'struct ExactInputSingleParams { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }',
    'function exactInputSingle(ExactInputSingleParams params) payable returns (uint256 amountOut)',
    'function unwrapWETH9(uint256 amountMinimum, address recipient) payable',
    'function multicall(uint256 deadline, bytes[] data) payable returns (bytes[] results)',
    'function WETH9() view returns (address)'
  ]),
  quoter: parseAbi([
    'struct QuoteExactInputSingleParams { address tokenIn; address tokenOut; uint256 amountIn; uint24 fee; uint160 sqrtPriceLimitX96; }',
    'function quoteExactInputSingle(QuoteExactInputSingleParams params) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)'
  ]),
  positions: parseAbi(['function ownerOf(uint256) view returns (address)', 'function positions(uint256) view returns (uint96, address, address, address, uint24, int24, int24, uint128, uint256, uint256, uint128, uint128)'])
};

export const SUPPLY = 1_000_000_000n * 10n ** 18n;
export const POOL_FEE = 10_000;
