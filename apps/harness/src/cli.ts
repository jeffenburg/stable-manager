import { parseArgs } from "node:util";
import { generateWorld } from "@stable/sim";
import { dbRoundtrip } from "./db-roundtrip";
import { loadEnv, requireEnv } from "./env";
import { formatRoundtrip, formatWorldStats } from "./format";
import { worldStats } from "./stats";

/**
 * Tuning harness CLI (DESIGN.md §17). Run from the repo root:
 *
 *   pnpm harness generate --seed 42
 *   pnpm harness generate --seed 42 --json
 *   pnpm harness db:roundtrip --seed 42
 *
 * Commands are added as the engine grows (race, stats, seasons).
 */

const USAGE = `Usage: pnpm harness <command> [options]

Commands:
  generate        Generate a world and print summary statistics
  db:roundtrip    Generate a world, write it to Postgres, read it back,
                  compare, and delete it (needs DATABASE_URL in .env.local)

Options:
  --seed <s>      World seed (default: 42)
  --stables <n>   Number of AI stables (default: 40)         [generate]
  --horses <n>    Number of horses (default: 1500)           [generate]
  --direct        Use DIRECT_DATABASE_URL instead of the pooler [db:roundtrip]
  --chunk <n>     Rows per INSERT (default: 500)             [db:roundtrip]
  --json          Print results as JSON instead of tables
  -h, --help      Show this help
`;

interface Values {
  seed?: string;
  stables?: string;
  horses?: string;
  direct?: boolean;
  chunk?: string;
  json?: boolean;
  help?: boolean;
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      seed: { type: "string", default: "42" },
      stables: { type: "string" },
      horses: { type: "string" },
      direct: { type: "boolean", default: false },
      chunk: { type: "string" },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  const command = positionals[0];
  if (values.help || command === undefined) {
    process.stdout.write(USAGE);
    return command === undefined && !values.help ? 1 : 0;
  }

  switch (command) {
    case "generate":
      return generate(values);
    case "db:roundtrip":
      return roundtrip(values);
    default:
      process.stderr.write(`Unknown command "${command}"\n\n${USAGE}`);
      return 1;
  }
}

function generate(values: Values): number {
  const seed = values.seed ?? "42";
  const options = {
    ...(values.stables !== undefined ? { stables: parseCount(values.stables, "--stables") } : {}),
    ...(values.horses !== undefined ? { horses: parseCount(values.horses, "--horses") } : {}),
  };

  const t0 = performance.now();
  const world = generateWorld(seed, options);
  const elapsedMs = Math.round(performance.now() - t0);
  const stats = worldStats(world);

  if (values.json) {
    process.stdout.write(`${JSON.stringify({ ...stats, elapsed_ms: elapsedMs }, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatWorldStats(stats, elapsedMs)}\n`);
  }
  return 0;
}

async function roundtrip(values: Values): Promise<number> {
  loadEnv();
  const url = requireEnv(values.direct ? "DIRECT_DATABASE_URL" : "DATABASE_URL");
  const report = await dbRoundtrip({
    seed: values.seed ?? "42",
    url,
    ...(values.chunk !== undefined ? { chunkSize: parseCount(values.chunk, "--chunk") } : {}),
  });
  if (values.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatRoundtrip(report, values.direct ? "direct" : "pooler")}\n`);
  }
  return report.equal && report.rows_left_after_delete === 0 ? 0 : 1;
}

function parseCount(raw: string, flag: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`${flag} must be a positive integer, got "${raw}"`);
  }
  return n;
}

process.exitCode = await main(process.argv.slice(2));
