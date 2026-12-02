import { existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Load the repo-root .env.local into process.env (Node's built-in loader, no
 * dotenv). The harness runs from apps/harness via `pnpm harness`, so the file
 * is two levels up; a repo-root cwd is handled too. Values are never printed.
 */
export function loadEnv(): void {
  for (const candidate of [
    resolve(process.cwd(), "../../.env.local"),
    resolve(process.cwd(), ".env.local"),
  ]) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
  }
}

/** Read a required variable or fail with its name only. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (expected in .env.local at the repo root)`);
  return value;
}
