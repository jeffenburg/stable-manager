import { defineConfig } from "vitest/config";

// Pure modules only (lib/, state logic): React Native components are not
// rendered here. Screens are checked on the phone.
export default defineConfig({
  test: {
    name: "mobile",
    include: ["src/**/*.test.ts"],
  },
});
