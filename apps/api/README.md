# apps/api

Placeholder. The Vercel API is scaffolded in Session 3 of the setup checklist
(DESIGN.md §18): `GET /api/health`, `POST /api/worlds`, Supabase Auth JWT
verification, env vars set in the Vercel dashboard.

Rules that apply from day one:

- Node runtime only, never Edge (the day tick is CPU-bound).
- Database access via `@stable/db` using the Supavisor transaction-mode pooler
  (port 6543) with `prepare: false`. Migrations use the direct connection (5432).
- All game logic is imported from `@stable/sim`; nothing here simulates anything.
