import { readdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";

/**
 * Bundle each function in functions/*.ts into a self-contained api/*.js.
 *
 * Why: Vercel's Node builder compiles only the project's own TypeScript and
 * traces node_modules as JavaScript. Our workspace packages (@stable/sim,
 * @stable/db, @stable/content) are shipped as TypeScript source, so they
 * must be inlined here. npm dependencies stay external and are traced by
 * Vercel as usual, so native and dual-format packages keep working.
 *
 * Runs as the Vercel build command (vercel.json) and before `vercel dev`.
 */

const root = resolve(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
  dependencies?: Record<string, string>;
};
const external = Object.keys(pkg.dependencies ?? {}).filter((d) => !d.startsWith("@stable/"));
const entryPoints = readdirSync(resolve(root, "functions"))
  .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
  .map((f) => resolve(root, "functions", f));

rmSync(resolve(root, "api"), { recursive: true, force: true });

const t0 = performance.now();
const result = await build({
  entryPoints,
  outdir: resolve(root, "api"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  sourcemap: true,
  external,
  logLevel: "warning",
  metafile: true,
});

const outputs = Object.entries(result.metafile.outputs)
  .filter(([file]) => file.endsWith(".js"))
  .map(([file, meta]) => `${file} (${Math.round(meta.bytes / 1024)} kB)`);
console.log(
  `bundled ${entryPoints.length} function(s) in ${Math.round(performance.now() - t0)} ms, externals: ${external.join(", ")}`,
);
for (const line of outputs) console.log(`  ${line}`);
