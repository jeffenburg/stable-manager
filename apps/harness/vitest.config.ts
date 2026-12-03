import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "harness",
    include: ["src/**/*.test.ts"],
    // World-scale tests generate 1,500 horses; 5 s is a unit-test budget.
    // 90 s: the packages' suites run at once under `pnpm check`, often beside the Expo dev server.
    testTimeout: 90_000,
  },
});
