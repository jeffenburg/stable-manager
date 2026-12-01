# apps/mobile

Placeholder. The Expo app (Expo Router, TypeScript, EAS Build) is scaffolded in
Session 4 of the setup checklist (DESIGN.md §18) with `create-expo-app`, and gets
its real UI in Phase 5.

Notes for when it is scaffolded:

- Expo owner is `jeffenburger`.
- It imports `@stable/sim` directly and talks only to the Vercel API over HTTPS.
  It never talks to the database and never holds the service-role key.
- Expo under pnpm may need `node-linker=hoisted` in `.npmrc`; decide at scaffold time.
