import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "harness",
    include: ["src/**/*.test.ts"],
    // World-scale tests generate 1,500 horses; 5 s is a unit-test budget.
    testTimeout: 30_000,
  },
});
