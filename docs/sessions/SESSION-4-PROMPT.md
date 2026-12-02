# Session 4 kickoff prompt — the app and the first screens

Before pasting: have your Android phone to hand with **Expo Go** installed and
signed in as `jeffenburger`, on the same Wi-Fi as the PC. If there are design
mockups, put them in `docs/design/` first (PNG exports are fine) so Claude Code
can build to them.

Paste everything below the line into Claude Code with the repo open.

---

Read `CLAUDE.md` and `DESIGN.md` before starting, especially §5 Horses, §7 Entries,
§13 Progression and §14 UI and screens. This is Session 4 of the setup checklist
in DESIGN.md §18, as re-planned: the app comes before the race engine, because the
sim is pure and a generated world can be rendered with no API and no engine.
Sessions 2 and 3 are complete and pushed: `@stable/sim` with `generateWorld`,
`@stable/content`, `@stable/db`, the harness, CI, and a deployed API at
`https://stable-manager-api.vercel.app`.

The goal of this session is a React Native app running on an Android phone via
Expo Go that loads a generated world and shows three real screens: the Yard, the
Horse profile and the Race finder. These are the screens the owner will iterate
on for UI/UX, so build them from real data with clean, replaceable components,
not from hard-coded fixtures. If `docs/design/` contains mockups, follow them;
otherwise follow DESIGN.md §14 and keep styling plain but deliberate.

Work one step at a time. After each step run `pnpm check`, tell me what to look
at on the phone, and stop so I can review. Commit each step with a conventional
message. Do not `git push`.

1. **Expo scaffold.** Create `apps/mobile` with `create-expo-app` (latest SDK,
   TypeScript, Expo Router template), package name `@stable/mobile`, Expo `owner`
   `jeffenburger`, app name "Stable Manager", slug `stable-manager`, dark user
   interface style, portrait only. Remove the template's example screens. Wire it
   into the workspace: it depends on `@stable/sim` and `@stable/content` via
   `workspace:*`; configure Metro for the monorepo (watch the workspace root,
   resolve hoisted `node_modules`, JSON imports from `@stable/content`). Add root
   scripts `mobile` (start) and make `pnpm check` typecheck the app. Start the dev
   server, have me scan the QR code with Expo Go, and confirm a hello screen
   renders. Do not install `expo-dev-client` or any native module that Expo Go
   cannot run.

2. **World in memory.** Add a small Zustand store with `world`, `seed`,
   `playerStableId` and `loadWorld(seed)`. On first launch generate seed `"42"`
   via `generateWorld`, time it on the device and show me the number (if it is
   over 1.5 s on the phone, tell me before optimising). Choose the player's stable
   as the smallest yard with at least three horses, deterministically. Add a
   `WorldGate` that shows a plain loading state until the world exists. Add a
   hidden dev screen (reachable from Office later; for now a route) with the seed
   input, a Regenerate button, the generation time, and API health from
   `EXPO_PUBLIC_API_URL` (`.env.example` entry; default the production URL).

3. **Design tokens and components.** In `apps/mobile/src/ui/`: a `tokens.ts`
   with a dark palette (background, surface, raised surface, text primary and
   secondary, a single accent, and semantic good / warning / critical), a type
   scale (display, title, body, caption, mono for numbers), spacing on a 4-pt
   grid, radii. Components: `Screen`, `SectionHeader`, `ListRow` (title, subtitle,
   right-hand slot, chevron, onPress), `StatBar` (label, 0–100 value, optional
   band), `Pill`, `Card`, `NumberText` (tabular figures). Minimum tap targets
   44 pt. No component library dependencies.

4. **Tabs.** Expo Router bottom tabs per DESIGN.md §14: Home, Yard, Racing,
   Market, Office. Home shows the in-game date, the player's stable name and a
   placeholder inbox card; Market and Office are one-line placeholders; Office
   links to the dev screen. Icons from `@expo/vector-icons` (already in Expo).

5. **Yard.** A list of the player's horses: name, age and sex, archetype shown as
   a short type label for now (it is a stand-in for form until the engine exists),
   handicap mark or "unraced", and compact fitness and fatigue bars. Sort control:
   name, age, mark, fitness. Tap opens the profile. A header line with box count
   used / total.

6. **Horse profile.** The most-used screen in the game; build it properly:
   - Header: name, age, sex, colour, owner, pedigree line, status pill.
   - Dynamic state: fitness, fatigue, freshness, condition as `StatBar`s.
   - Staff opinion: one or two generated sentences from the *perceived*
     attributes (never the true ones), e.g. "Looks a sprinter; probably best on
     fast ground; stamina unproven". Put the sentence generator in
     `@stable/sim` as a pure function with a test, since the AI and messages will
     reuse it.
   - Perceived attributes: each as a short description plus the numeric band
     (`mean ± sd` rendered as a range), bands visible by default with a toggle in
     the dev screen to hide numbers.
   - Trip and going profile: a small inline chart of the *perceived* trip curve
     (5f to 16f) and going curve (hard to heavy), drawn with `react-native-svg`.
   - Form: "No runs yet" placeholder with the layout for future rows.
   - Actions: Enter, Set regime, Vet check, Sell as disabled stubs.
   Never render `true_attrs` anywhere in the app. Add a lint-style test in the
   app that greps `apps/mobile/src` for `true_attrs` and fails if found.

7. **Race finder.** Racing tab lists upcoming races from the world's calendar
   from the in-game date forward: date, track, race name, distance, class, prize.
   Filters: distance band (5–6f, 7–8f, 9–12f, 13f+), track, class. Race detail
   screen: conditions, the course's handedness and surface, prize breakdown, and
   an eligibility line for each of the player's horses computed by a pure
   `isEligible(horse, race)` in `@stable/sim` (age, sex, rating band, maiden /
   novice status) with tests. No entering yet.

8. **Wrap up.** Update `CLAUDE.md` with the app conventions (tokens, no true
   attributes in the app, Expo Go only for now, Metro monorepo settings),
   `apps/mobile/README.md` (how to run on a phone), run `pnpm check`, tag
   `v0.0.1`, and summarise what Session 5 (race engine and live race screen)
   needs from the app. Then stop. I will push.
