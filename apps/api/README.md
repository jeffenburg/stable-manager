# apps/api

Vercel serverless functions on the Node runtime (never Edge). The API is the
only process that talks to the database; it imports `@stable/sim` for game
logic and `@stable/db` for persistence. Production:
`https://stable-manager-api.vercel.app`.

## Endpoints

| Method | Path | Auth | Does |
| --- | --- | --- | --- |
| GET | `/api/health` | none | `{ ok, version, time }`. `version` carries the deployed commit sha. |
| GET | `/api/worlds` | Bearer JWT | The caller's worlds: `id`, `name`, `seed`, `current_date`, `created_at`. |
| POST | `/api/worlds` | Bearer JWT | Body `{ seed?, name? }`. Generates a world with `generateWorld`, saves it, returns `{ world_id, seed, name, counts, write_ms }` with 201. |

Auth is a Supabase access token in `Authorization: Bearer <jwt>`, verified by
calling Supabase Auth (`auth.getUser`) with the publishable key. Anything else
is a 401. The database connection is the `postgres` role through the
transaction pooler, which bypasses Row Level Security, so every query filters
by the authenticated user's id explicitly.

## Layout

```
functions/       TypeScript source of each function (one file = one route)
api/             bundled .mjs per function, served by `vercel dev` (gitignored)
.vercel/output/  Build Output API tree that production deploys (gitignored)
src/             shared helpers: env (Zod), auth, db handle, http routing/errors
scripts/         build.mts (esbuild bundler), smoke.ts (end-to-end test)
public/          static files (robots.txt), copied into the output tree
vercel.json      install and build commands
```

Functions import workspace packages (`@stable/sim`, `@stable/db`,
`@stable/content`) only through the bundle. Two Vercel behaviours force this:
its Node builder compiles the project's own TypeScript but traces
`node_modules` as JavaScript (our packages ship as `.ts` source), and it picks
the builders to run from the deployment's original file list, so anything
produced during the build is invisible to it. `scripts/build.mts` therefore
bundles every function with all dependencies inlined and writes the Build
Output API tree (`.vercel/output/`: one `.func` folder per function with its
runtime `nodejs26.x` and `maxDuration` 60, plus `static/`). Vercel deploys that
tree as-is. The same bundles land in `api/*.mjs` for `vercel dev`. Do not put
source files under `api/`.

## Running locally

From the repo root, with `.env.local` filled in:

```
pnpm --filter @stable/api run build      # bundle functions -> apps/api/api/*.js
vercel dev --listen 3000                 # serves http://localhost:3000/api/*
pnpm --filter @stable/api run smoke      # sign in, create a world, list worlds
```

`vercel dev` reads env from the linked project and from `.env.local`; the
functions also load the repo-root `.env.local` for any variable still unset.
Rebuild after changing a function or a workspace package (`vercel dev` serves
whatever is in `api/`).

Run `vercel` commands from the repo root. The project is linked there (the
gitignored `.vercel/` folder) and its Root Directory is `apps/api`; running
from `apps/api` uploads the wrong tree.

## Deploying

```
vercel --prod            # from the repo root
pnpm --filter @stable/api run smoke https://stable-manager-api.vercel.app
```

Pushes to `main` also deploy through the GitHub integration. Vercel blocks
builds whose commit author is not a member of the team, so commits must be
authored by the GitHub account linked to the Vercel user (set per repo with
`git config user.email`).

Project settings that live in the Vercel dashboard, not in the repo: Root
Directory `apps/api` with "Include source files outside of the Root Directory"
on, Framework Preset "Other", Node.js 26. `vercel.json` carries the install
command (`cd ../.. && pnpm install --frozen-lockfile`) and the build command
(`pnpm run build`, which is `scripts/build.mts`). `maxDuration` is set per
function in the generated `.vc-config.json`, not in `vercel.json`.

## Environment variables (names only)

| Variable | Used for | Where |
| --- | --- | --- |
| `DATABASE_URL` | Transaction pooler (port 6543), `prepare: false`; every request | Vercel + `.env.local` |
| `DIRECT_DATABASE_URL` | Session pooler or direct (port 5432); migrations and harness only | Vercel + `.env.local` |
| `SUPABASE_URL` | Auth endpoint for token verification | Vercel + `.env.local` |
| `SUPABASE_PUBLISHABLE_KEY` | `auth.getUser` | Vercel + `.env.local` |
| `SUPABASE_SECRET_KEY` | Reserved for server-side admin calls; unused today | Vercel + `.env.local` |
| `SMOKE_EMAIL`, `SMOKE_PASSWORD` | The smoke test's Supabase Auth user | `.env.local` only |

Values are set in Vercel with `vercel env add <NAME> <environment>` for
Production and Preview, piped from `.env.local`; they are never printed or
committed. `src/env.ts` validates the set at startup and fails naming the
variable, never the value.

## Not here yet

tRPC (comes with a second client), `POST /worlds/{id}/advance`, action log,
save export, rate limiting, Sentry. See DESIGN.md §15 and §18.
