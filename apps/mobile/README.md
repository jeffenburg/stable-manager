# apps/mobile

The Stable Manager app: Expo SDK 58, Expo Router, TypeScript, React Native.
It imports `@stable/sim` and `@stable/content` directly and generates the
world on the device; there is no API call on the main path yet. Runs in
**Expo Go** for now: nothing is installed that Expo Go cannot run, and there
is no dev client or native build.

## Running on a phone

1. Install Expo Go on the phone (Android or iOS) and put it on the same Wi-Fi
   as the PC.
2. From the repo root:

   ```
   pnpm mobile
   ```

   This runs `expo start` in `apps/mobile`. Scan the QR code it prints with
   Expo Go (Android: the app's scanner; iOS: the camera), or type the URL it
   shows (`exp://<pc-ip>:8081`) into Expo Go's "Enter URL manually".
3. The app opens on Welcome: New career, or Continue into the last career
   (the Careers list when there is more than one). New career is Who you are:
   name, stable, region and the silks picker, with the seed under Advanced
   (`42` is the test world); Start builds the world (about 300 ms on a mid-range
   Android phone, shown for 1.6 s so the lines can be read) and goes to How you
   start: Go to the sales (the catalogue, then one sealed bidding round per lot,
   up to three horses from a £30,000 fund) or Pick your first owner (one of
   three, confirmed in a sheet). Either way the career is saved the moment the
   start is chosen and Home opens on Day one with the welcome in the inbox. Careers are saved on the phone in SQLite (`expo-sqlite`) after every
   change, so closing the app loses nothing. Office → Careers returns to the
   list; Office → Developer opens the dev screen: a new career from a typed
   seed, generation and save timing, the API health check, the ± range toggle,
   and the UI gallery.

Windows: the firewall needs Node allowed on private networks for port 8081
(the Node installer's rule covers it). If the phone cannot connect, try
`pnpm --filter @stable/mobile exec expo start --tunnel`.

Reloading: shake the phone and choose Reload, or press `r` in the Expo
terminal. The dev server watches the whole workspace, so edits in
`packages/sim` and `packages/content` reload too.

## Layout

```
src/app/            Expo Router routes
  _layout.tsx       fonts, splash, WorldGate (Welcome / Careers until a career is open), root stack
  (tabs)/           Home · Yard · Racing · Market · Office
  horse/[id].tsx    horse profile (five tabs)
  race/[id].tsx     race card; race/prerace/[id] instructions and Start; race/live/[id] the race view
  inbox.tsx         the whole inbox, from the header's envelope
  message/[id].tsx  one inbox message
  dev.tsx, ui.tsx   developer screen and component gallery
src/ui/             the design system: tokens.ts and one component per file (TextField, OptionPill, Swatch
                    are the form controls from the new-career mockups)
src/components/     PlayerHeader, BottomTabBar, WorldGate, Silks (the jacket SVG), DayTickOverlay,
                    careers/ (FrontDoor: Welcome, Careers, WhoYouAre, HowYouStart, Catalogue, Lot),
                    yard/, horse/, racing/
src/state/          Zustand stores (world + autosave, prefs), memoised selectors, useRaceLog
src/db/             careers.ts: the SQLite save file (career and race_log tables)
src/lib/            pure helpers with Vitest tests (format, horse, races, saves, yard-views, …)
assets/images/      icon, splash, racing-bg.jpg (the background photo)
metro.config.js     monorepo resolution
```

## Conventions

- **Design system first.** Colours, type, spacing, radii and shadows come from
  `src/ui/tokens.ts`, transcribed from `docs/design/DESIGN-NOTES.md`; screens
  compose the components in `src/ui` and never restyle them inline. Display
  type is Barlow Condensed, body is Inter, loaded with `expo-font`.
- **Perceived only.** The app never reads a horse's hidden attributes. A test
  (`src/lib/no-true-attributes.test.ts`) fails the build if any source file
  under `src/` mentions the field, comments included. Type codes, trip and
  going words and staff opinions all come from `@stable/sim`'s perception
  module.
- **Derived data is memoised.** Zustand selectors must return stable
  references; anything filtered or mapped from the world goes through a hook
  in `src/state/selectors.ts` or a `useMemo`.
- **Continue** (the header's play button) runs the sim's day tick behind the
  overlay; player races are left pending for the pre-race screen.
- **Saves.** `src/lib/saves.ts` is pure (serialise, parse through `WorldSchema`,
  summary, words) and tested; `src/db/careers.ts` is the only file that touches
  `expo-sqlite`. The World is one JSON blob per career; race logs are rows in
  their own table and `useRaceLog` reads them on demand. The store saves one
  second after the last change, at once on backgrounding, never mid-tick. A save
  carries `SCHEMA_VERSION` from `@stable/sim`; a mismatch is offered a new
  career and the row is kept.
- **Typecheck ignores `.expo/`.** Expo's generated typed-routes file proved
  stale and does not exist in CI, so hrefs are plain strings. Navigation is
  checked on the phone.
- **Tests** cover the pure modules only (`src/**/*.test.ts`, Node
  environment). Screens are not rendered in tests.
- **Metro** (`metro.config.js`) watches the workspace root and resolves from
  the hoisted root `node_modules`; workspace packages ship TypeScript source
  via `main`/`exports`, which Metro compiles directly. JSON from
  `@stable/content` is a normal import.

## Environment

`EXPO_PUBLIC_API_URL` (optional, `apps/mobile/.env.local`) points the dev
screen's health check at an API; it defaults to production. Expo inlines
`EXPO_PUBLIC_*` variables at bundle time, so restart the dev server after
changing one.

## Not here yet

Saving and loading through the API, entries and declarations, the live race
screen, messages, market, finances, staff. Session 5 starts with the race
engine and the live race screen (DESIGN.md §8, §14).
