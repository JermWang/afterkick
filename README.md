# Afterkick

Coins on Elysium whose trading fees play a lineup of Hyperliquid perps. A creator launches a coin and links up to ten
perps (market, side, leverage). Every trade of the coin pays a 1% Uniswap v3 pool fee. The coin's share of that fee moves
to its own Hyperliquid account and opens the lineup's perps one round at a time. A profitable round comes back to Elysium,
buys the coin, and drops it to recent Elysium traders who don't hold it.

## How the money moves

| Step | Where | Code |
| --- | --- | --- |
| Launch: token, 1% pool vs WHYPE, the whole supply locked as one-sided liquidity, an optional first buy in the same tx | Elysium | `contracts/AfterkickLauncher.sol` `launch()` |
| Fees: anyone calls `collect()`. HYPE side 80% to the coin's wallet and 20% to the treasury (both fixed at deploy). Coin side to the drops | Elysium | `collect()`, `server/engine.mjs` `collectStep` |
| Fees to Hyperliquid: coin wallet HYPE → Relay → USDC in the same address's Hyperliquid perps account | Elysium → Hyperliquid | `server/relay.mjs` `feesIn` |
| Round: isolated leverage, IOC entry, TP/SL triggers on the whole position, time limit | Hyperliquid | `server/hl.mjs` `openLeg`, `closeLeg` |
| Win home: profit after fees and funding → Relay → HYPE on Elysium (wins under `WIN_MIN_USD` are saved up). The plan is saved before signing and checked against Hyperliquid's ledger by nonce, so a win is never sent twice | Hyperliquid → Elysium | `relay.mjs` `planOut`/`runOut`, `engine.mjs` `outStep` |
| Buy + drop: SwapRouter02 buy with a price floor taken when the win was planned, then `drop()` from the coin's wallet to up to 50 randomly picked eligible wallets | Elysium | `engine.mjs` `rollStep`, `eligible` |

Each coin's wallet is derived from `MASTER_MNEMONIC` (index 1, 2, …). The same address is its Hyperliquid account.
**The trading side is custodial: the server holds these keys.** The pool liquidity is not: the launcher holds it, and
no function exists that removes it.

Elysium facts used here: chain 99901; Uniswap v3 factory `0x1707…7a9f`, position manager `0xF025…da6f`, SwapRouter02
`0x2d01…Fe65`, QuoterV2 `0x204F…0498`; WHYPE `0xbA87…5E81` (Kinetiq's verified aeWETH). Elysium has no live HyperCore
access yet, and its canonical bridge takes about 24 hours, so Relay moves the money (about 1 second; roughly 0.7% on 5 HYPE
when quoted).

## Run it

```powershell
npm install --ignore-scripts
```

```powershell
npm test
```

```powershell
npm run local:fork
```

- `npm test` runs the contract tests and the end-to-end tests on a local Anvil fork of Elysium mainnet (the real Uniswap
  deployment).
- `npm run local:fork` serves the full site on http://127.0.0.1:4178 against a fork, with throwaway keys and the round
  engine paused.
- `HL_LIVE=1 node --test test/hl-signing.test.mjs` checks the engine's signed Hyperliquid actions against mainnet with an
  empty key: Hyperliquid recovers the signer and refuses only because the account doesn't exist.
- After editing a contract, `npm run compile` rebuilds `artifacts/` and the public reproducible build in `public/source/`.

## Go live

The server sets itself up:

- On first boot it creates its own keys in `DATA_DIR/keys.json`, on a private volume with file mode 600. If
  `MASTER_MNEMONIC`, `LAUNCH_SIGNER_KEY`, `KEEPER_PRIVATE_KEY` and `ADMIN_TOKEN` are set, it uses those instead.
- If no `LAUNCHER_ADDRESS` is set, it deploys the launcher itself once its operations wallet holds enough HYPE on Elysium
  for gas. The owner defaults to `TREASURY_ADDRESS`.
- It reads every setting back from the chain before opening launches.
- `GET /api/health` shows the operations wallet and what it is waiting for.

On Railway it runs as one replica with a volume at `/data`. You can still deploy the launcher by hand with
`npm run deploy:launcher -- --mainnet`.

Before announcing:

1. Run a small first round and check that every step's transaction is on `/proof`.
2. Run larpcheck.app on the site, the CA and the launch post.

To pause new rounds, set `ENGINE_PAUSED=1`, or send `POST /api/admin/pause {"paused":true}` with the header
`x-admin-token`. Open positions keep their TP/SL on Hyperliquid.

## What it does not do

The site's Proof page lists these too:
- no promised wins;
- custodial trading accounts;
- Relay as an outside dependency;
- owner settings for future launches only;
- drops only to wallets that sent and received their own Uniswap v3 buy of at least 0.1 HYPE, picked at random (harder to farm, not impossible);
- no independent audit.
