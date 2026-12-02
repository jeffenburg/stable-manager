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
3. First launch generates seed `42` (about 300 ms on a mid-range Android
   phone) and lands on Home. Office → Developer opens the dev screen: seed
   and Regenerate, generation time, the API health check, the ± range toggle,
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
  _layout.tsx       fonts, splash, WorldGate, root stack
  (tabs)/           Home · Yard · Racing · Market · Office
  horse/[id].tsx    horse profile (five tabs)
  race/[id].tsx     race detail with eligibility
  dev.tsx, ui.tsx   developer screen and component gallery
src/ui/             the design system: tokens.ts and one component per file
src/components/     PlayerHeader, BottomTabBar, WorldGate, yard/, horse/, racing/
src/state/          Zustand stores (world, prefs) and memoised selectors
src/lib/            pure helpers with Vitest tests (format, horse, races, yard-sort)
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
- **Continue** (the header's play button) advances `current_date` by one day
  and nothing else until the day tick exists.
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
