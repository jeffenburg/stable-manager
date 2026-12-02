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
| `db:roundtrip` | Generate a world, write it to Postgres in chunked multi-row inserts (500 rows each) inside one transaction, read it back, deep-compare with the original, report timings, and delete it. Needs `DATABASE_URL` in the root `.env.local`; `--direct` uses `DIRECT_DATABASE_URL`. Not part of `pnpm check` because CI has no database. |

Planned (DESIGN.md §18, Session 4 and Phase 1):

| Command | What it will do |
| --- | --- |
| `race` | Run one race from the engine and print the log |
| `stats` | Run 10,000 races and print favourite strike rate, mean winning distance and front-runner share against the §17 bands |
| `seasons` | Run N seasons with scripted AI policies in the player's seat and write per-season stats |

## Layout

- `src/cli.ts` argument parsing (Node's built-in `parseArgs`) and command dispatch
- `src/stats.ts` pure statistics over a `World`; what tests and future dashboards consume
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
