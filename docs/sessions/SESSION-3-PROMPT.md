# Session 3 kickoff prompt — database and API on real infrastructure

Before pasting: do these two things yourself (5 minutes).

1. Create `.env.local` in the repo root (it is git-ignored) with these lines, filling
   the values from your password manager and the Supabase dashboard
   (Project Settings → Database → Connection string, and Project Settings → API):

   ```
   DATABASE_URL=postgresql://postgres.<project-ref>:<db-password>@aws-0-us-east-1.pooler.supabase.com:6543/postgres
   DIRECT_DATABASE_URL=postgresql://postgres.<project-ref>:<db-password>@aws-0-us-east-1.pooler.supabase.com:5432/postgres
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_ANON_KEY=<anon key>
   SUPABASE_SERVICE_ROLE_KEY=<service role key>
   SMOKE_EMAIL=<a test email you control>
   SMOKE_PASSWORD=<a throwaway password>
   ```

   Copy the exact pooler hostname from the dashboard; the region prefix may differ.
   The transaction pooler is port 6543, the session/direct pooler is 5432.

2. In the Supabase dashboard: Authentication → Users → Add user → create the
   `SMOKE_EMAIL` / `SMOKE_PASSWORD` user with "auto confirm" ticked. This is the
   account the smoke test signs in as.

Then paste everything below the line into Claude Code with the repo open.

---

Read `CLAUDE.md` and `DESIGN.md` (§15 Technical architecture and §16 Data model in
particular) before starting. This is Session 3 of the setup checklist in DESIGN.md
§18. Session 2 is complete and pushed: the monorepo, `@stable/sim` with
`generateWorld(seed)`, `@stable/content`, the harness and CI all exist and
`pnpm check` is green.

A `.env.local` exists in the repo root with `DATABASE_URL` (Supabase transaction
pooler, port 6543), `DIRECT_DATABASE_URL` (port 5432), `SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SMOKE_EMAIL` and
`SMOKE_PASSWORD`. You may read these variables to run commands. **Never print,
log, echo or commit their values**, and never write them into any file other than
`.env.local`. If a value seems missing or malformed, tell me which variable and
stop.

Work one step at a time. After each step run the relevant check, show me the
result, and stop so I can review before you continue. Commit each step with the
message I give you or a sensible conventional-commit message if I do not. Do not
`git push`; I will.

1. **Hoisted node linker.** Expo under pnpm needs `node-linker=hoisted`, and it is
   a workspace-wide setting, so decide it now rather than in Session 4. Set it in
   `.npmrc`, delete `node_modules` and the lockfile's linker-dependent state as
   needed, run `pnpm install`, then `pnpm check`. Confirm nothing else changed.
   Commit as `chore: hoisted node linker for Expo`.

2. **Database package.** In `packages/db`, add `drizzle-orm`, `postgres`
   (postgres-js) and `drizzle-kit`. Write the Drizzle schema for the Phase 0
   subset as **world-scoped tables**: `world`, `stable`, `person`, `horse`,
   `track`, `course`, `fixture`, `race`, `entry`. Every table except `world`
   carries `world_id` with `ON DELETE CASCADE` so a save is one delete. Tracks and
   courses are copied into each world rather than shared (a deviation from
   DESIGN.md §16, chosen so that later content updates never alter an existing
   save; note it in CLAUDE.md). Hidden attribute blocks, state, perception and
   other nested objects go in `jsonb` columns typed with Drizzle's `$type<>()`
   against the `@stable/sim` types; anything queried, sorted or joined is a real
   column (ids, dates, names, ratings, money, status, foreign keys). Add
   `drizzle.config.ts` using `DIRECT_DATABASE_URL`, and a `createDb(url)` factory
   using the postgres-js driver with `prepare: false` (required by the
   transaction pooler). Indexes per DESIGN.md §16: `(world_id, date)` on anything
   dated and `(world_id, stable_id)` on horses and entries. Typecheck must pass.

3. **Mappers.** In `packages/db`, write `worldToRows(world)` that turns a
   `World` from `@stable/sim` into insert row arrays for each table, and
   `rowsToWorld(rows)` that reverses it. Test them in Vitest with no database:
   `rowsToWorld(worldToRows(generateWorld("42")))` must deep-equal the original.
   This is the correctness proof for the whole persistence layer; do not skip it.

4. **First migration.** Generate the migration with drizzle-kit, review the SQL
   with me, then run it against the dev project using `DIRECT_DATABASE_URL`. Add
   root scripts `db:generate`, `db:migrate` and `db:studio`. Show me the list of
   tables created (query `information_schema.tables`, do not print connection
   details). I will also check the Supabase dashboard. Commit as
   `feat(db): Drizzle schema and first migration`.

5. **Row Level Security.** Add a hand-written SQL migration (drizzle-kit custom
   migration) that enables RLS on every world table and adds policies: `world`
   rows are visible and writable only where `user_id = auth.uid()`; every other
   table's policy checks `EXISTS (SELECT 1 FROM world w WHERE w.id = world_id AND
   w.user_id = auth.uid())`. The API will connect with the service role (which
   bypasses RLS), so these policies are defence in depth for any future direct
   client. Run it. Verify RLS is enabled on every table via `pg_tables` and show me.
   Commit as `feat(db): row level security on world tables`.

6. **Round-trip against the real database.** Add a harness command
   `pnpm harness db:roundtrip --seed 42` that generates a world, writes it with
   `worldToRows` in chunked multi-row inserts inside one transaction (chunks of
   500 rows), reads it back with `rowsToWorld`, deep-compares, reports timing, and
   deletes the world. Run it. If the write takes more than 10 seconds, tell me
   before optimising. This command is not part of `pnpm check` because CI has no
   database. Commit as `feat(harness): db:roundtrip`.

7. **API scaffold.** In `apps/api`, create a Vercel project layout using plain
   Vercel serverless functions on the **Node runtime** (never Edge), TypeScript,
   with `@vercel/node` types. No framework yet; tRPC comes when there is a second
   client. Endpoints:
   - `GET /api/health` → `{ ok: true, version, time }`.
   - `POST /api/worlds` → requires `Authorization: Bearer <Supabase JWT>`;
     verifies it by calling Supabase Auth with the anon key (`auth.getUser`) and
     takes `user_id` from the result; validates the body `{ seed?: string, name?:
     string }` with Zod; calls `generateWorld`; writes it with the mapper and a
     service-role connection; returns `{ world_id, seed, counts }`. Reject anything
     without a valid token with 401.
   - `GET /api/worlds` → the caller's worlds (id, name, seed, current_date,
     created_at).
   Shared helpers in `apps/api/src/`: env loading with Zod (fail fast on a missing
   variable), auth, db handle (one per function invocation, closed after). Add
   `vercel.json` with the Node runtime and function `maxDuration` of 60 seconds.
   Local run with `vercel dev` from `apps/api`; show `GET /api/health` working.

8. **Smoke test.** Add `apps/api/scripts/smoke.ts` (run with `tsx`) that signs in
   with `SMOKE_EMAIL` / `SMOKE_PASSWORD` via `@supabase/supabase-js`, calls `POST
   /api/worlds` on a base URL argument (default `http://localhost:3000`), then
   `GET /api/worlds`, and prints the counts and timings. Run it against
   `vercel dev`. Then verify in a query that the rows exist with the right
   `user_id`. Commit as `feat(api): health and worlds endpoints with smoke test`.

9. **Deploy.** Link the Vercel project from `apps/api` with `vercel link` under my
   personal Vercel scope (ask me to confirm the scope name when the CLI prompts),
   project name `stable-manager-api`. In Vercel project settings the **Root
   Directory** must be `apps/api` with "Include source files outside of the Root
   Directory" enabled, the install command `pnpm install --frozen-lockfile` run
   from the repo root, and Node 26. Tell me exactly what to click if the CLI cannot
   set these. Add the five Supabase variables to Vercel for Production and Preview
   using `vercel env add` (it will prompt; I will paste values; you never see them
   printed). Deploy with `vercel --prod`, then run the smoke script against the
   production URL. Show me the result.

10. **Wrap up.** `apps/api/README.md` (how to run locally, how to deploy, env
    variables by name). Update `CLAUDE.md` with the decisions made this session
    (world-scoped tracks, service role only on the server, hoisted linker, chunked
    inserts). Run `pnpm check` one last time. Summarise what exists and what
    Session 4 needs, then stop. I will push.
