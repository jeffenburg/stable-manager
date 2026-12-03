# Stable Manager — conventions for AI-assisted sessions

Read `DESIGN.md` before doing anything non-trivial. It is the game design document
and the architectural source of truth. When code and DESIGN.md disagree, say so;
do not silently pick one.

## What this is

A single-player, Championship-Manager-style horse racing stable management game.
GB/IRE flat racing only in v1. React Native (Expo) app, Vercel API, Supabase
Postgres, and one pure TypeScript simulation package shared by all of them.
A world is one save game / career; all world tables cascade from it.

## Non-negotiables

- **All game logic lives in `packages/sim` and is pure.** No I/O, no `Date.now()`,
  no `Math.random()`. Every random draw comes from the seeded PRNG passed in.
  Same inputs + same seed = same output, on any machine.
- **Zod schemas in `packages/sim` are the single definition of every entity.**
  DB schema (Drizzle), API types and app types derive from them.
- **Real tracks, fictional everything else.** Track names and configuration are
  real. People, horses, race names, sponsors and owners are generated.
- **No National Hunt code in v1.** Flat only (turf and all-weather). Keep the data
  model open to it (a `code` field), but do not build jumping logic.
- **Hidden vs perceived attributes are separate.** The engine reads true
  attributes; the player and the AI stables only ever read perceived ones.
- Secrets live in `.env.local` and in the Vercel / Supabase dashboards. Never in
  the repo. `.env.example` lists the names only.

## Stack

- Node 26 LTS, pnpm 12, TypeScript strict with `noUncheckedIndexedAccess`.
- Monorepo: pnpm workspaces + Turborepo, hoisted node linker (`nodeLinker: hoisted`
  in `pnpm-workspace.yaml`; Expo and Metro need a flat `node_modules`). pnpm 12 reads
  its settings from `pnpm-workspace.yaml`, not `.npmrc`.
  - `apps/mobile` — Expo SDK 58 (Expo Router, TypeScript). Expo owner is `jeffenburger`.
    Runs in Expo Go only for now: no dev client, no native module Expo Go lacks.
  - `apps/api` — Vercel serverless functions, Node runtime (never Edge).
  - `apps/harness` — Node CLI for generating worlds, running races, tuning stats.
  - `packages/sim` — `@stable/sim`, pure game logic.
  - `packages/content` — `@stable/content`, JSON data: tracks, fixture templates,
    archetypes, name lists, text templates. The ordinary weekly meetings in the season
    template are generated: edit the spec in `packages/content/scripts/build-fixtures.mjs`
    and run `pnpm --filter @stable/content run fixtures`; never edit a `_reg` fixture by hand.
  - `packages/db` — `@stable/db`, Drizzle schema and migrations.
- Database: Supabase Postgres. Serverless functions use the Supavisor
  transaction-mode pooler (port 6543) with `prepare: false`; migrations use the
  direct connection (port 5432). The app never talks to the database directly and
  never holds the service-role key. Only the server (API, migrations, harness) ever
  connects with a role that bypasses RLS, so every API query filters by the
  authenticated user id itself.
- Whole-world writes go through `saveWorld` in `packages/db` (chunked multi-row
  inserts, 500 rows each, one transaction, foreign-key order). `rowsToWorld` restores
  the sim ordering invariant (every World array sorted by id), so a World survives
  the database unchanged.
- Vercel: run `vercel` from the repo root (the project is linked there; Root Directory
  is `apps/api`). Functions live in `apps/api/functions` and are bundled by
  `apps/api/scripts/build.mts`, which writes the Build Output API tree
  (`apps/api/.vercel/output`) for production and `apps/api/api/*.mjs` for `vercel dev`;
  they import workspace code only through that bundle, because Vercel neither
  compiles TypeScript in `node_modules` nor sees files created during the build.
  Env values go to Vercel with `vercel env add`, piped from `.env.local`, and are
  never printed.
- Tests: Vitest. Lint/format: Biome.
- App design system: `apps/mobile/src/ui/tokens.ts` transcribes `docs/design/DESIGN-NOTES.md`
  (one accent, warm off-white text, glass panels over the racecourse photo, Barlow
  Condensed + Inter). Screens compose `apps/mobile/src/ui` components and never restyle
  them inline. The notes win over the session prompt where they differ.
- The app shows perceived attributes only. `apps/mobile/src/lib/no-true-attributes.test.ts`
  fails the build if any app source mentions the hidden attribute field, even in a
  comment. Type codes (SP/SM/M/MD/ST/AW/?), trip and going words and staff opinions
  come from `packages/sim/src/perception`, never from the archetype.
- Metro (`apps/mobile/metro.config.js`) watches the workspace root and resolves from the
  hoisted root `node_modules`; workspace packages expose TypeScript source through
  `main`/`exports` and Metro compiles it directly. The app typecheck excludes `.expo/`
  because Expo's generated typed-routes file is stale locally and absent in CI, so
  hrefs are plain strings.
- Zustand selectors return stable references; derived lists go through memoised hooks
  in `apps/mobile/src/state/selectors.ts`. Continue runs `tickDay` from the world store.
- The new career flow's sim lives in `packages/sim/src/start` (registration, the sale, the
  first owner, day one). Everything it generates for the start (lots, owners, their horses)
  takes ids after the generated world's, is never lifted out of an AI stable, and is appended
  with `sortById`, so the world fingerprint never moves when the player chooses.
- Money goes through `move` in `packages/sim/src/money/money.ts`, never by editing a balance:
  it writes the player's ledger row and tallies the flow. Entry fees, the penalty, race-day
  money and month-end all use it.
- Saves are local SQLite (`expo-sqlite`, `apps/mobile/src/db/careers.ts`): one `career`
  row per save with the World as JSON in its Zod shape, race logs in a `race_log` table
  loaded on demand. `packages/sim/src/schema/version.ts` `SCHEMA_VERSION` is stored
  with every save; bump it when a schema change makes old Worlds fail `WorldSchema.parse`.
  The pure half (`apps/mobile/src/lib/saves.ts`) is tested; the SQLite half is not run
  under Vitest. Autosave is debounced to one write a second and never runs mid-tick.
- Tracks and courses are copied into each world (world-scoped tables keyed by
  `(world_id, id)`), not shared reference data as DESIGN.md §16 has it. A later
  content update must never alter an existing save. Every world table carries
  `world_id` with ON DELETE CASCADE, so a save is one delete.
- Windows development machine: no shell scripts in `package.json` that assume
  bash; use Node scripts or cross-platform commands.

## Engine, tick and logs

- **Seeds.** Every draw is named: the engine runs on `${seed}/race:${race.id}` with a fork per
  runner (`runner:${horse_id}` → day, jitter, traffic) and one for pace; the tick on
  `${world.seed}/day:${date}`; learning on `${seed}/learn:${race.id}`; debriefs on
  `${seed}/debrief:${race.id}:${horseId}`; the starting sale on `${seed}/sale:${lot}`. Adding a
  draw to one fork never moves another. `startRace` from the pre-race screen uses the same seed
  as the tick would, so the result is identical log for log.
- **The race log** (`RaceLogSchema`): the runner ids in racecard order, one segment per furlong
  with each runner's position and lateral slot sampled at the leader's time, event tags per
  runner per segment (small integers, 0 is nothing), and the result: finishing order as runner
  indexes, lengths behind the winner, the winner's time and the leader's time per segment. The
  app replays it by interpolation; nothing is simulated on the device after the line.
- **Day tick order** (`packages/sim/src/tick/day.ts`): date + 1 → snapshot every horse's
  state as `yesterday` → close the entries that close today, and any that fell due before the
  save (catch-up) → declare → run leftover due races → training for every horse not racing
  today → month-end on the first (owners' invoices, rent, wages, feed, routine vet and farrier)
  → today's races in off-time order, except those with a player runner, which are left
  pending (`race_pending`) for the pre-race screen → a `money` event summarising the
  player's day → events. `tickDay` also returns the day's `flow` (money in and out of the
  world); tests and the harness assert `conservationGap(before, after, flow) === 0`. A pending race left unstarted
  runs at the next tick with the last-set instructions.
- **Where entries happen.** The player enters from the race card (`enterHorse`, which checks
  eligibility and the fee); AI stables enter inside the tick during the same window. Entries
  close five days out, declarations two; the ballot runs at closing.
- **Speed gate.** `pnpm harness speed`: a 16-runner race must average under 5 ms on a quiet
  machine (exit code 2 otherwise); `stats` reports the same gate over 10,000 races. The Vitest
  suite only asserts 25 ms, a sanity bound that survives a loaded laptop.

## Commands

- `pnpm install` — install everything.
- `pnpm check` — typecheck and lint every package, then the tests on their own (the race
  speed gate needs the CPU to itself). Must pass before any commit.
- `pnpm harness <command>` — run the tuning harness (see `apps/harness/README.md`);
  `pnpm harness speed` is the engine's speed gate.
- `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:studio` — drizzle-kit against
  `DIRECT_DATABASE_URL` from `.env.local`.
- `pnpm harness db:roundtrip --seed 42` — write a world to Postgres, read it back,
  compare, delete. Needs a database, so it is not part of `pnpm check`.
- `pnpm --filter @stable/api run build` then `vercel dev` — run the API locally;
  `pnpm --filter @stable/api run smoke [url]` — end-to-end test (see `apps/api/README.md`).
- `pnpm mobile` — start the Expo dev server; scan the QR code with Expo Go (see
  `apps/mobile/README.md`). Stop it before `pnpm add` in the workspace: Metro's watcher
  holds new `node_modules` directories open on Windows and the install fails.

## How to work

- Small, named commits. One concern per commit.
- When adding a sim feature, add the Vitest test first and a determinism check
  (run twice with the same seed, assert deep equality).
- Prefer plain functions and data over classes. No dependency injection frameworks.
- Keep `packages/sim` free of Node-only APIs so it runs in the browser and React Native.
- When a tuning constant is changed, add a dated line to `TUNING.md` with the
  reason and the before/after harness numbers.
- Ask before adding a dependency to `packages/sim`. The target is zero runtime
  dependencies there except `zod`.
