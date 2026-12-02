import { defineConfig } from "vitest/config";

// Root Vitest config. Each package is a project with its own vitest.config.ts,
// so `pnpm test` runs everything and `vitest --project sim` runs one package.
export default defineConfig({
  test: {
    projects: ["packages/*", "apps/harness", "apps/mobile"],
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["packages/*/src/**", "apps/harness/src/**", "apps/mobile/src/**"],
      exclude: ["**/*.test.ts"],
    },
  },
});
