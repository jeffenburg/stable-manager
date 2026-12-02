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
  - `apps/mobile` — Expo (Expo Router, TypeScript). Expo owner is `jeffenburger`.
  - `apps/api` — Vercel serverless functions, Node runtime (never Edge).
  - `apps/harness` — Node CLI for generating worlds, running races, tuning stats.
  - `packages/sim` — `@stable/sim`, pure game logic.
  - `packages/content` — `@stable/content`, JSON data: tracks, fixture templates,
    archetypes, name lists, text templates.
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
- Tracks and courses are copied into each world (world-scoped tables keyed by
  `(world_id, id)`), not shared reference data as DESIGN.md §16 has it. A later
  content update must never alter an existing save. Every world table carries
  `world_id` with ON DELETE CASCADE, so a save is one delete.
- Windows development machine: no shell scripts in `package.json` that assume
  bash; use Node scripts or cross-platform commands.

## Commands

- `pnpm install` — install everything.
- `pnpm check` — typecheck, lint and test every package. Must pass before any commit.
- `pnpm harness <command>` — run the tuning harness (see `apps/harness/README.md`).
- `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:studio` — drizzle-kit against
  `DIRECT_DATABASE_URL` from `.env.local`.
- `pnpm harness db:roundtrip --seed 42` — write a world to Postgres, read it back,
  compare, delete. Needs a database, so it is not part of `pnpm check`.
- `pnpm --filter @stable/api run build` then `vercel dev` — run the API locally;
  `pnpm --filter @stable/api run smoke [url]` — end-to-end test (see `apps/api/README.md`).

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
