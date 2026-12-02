import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, resolve } from "node:path";
import { build } from "esbuild";

/**
 * Bundle each function in functions/*.ts and lay the result out twice:
 *
 *   api/<name>.mjs                        for `vercel dev`, which serves api/ directly
 *   .vercel/output/functions/api/<name>.func/   Build Output API, what production deploys
 *
 * Why not let Vercel build the functions? Its Node builder compiles only the
 * project's own TypeScript and traces node_modules as JavaScript, so our
 * workspace packages shipped as .ts source cannot load; and it decides which
 * builders to run from the deployment's original file list, so anything
 * produced during the build is invisible to it. The Build Output API sidesteps
 * both: we hand Vercel finished functions. Bundles are fully self-contained
 * (every dependency inlined) because nothing is traced for us.
 *
 * Runs as the Vercel build command (vercel.json) and before `vercel dev`.
 */

const root = resolve(import.meta.dirname, "..");
const apiDir = resolve(root, "api");
const outputDir = resolve(root, ".vercel", "output");
const entryPoints = readdirSync(resolve(root, "functions"))
  .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
  .map((f) => resolve(root, "functions", f));

/** Node runtime for production functions. Keep in step with engines.node and the Vercel project. */
const RUNTIME = "nodejs26.x";
const MAX_DURATION_SECONDS = 60;

/** Optional native add-ons that `ws` probes with try/require; absent at runtime, which is fine. */
const external = ["bufferutil", "utf-8-validate"];

rmSync(apiDir, { recursive: true, force: true });
rmSync(outputDir, { recursive: true, force: true });

// Bundled CommonJS dependencies (postgres, ws) call require(); give the ESM output a real one.
const banner = [
  'import { createRequire as __createRequire } from "node:module";',
  "const require = __createRequire(import.meta.url);",
].join(" ");

const t0 = performance.now();
const result = await build({
  entryPoints,
  outdir: apiDir,
  bundle: true,
  platform: "node",
  format: "esm",
  outExtension: { ".js": ".mjs" },
  banner: { js: banner },
  target: "node22",
  sourcemap: true,
  external,
  logLevel: "warning",
  metafile: true,
});

// Build Output API layout.
const functionsDir = resolve(outputDir, "functions", "api");
for (const entry of entryPoints) {
  const name = basename(entry, ".ts");
  const funcDir = resolve(functionsDir, `${name}.func`);
  mkdirSync(funcDir, { recursive: true });
  copyFileSync(resolve(apiDir, `${name}.mjs`), resolve(funcDir, "index.mjs"));
  copyFileSync(resolve(apiDir, `${name}.mjs.map`), resolve(funcDir, "index.mjs.map"));
  writeFileSync(
    resolve(funcDir, ".vc-config.json"),
    `${JSON.stringify(
      {
        runtime: RUNTIME,
        handler: "index.mjs",
        launcherType: "Nodejs",
        shouldAddHelpers: true,
        maxDuration: MAX_DURATION_SECONDS,
      },
      null,
      2,
    )}\n`,
  );
}
const staticDir = resolve(outputDir, "static");
mkdirSync(staticDir, { recursive: true });
if (existsSync(resolve(root, "public")))
  cpSync(resolve(root, "public"), staticDir, { recursive: true });
writeFileSync(
  resolve(outputDir, "config.json"),
  `${JSON.stringify({ version: 3, routes: [{ handle: "filesystem" }] }, null, 2)}\n`,
);

const outputs = Object.entries(result.metafile.outputs)
  .filter(([file]) => file.endsWith(".mjs"))
  .map(([file, meta]) => `${file} (${Math.round(meta.bytes / 1024)} kB)`);
console.log(
  `bundled ${entryPoints.length} function(s) in ${Math.round(performance.now() - t0)} ms; runtime ${RUNTIME}, maxDuration ${MAX_DURATION_SECONDS}s`,
);
for (const line of outputs) console.log(`  ${line}`);
console.log(`  -> api/ (vercel dev) and .vercel/output/ (Build Output API)`);
