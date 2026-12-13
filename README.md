# token-launch-radar
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Luecria/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Luecria/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Ranks pre-token DefiLlama protocols by implied launch value, with a 200-row board, detail and farm plan per protocol, live-token comparison, and a transparent model. The dashboard is fully static and works offline with no external assets or network calls.

## What is new in v4

- Compare tray: pin up to 3 protocols and open the side-by-side `#/compare` view with best-in-row highlights. Shared compare URLs preserve the selection.
- Risk flags derived from snapshot data: single chain, young or unknown age, fast TVL drop, density extremes, and small TVL appear as chips on the board and are explained in detail and compare views.
- CSV export downloads the currently filtered and sorted board, including density and risk flags.

The board, model, and frozen 2026-11-14 snapshot are unchanged; board serialization stays byte-identical. This is a presentation-only improvement.

## What is new in v3

Value-density figures and sorting make modeled value per $1M TVL visible, and the freshness note identifies the frozen snapshot. Writing the dossier as raw canonical JSON bytes fixed the v2 `JSON.stringify` bug: about 410 KB, below the 1,572,864-byte gate, versus 4,675,653 bytes in v2.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Replace `<snapshot.json>` with the snapshot path, then open `out/dashboard/index.html`. Snapshot data is written to `out/data.js`. `--input` also accepts a directory containing `snapshot.json`; `--output` overrides the output directory. Both flags accept `--flag value` and `--flag=value`.

## How it works

Implied value = TVL × 0.25 × growth × maturity × chain reach, rounded to whole dollars with a $1 minimum. Growth uses a 0.5 weight on weekly change clamped to -60%..120%. Maturity rises from 0.6 to 1.0 over 1095 days, assuming 365 days when age is unknown. Each extra chain adds 2%, capped at 10%.

The watchlist covers protocols above the $50M floor; the board includes up to 160 early rows. Farm plans derive their action from category, use the first chain, set capital tiers from TVL, and derive holding periods from age. They are illustrative: modeled values are estimates, participation can lose capital, and no airdrop is guaranteed.

`main.ts` uses the existing model module, preserves the exact `board.json` serialization, copies the offline dashboard and screenshots, and builds the dossier through `vendor/makefun-board.ts`. The dossier’s canonical JSON bytes are written directly to `dossier.json`.

https://make.fun/?ref=t2m0zqpw&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01
