# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Luecria/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Luecria/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Launch Radar ranks pre-token DefiLlama protocols by implied launch value. It includes a board of 200 rows, a detail view and farm plan for each protocol, a live-token comparison, and a transparent model.

## What is new in v3

- A value-density signal (implied value per $1M TVL) adds a new sort and a per-protocol figure.
- A frozen-snapshot freshness note explains that the snapshot is sealed at 2026-11-14 and cannot be refreshed.
- The dossier fix: `dossier.json` is now written as the raw bytes `buildDossier` returns, about 430 KB, under the 1,572,864-byte gate. v2 wrote it via `JSON.stringify` of the byte array, which ballooned it to 4,675,653 bytes and failed the gate.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Open out/dashboard/index.html in a browser. The generated data.js is written to out/data.js and loaded by the dashboard.

## How it works

Implied value = TVL × 0.25 × growth × maturity × chain reach.

The board includes the watchlist above its $50M TVL floor plus up to 160 early rows below it. Each farm plan is derived from protocol category, chains, TVL, and age. The submission dossier is produced with vendor/makefun-board.ts.

https://make.fun/?ref=t2m0zqpw&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01
