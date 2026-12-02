import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "drizzle-kit";

// Migrations use the DIRECT connection (port 5432), never the pooler.
// Values come from the repo-root .env.local, which is never committed.
const envFile = resolve(import.meta.dirname, "../../.env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const url = process.env.DIRECT_DATABASE_URL;
if (!url) {
  throw new Error("DIRECT_DATABASE_URL is not set (expected in .env.local at the repo root)");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
