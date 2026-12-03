import { defineConfig } from "vitest/config";

// Pure modules only (lib/, state logic): React Native components are not
// rendered here. Screens are checked on the phone.
export default defineConfig({
  test: {
    name: "mobile",
    include: ["src/**/*.test.ts"],
    // Several tests generate and tick a whole world, like the sim's.
    // 90 s: the packages' suites run at once under `pnpm check`, often beside the Expo dev server.
    testTimeout: 90_000,
  },
});
