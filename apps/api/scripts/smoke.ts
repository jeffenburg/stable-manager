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
const userId = signIn.user?.id ?? "?";
const t1 = performance.now();
console.log(`signed in as user ${userId} in ${ms(t0, t1)}`);

const health = await call("GET", "/api/health");
console.log(
  `GET  /api/health  -> ${health.status} ${JSON.stringify(health.body)} in ${health.ms} ms`,
);
if (health.status !== 200) fail("health check failed");

const unauth = await fetch(`${baseUrl}/api/worlds`);
console.log(
  `GET  /api/worlds  (no token) -> ${unauth.status} ${unauth.status === 401 ? "as expected" : "UNEXPECTED"}`,
);
if (unauth.status !== 401) fail("expected 401 without a token");

const created = await call("POST", "/api/worlds", { seed, name: `Smoke ${seed}` });
console.log(`POST /api/worlds  -> ${created.status} in ${created.ms} ms`);
if (created.status !== 201) fail(`create failed: ${JSON.stringify(created.body)}`);
const createdBody = created.body as {
  world_id: string;
  seed: string;
  counts: Record<string, number>;
  write_ms: number;
};
console.log(
  `  world_id ${createdBody.world_id}, seed "${createdBody.seed}", write ${createdBody.write_ms} ms`,
);
console.log(
  `  counts: ${Object.entries(createdBody.counts)
    .map(([k, v]) => `${k}=${v}`)
    .join(", ")}`,
);

const listed = await call("GET", "/api/worlds");
console.log(`GET  /api/worlds  -> ${listed.status} in ${listed.ms} ms`);
if (listed.status !== 200) fail(`list failed: ${JSON.stringify(listed.body)}`);
const worlds = (listed.body as { worlds: Array<{ id: string; name: string; seed: string }> })
  .worlds;
const mine = worlds.find((w) => w.id === createdBody.world_id);
console.log(`  ${worlds.length} world(s) for this user; new world ${mine ? "present" : "MISSING"}`);
if (!mine) fail("created world not in list");

console.log(`smoke OK in ${ms(t0, performance.now())}`);
process.exit(0);

// ---------------------------------------------------------------------------

async function call(method: "GET" | "POST", path: string, body?: unknown) {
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
