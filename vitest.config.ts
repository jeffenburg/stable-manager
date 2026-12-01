import { defineConfig } from "vitest/config";

// Root Vitest config. Each package is a project with its own vitest.config.ts,
// so `pnpm test` runs everything and `vitest --project sim` runs one package.
export default defineConfig({
  test: {
    projects: ["packages/*", "apps/harness"],
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["packages/*/src/**", "apps/harness/src/**"],
      exclude: ["**/*.test.ts"],
    },
  },
});
