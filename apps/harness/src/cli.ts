import { parseArgs } from "node:util";
import { generateWorld } from "@stable/sim";
import { formatWorldStats } from "./format";
import { worldStats } from "./stats";

/**
 * Tuning harness CLI (DESIGN.md §17). Run from the repo root:
 *
 *   pnpm harness generate --seed 42
 *   pnpm harness generate --seed 42 --json
 *
 * Commands are added as the engine grows (race, stats, seasons).
 */

const USAGE = `Usage: pnpm harness <command> [options]

Commands:
  generate      Generate a world and print summary statistics

Options:
  --seed <s>    World seed (default: 42)
  --stables <n> Number of AI stables (default: 40)
  --horses <n>  Number of horses (default: 1500)
  --json        Print statistics as JSON instead of tables
  -h, --help    Show this help
`;

function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      seed: { type: "string", default: "42" },
      stables: { type: "string" },
      horses: { type: "string" },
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
    default:
      process.stderr.write(`Unknown command "${command}"\n\n${USAGE}`);
      return 1;
  }
}

function generate(values: {
  seed?: string;
  stables?: string;
  horses?: string;
  json?: boolean;
}): number {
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

function parseCount(raw: string, flag: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`${flag} must be a positive integer, got "${raw}"`);
  }
  return n;
}

process.exitCode = main(process.argv.slice(2));
