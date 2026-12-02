import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

/**
 * Smoke test for the API. Signs in as the smoke user with Supabase Auth,
 * creates a world through POST /api/worlds, lists worlds through GET
 * /api/worlds, and prints counts and timings.
 *
 *   pnpm --filter @stable/api run smoke                    # http://localhost:3000
 *   pnpm --filter @stable/api run smoke https://<host>     # a deployment
 *
 * Needs SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SMOKE_EMAIL and SMOKE_PASSWORD
 * in the repo-root .env.local. Nothing secret is ever printed.
 */

const baseUrl = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const seed = process.argv[3] ?? `smoke-${Date.now().toString(36)}`;

interface CallResult {
  status: number;
  body: unknown;
  ms: number;
}

interface CreatedWorld {
  world_id: string;
  seed: string;
  counts: Record<string, number>;
  write_ms: number;
}

async function main(): Promise<void> {
  loadEnv();
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const publishableKey = requireEnv("SUPABASE_PUBLISHABLE_KEY");
  const email = requireEnv("SMOKE_EMAIL");
  const password = requireEnv("SMOKE_PASSWORD");

  const t0 = performance.now();
  const supabase = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: signIn, error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError || !signIn.session) {
    fail(`sign-in failed: ${signInError?.message ?? "no session"}`);
  }
  const token = signIn.session.access_token;
  console.log(`signed in as user ${signIn.user?.id ?? "?"} in ${ms(t0, performance.now())}`);

  const health = await call("GET", "/api/health", token);
  console.log(
    `GET  /api/health  -> ${health.status} ${JSON.stringify(health.body)} in ${health.ms} ms`,
  );
  if (health.status !== 200) fail("health check failed");

  const unauth = await fetch(`${baseUrl}/api/worlds`);
  console.log(
    `GET  /api/worlds  (no token) -> ${unauth.status} ${unauth.status === 401 ? "as expected" : "UNEXPECTED"}`,
  );
  if (unauth.status !== 401) fail("expected 401 without a token");

  const created = await call("POST", "/api/worlds", token, { seed, name: `Smoke ${seed}` });
  console.log(`POST /api/worlds  -> ${created.status} in ${created.ms} ms`);
  if (created.status !== 201) fail(`create failed: ${JSON.stringify(created.body)}`);
  const world = created.body as CreatedWorld;
  console.log(`  world_id ${world.world_id}, seed "${world.seed}", write ${world.write_ms} ms`);
  console.log(
    `  counts: ${Object.entries(world.counts)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ")}`,
  );

  const listed = await call("GET", "/api/worlds", token);
  console.log(`GET  /api/worlds  -> ${listed.status} in ${listed.ms} ms`);
  if (listed.status !== 200) fail(`list failed: ${JSON.stringify(listed.body)}`);
  const worlds = (listed.body as { worlds: Array<{ id: string }> }).worlds;
  const present = worlds.some((w) => w.id === world.world_id);
  console.log(
    `  ${worlds.length} world(s) for this user; new world ${present ? "present" : "MISSING"}`,
  );
  if (!present) fail("created world not in list");

  console.log(`smoke OK in ${ms(t0, performance.now())}`);
}

async function call(
  method: "GET" | "POST",
  path: string,
  token: string,
  body?: unknown,
): Promise<CallResult> {
  const start = performance.now();
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // leave as text
  }
  return { status: res.status, body: parsed, ms: Math.round(performance.now() - start) };
}

function ms(from: number, to: number): string {
  return `${Math.round(to - from)} ms`;
}

function fail(message: string): never {
  console.error(`smoke FAILED: ${message}`);
  process.exit(1);
}

function loadEnv(): void {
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

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (expected in .env.local at the repo root)`);
  return value;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
