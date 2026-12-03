# Token Radar — Build the best token launch radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/whale666888/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/whale666888/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A ranked board of the protocols that record no token yet, by what their launch would
be worth, each with a seven-step farm plan. Model `radar-2`, built from the sealed
DefiLlama snapshot of 2026-11-14 (758 protocols, 40 on the watchlist).

## The model

```
implied = round( tvl_usd x peerMultiple
  x (1 + clamp(change_7d, -50, 150) / 100 x 0.6)
  x (0.7 + min(age_days, 1095) / 1095 x 0.5)
  x (1 + 0.04 x min(chains - 1, 5)) )
```

`peerMultiple` is the category's median market-cap-to-TVL ratio among live-token peers
in the snapshot (at least 4 peers, otherwise the global median of x0.21 over 128
live-token protocols), clamped to [0.02, 1.5]. No protocol name is special-cased.

## The board

- **198 rows**: every protocol that records no token and is not a wrapped, staked or
  bridged product of a protocol whose token already trades. All 40 watchlist slugs
  covered; 158 rows below the watchlist floor.
- Rank 1: Steakhouse Financial, implied $660,966,584. Rank 198: Monarq, $712,566.
- 24 live-token protocols are set aside on their own tab with their market caps.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22.18 or later, standard library only, no network. Two runs write the same bytes.
`out/` holds `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json`.

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, data, dashboard,
  screenshots and dossier.
- `lib/model.ts` — the radar-2 model, the farm plans and the board checks.
- `dashboard/` — the static page (index.html, app.css, app.js; 39,772 bytes total,
  inside the dossier's 64 KiB text cap). No network.
- `screenshots/` — the board, a protocol detail view and a filtered view (1280x1400).
- `vendor/makefun-board.ts` — make.fun's dossier library, from the kit.
- `work/gatecheck.mjs` — local mirror of the gate's seven rows.

## License

MIT. See `LICENSE`.
