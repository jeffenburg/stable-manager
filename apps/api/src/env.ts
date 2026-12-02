import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

/**
 * Environment for the API, validated once per process. Missing or malformed
 * variables fail fast with the variable *name*; values are never logged.
 *
 * On Vercel the values come from project settings. Locally, `vercel dev`
 * injects pulled env; failing that, the repo-root .env.local is loaded for
 * any variable that is still unset.
 */

const EnvSchema = z.object({
  /** Supavisor transaction pooler (port 6543). Used with prepare: false. */
  DATABASE_URL: z.string().url().startsWith("postgres"),
  SUPABASE_URL: z.string().url(),
  /** Public key: verifies user JWTs via auth.getUser. Safe to ship to clients. */
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  /** Server-only. Not used by any endpoint yet; reserved for admin operations. */
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  /** Migrations only; never used at request time. */
  DIRECT_DATABASE_URL: z.string().optional(),
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  VERCEL_GIT_COMMIT_SHA: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
  if (cached) return cached;
  loadLocalEnvFile();
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Missing or invalid environment variables: ${names}`);
  }
  cached = parsed.data;
  return cached;
}

function loadLocalEnvFile(): void {
  if (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development") return;
  for (const candidate of [
    resolve(process.cwd(), "../../.env.local"),
    resolve(process.cwd(), ".env.local"),
  ]) {
    if (existsSync(candidate)) {
      // loadEnvFile never overrides variables that are already set.
      process.loadEnvFile(candidate);
      return;
    }
  }
}
