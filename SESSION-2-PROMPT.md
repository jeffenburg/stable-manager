# Session 2 kickoff prompt

Paste everything below the line into Claude Code in VS Code, with the repo open.
Work through it one numbered step at a time; let each step finish and pass before
moving on.

---

Read `CLAUDE.md` and `DESIGN.md` in full before starting. This is Session 2 of the
setup checklist in DESIGN.md §18 ("Setup checklist"). Session 1 (accounts and
tooling) is done: Node 26, pnpm 12, Vercel CLI, EAS CLI and Git are installed on
this Windows machine, and a Supabase project `stable-manager-dev` exists. Do not
touch Supabase or Vercel in this session; that is Session 3.

Work one step at a time. After each step, run the relevant check, show me the
result, and stop so I can review before you continue. Do not run `git push`.

1. **Monorepo skeleton.** Create a pnpm workspace with Turborepo. Packages:
   `apps/mobile`, `apps/api`, `apps/harness`, `packages/sim` (`@stable/sim`),
   `packages/content` (`@stable/content`), `packages/db` (`@stable/db`). Each gets a
   minimal `package.json` and `tsconfig.json` extending a root `tsconfig.base.json`
   (strict, `noUncheckedIndexedAccess`, ES2022, `moduleResolution: bundler`). Add
   `.node-version` (26), `.npmrc`, a root `.gitignore` covering node_modules, build
   output, `.env*` except `.env.example`, Expo and Turbo caches. Add `.env.example`
   with placeholder names only: `DATABASE_URL`, `DIRECT_DATABASE_URL`,
   `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Leave
   `apps/mobile` and `apps/api` as empty placeholders with a README each; they are
   scaffolded in Sessions 3 and 4. Run `pnpm install` and show me it succeeds.

2. **Tooling.** Add Biome for lint and format, Vitest at the root with workspace
   projects, and a root `pnpm check` script that runs typecheck, lint and tests for
   every package via Turbo. Make sure all scripts are cross-platform (this is
   Windows). Run `pnpm check` on the empty workspace and show it passing.

3. **Seeded PRNG.** In `packages/sim`, implement `createRng(seed: string)` using
   xoshiro128** seeded via a string hash, returning `{ next(), int(min, max),
   pick(array), normal(mean, sd), fork(label) }` where `fork` derives an
   independent child stream from a label so that generation order changes do not
   disturb unrelated draws. Tests: determinism (same seed, same sequence), fork
   independence, and that `normal` has the right mean and sd over 100k draws.

4. **Entity schemas.** Add Zod schemas and inferred types in `packages/sim/src/schema/`
   for `Jurisdiction`, `Track`, `Course`, `Horse` (true attributes, perceived
   attributes, dynamic state, as in DESIGN.md §5), `Person` (trainer/jockey/owner/
   staff with role-specific attribute blocks), `Stable`, `Race`, `Entry`, `World`.
   Use the attribute names from DESIGN.md exactly. Every schema exported from a
   single `index.ts`. Add a test that parses a hand-written example of each.

5. **Archetypes and generators.** Add `packages/sim/src/generate/` with the horse
   archetypes from DESIGN.md §5 (speedy 2yo, sprinter, miler, middle-distance,
   stayer, mudlark, all-weather specialist, quirky talent, iron horse, plus a
   generic) as correlated attribute distributions, and `generateHorse(rng,
   archetype, age)`, `generatePerson(rng, role)`, `generateStable(rng)`. Names come
   from small placeholder name lists in `packages/content` for now (20–30 entries
   each; we will expand later).

6. **First content.** In `packages/content`, add `tracks.json` with the first 12
   GB flat tracks and their configuration fields from DESIGN.md §4 (Newmarket
   Rowley, Newmarket July, Ascot, York, Goodwood, Doncaster, Sandown, Kempton AW,
   Lingfield AW, Wolverhampton AW, Chester, Haydock), with a comment-free JSON
   schema validated by the `Track` Zod schema in a test. Where you are unsure of a
   value, use a sensible placeholder and list every placeholder in
   `packages/content/TODO.md` so I can check them against my own knowledge.

7. **World generator.** `generateWorld(seed)` in `packages/sim` that produces a
   `World` with 12 tracks, 40 stables, 1,500 horses distributed across stables,
   owners, jockeys and staff, and a 16-week summer calendar from a tiny fixture
   template. Snapshot test that proves determinism (generate twice, deep-equal)
   and sanity tests on distributions (age spread, archetype mix, horses per
   stable).

8. **Harness v0.** `apps/harness` as a Node CLI (`tsx`) with one command:
   `pnpm harness generate --seed 42` that generates a world and prints a short
   stats table (counts, mean true ability by age, archetype mix). This is the
   start of the tuning loop in DESIGN.md §17.

9. **CI.** A GitHub Actions workflow that runs `pnpm check` on pull requests and
   pushes to `main`, using the pinned Node and pnpm versions.

10. **Wrap up.** Add `TUNING.md` (empty, with a header explaining its purpose) and
    `apps/harness/README.md`. Run `pnpm check` one final time. Summarise what was
    built and what Session 3 needs, then stop. I will review and push.
