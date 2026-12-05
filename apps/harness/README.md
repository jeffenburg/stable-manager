# apps/harness

The tuning harness: a Node CLI that imports `@stable/sim` directly and prints
statistics. It is how the game gets balanced long before there is a UI
(DESIGN.md §15 and §17). It never touches the database or the API.

## Running

From the repo root:

```
pnpm harness generate --seed 42
pnpm harness generate --seed 42 --json
pnpm harness generate --seed 7 --stables 5 --horses 100
pnpm harness --help
```

The CLI runs through `tsx`, so there is no build step. It is cross-platform
and works from PowerShell.

## Commands

| Command | What it does |
| --- | --- |
| `generate` | Generate a world from a seed and print counts, horses per stable, mean true ability and potential by age, and the archetype mix. `--json` emits the same statistics as JSON for other tools. |
| `race` | Run one race from the generated world with a synthetic field and print the card (with each runner's effective rating and day σ), the per-furlong running order with event marks, the result with margins and the phrases. `--race <id>`, `--runners`, `--going`, `--race-seed`. |
| `stats` | Run N races (default 10,000) with realistic synthetic fields and report favourite strike rate, 20/1-equivalent winners, winning distances by band, front-runner shares at 5f and 1m4f, the Chester draw effect and the speed gate (10,000 races < 30 s, < 5 ms per 16-runner race). Exit code 2 if the gate fails. |
| `speed` | The speed gate on its own: a 16-runner 7f field, 50 warm-up races, then 1,000 timed; prints ms per race against the 5 ms limit and exits 2 if it fails. Run it on a quiet machine; the Vitest suite only checks the engine is not an order of magnitude off (25 ms). |
| `econ` | The economy run (DESIGN.md §17): an AI-piloted player on the `naive` policy (every horse in the first race that will have it) and the `sensible` one (fit and fresh before a run, local meetings and suitable handicaps first, work until fit and easy after a run, the fee at the going rate) over `--seasons` (default 3, rolling the calendar on each year) for `--seeds` careers each (default 4), with conservation asserted on every tick. Prints survival and the median balance by month, runs and wins, and the §17 bands at month 18 when the run reaches it; exit 2 when a band fails. `--policy naive|sensible|both`. A season of one career takes about half a minute. |
| `db:roundtrip` | Generate a world, write it to Postgres in chunked multi-row inserts (500 rows each) inside one transaction, read it back, deep-compare with the original, report timings, and delete it. Needs `DATABASE_URL` in the root `.env.local`; `--direct` uses `DIRECT_DATABASE_URL`. Not part of `pnpm check` because CI has no database. |

Planned (DESIGN.md §17, Phase 2):

| Command | What it will do |
| --- | --- |
| `ageing` | The ageing check (DESIGN.md §5 "Ageing"): development alone, every Monday for `--seasons` years (default 6) on routine canters, one population followed as it ages. Prints mean ability and soundness by racing age each 1 January, the mean weekly ability change in the weeks either side of each 1 January (a step means the curve reads the racing age), each development curve's cohort of two-year-olds by year, and the two-to-three reshuffle: rank correlation, how many of the best tenth stay there, how many middle and bottom-half two-year-olds reach it, and the crop's spread. A second or two. |
| `handicap` | The handicapper check (DESIGN.md §7, §17): tick a world through `--seasons` (default 2) and print, every eight weeks, the rated horses, the median, top one per cent and best rating, the mean gap between rating and true ability on the same scale, the mean absolute gap and the correlation. Exit 2 unless at the end the mean gap is within ±2 lb, the best is at most 135 and the correlation at least 0.75. About three minutes for two seasons. |
| `tick` | Run the day tick for N days (default 7, `--days`): entries close, AI stables form fields on their perceived attributes, the ballot runs, runners are declared with weights, draws and jockeys, and every race on the day's card is run with the results written back (form lines, fatigue, what each yard learned). Prints a per-day summary, every declared or run race with its field size, ballot count and status, mean field by race type, and the card of one race (`--race <id>` to choose) with its running order and result once run. |
| `seasons` | Run N seasons with scripted AI policies in the player's seat and write per-season stats |

## Layout

- `src/cli.ts` argument parsing (Node's built-in `parseArgs`) and command dispatch
- `src/stats.ts` pure statistics over a `World`; what tests and future dashboards consume
- `src/race-print.ts` text rendering of a race: card, running order, result
- `src/race-stats.ts` the §17 statistics run and the speed gate
- `src/db-roundtrip.ts` the database round trip (write, read, compare, delete)
- `src/env.ts` loads the root `.env.local` with Node's built-in loader; values are never printed
- `src/format.ts` dependency-free text tables
- `src/stats.test.ts` Vitest tests, run as part of `pnpm check`

## Conventions

- Statistics functions are pure and tested; the CLI only formats and prints.
- Same seed, same output. If a harness number changes without a code change,
  that is a determinism bug in `@stable/sim`.
- When a tuning constant changes, record the before/after harness numbers in
  the root `TUNING.md`.
