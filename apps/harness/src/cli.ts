import { parseArgs } from "node:util";
import {
  activeEntries,
  createRng,
  type DayEvent,
  generateWorld,
  setupFromEntries,
  simulateRace,
  syntheticField,
  tickDay,
  type World,
} from "@stable/sim";
import { formatAgeing, runAgeing } from "./ageing";
import { formatAssistant, runAssistant } from "./assistant";
import { dbRoundtrip } from "./db-roundtrip";
import { formatEcon, runEcon } from "./econ";
import { loadEnv, requireEnv } from "./env";
import { formatRoundtrip, formatStats, formatWorldStats, table } from "./format";
import { runHandicap } from "./handicap";
import { formatJockeys, runJockeys } from "./jockeys";
import { formatQuirks, runQuirks } from "./quirks";
import { formatRaceCard, formatResult, formatRunningOrder } from "./race-print";
import { runStats } from "./race-stats";
import { formatReads, runReads } from "./reads";
import { worldStats } from "./stats";

/**
 * Tuning harness CLI (DESIGN.md §17). Run from the repo root:
 *
 *   pnpm harness generate --seed 42
 *   pnpm harness race --seed 42 --race race_00001
 *   pnpm harness stats --races 10000
 *   pnpm harness speed
 *   pnpm harness econ --seasons 3 --seeds 4
 *   pnpm harness tick --days 7
 *   pnpm harness db:roundtrip --seed 42
 */

const USAGE = `Usage: pnpm harness <command> [options]

Commands:
  generate        Generate a world and print summary statistics
  race            Run one race: card, per-furlong running order, result and phrases
  stats           Run many races and report against the DESIGN.md §17 bands
  speed           The speed gate: 1,000 16-runner races, must average under 5 ms each (exit 2 if not)
  econ            AI-piloted player on the naive and sensible policies: survival and median balance by month
  tick            Run the day tick for N days: entries close, fields form, runners declared, races run
  handicap        Tick a world through N seasons: do official ratings track true ability without inflating? (exit 2 if not)
  jockeys         The ride's worth by tier: lb against a journeyman, errors per ride, the elite rider's win share (--races fields, default 2000; exit 2 outside the brief's table)
  assistant       One career with an assistant of 30, 50 and 80: winners, injuries, the yard's error, fitness (--days, default 150)
  quirks          Each quirk under the right orders and the wrong (--races fields, default 600; exit 2 if a right order is worth under 1 lb)
  reads           The yard's reads against the truth by age through a season (--days, default 220; exit 2 if over 10% of two-year-old readings sit outside ±2 sd)
  ageing          Development alone over N years (--seasons, default 6): ability and soundness by age, the 1 January step, each curve's peak
  db:roundtrip    Write a world to Postgres, read it back, compare, delete

Options:
  --seed <s>      World seed (default: 42)
  --stables <n>   Number of AI stables (default: 64)         [generate]
  --horses <n>    Number of horses (default: 3000)           [generate]
  --race <id>     Race id, e.g. race_00007 (default: first 7f race)  [race]
  --runners <n>   Field size (default: 12)                   [race]
  --going <1-7>   Going index (default: track typical)       [race]
  --race-seed <s> Seed for the race itself (default: the world seed) [race]
  --races <n>     Races to run (default: 10000)              [stats]
  --days <n>      Days to advance (default: 7)               [tick]
  --seasons <n>   Seasons to run (default: 3; handicap 2)     [econ, handicap]
  --seeds <n>     Careers per policy (default: 4)             [econ]
  --policy <p>    naive | sensible | both (default: both)     [econ]
  --race <id>     Declared race whose card to print (default: the first) [tick]
  --direct        Use DIRECT_DATABASE_URL instead of the pooler [db:roundtrip]
  --chunk <n>     Rows per INSERT (default: 500)             [db:roundtrip]
  --json          Print results as JSON instead of tables
  -h, --help      Show this help
`;

interface Values {
  seed?: string;
  stables?: string;
  horses?: string;
  race?: string;
  runners?: string;
  going?: string;
  "race-seed"?: string;
  races?: string;
  days?: string;
  seasons?: string;
  seeds?: string;
  policy?: string;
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
      race: { type: "string" },
      runners: { type: "string" },
      going: { type: "string" },
      "race-seed": { type: "string" },
      races: { type: "string" },
      days: { type: "string" },
      seasons: { type: "string" },
      seeds: { type: "string" },
      policy: { type: "string" },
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
    case "race":
      return race(values);
    case "stats":
      return stats(values);
    case "speed":
      return speed(values);
    case "econ":
      return econ(values);
    case "tick":
      return tick(values);
    case "handicap":
      return handicap(values);
    case "ageing":
      return ageing(values);
    case "reads":
      return reads(values);
    case "jockeys":
      return jockeys(values);
    case "quirks":
      return quirks(values);
    case "assistant":
      return assistant(values);
    case "db:roundtrip":
      return roundtrip(values);
    default:
      process.stderr.write(`Unknown command "${command}"\n\n${USAGE}`);
      return 1;
  }
}

/** The ride's worth by tier (DESIGN.md §8 "How the ride matters"): exits 2 outside the brief's table. */
function jockeys(values: Values): number {
  const seed = values.seed ?? "42";
  const fields = values.races !== undefined ? parseCount(values.races, "--races") : 2000;
  process.stdout.write(`jockeys: seed "${seed}", ${fields} fields, one runner's rider through the tiers
`);
  const report = runJockeys(seed, fields);
  process.stdout.write(formatJockeys(report));
  return report.ok ? 0 : 2;
}

/** Quirks against orders (DESIGN.md §7 "More instructions"): exits 2 when a right order is worth under a pound. */
function quirks(values: Values): number {
  const seed = values.seed ?? "42";
  const fields = values.races !== undefined ? parseCount(values.races, "--races") : 600;
  process.stdout.write(`quirks: seed "${seed}", ${fields} fields, the right orders against the wrong
`);
  const report = runQuirks(seed, fields);
  process.stdout.write(formatQuirks(report, fields));
  return report.ok ? 0 : 2;
}

/** The assistant's worth (DESIGN.md §9 "The assistant trainer"): one career, assistants of 30, 50 and 80. */
function assistant(values: Values): number {
  const seed = values.seed ?? "42";
  const days = values.days !== undefined ? parseCount(values.days, "--days") : 150;
  process.stdout.write(`assistant: seed "${seed}", ${days} days
`);
  process.stdout.write(formatAssistant(runAssistant(seed, days), days));
  return 0;
}

/** The reads check (DESIGN.md §8): does the yard's read keep up with a growing horse? */
function reads(values: Values): number {
  const seed = values.seed ?? "42";
  const days = values.days !== undefined ? parseCount(values.days, "--days") : 220;
  const t0 = performance.now();
  process.stdout.write(`reads: seed "${seed}", ${days} days
`);
  const report = runReads(seed, days);
  process.stdout.write(formatReads(report));
  process.stdout.write(`(${((performance.now() - t0) / 1000).toFixed(1)} s)
`);
  return report.ok ? 0 : 2;
}

/** The ageing check (DESIGN.md §5 "Ageing"): development alone over N years, one population ageing. */
function ageing(values: Values): number {
  const years = values.seasons !== undefined ? parseCount(values.seasons, "--seasons") : 6;
  const seed = values.seed ?? "42";
  const t0 = performance.now();
  process.stdout.write(`ageing: seed "${seed}", ${years} year(s), development only
`);
  process.stdout.write(formatAgeing(runAgeing(seed, years)));
  process.stdout.write(`(${((performance.now() - t0) / 1000).toFixed(1)} s)
`);
  return 0;
}

/** The handicapper check (DESIGN.md §7, §17): the gap between ratings and true ability by season. */
function handicap(values: Values): number {
  const seasons = values.seasons !== undefined ? parseCount(values.seasons, "--seasons") : 2;
  const seed = values.seed ?? "42";
  const t0 = performance.now();
  process.stdout.write(`handicap: seed "${seed}", ${seasons} season(s)
`);
  const points = runHandicap(seed, seasons, (p) =>
    process.stdout.write(
      `  ${p.date}  rated ${p.rated}  median ${p.median}  p99 ${p.p99}  max ${p.max}  mark−true ${p.meanGap >= 0 ? "+" : ""}${p.meanGap.toFixed(2)} lb  |gap| ${p.meanAbsGap.toFixed(2)} lb  r ${p.r.toFixed(3)}
`,
    ),
  );
  const last = points[points.length - 1];
  // No inflation either way, no runaway at the top, and ratings still read the horses (the
  // correlation dips each winter, when horses develop unraced, and recovers as they run).
  const ok = !!last && Math.abs(last.meanGap) <= 2 && last.max <= 135 && last.r >= 0.75;
  process.stdout.write(
    `${ok ? "PASS" : "FAIL"}: mean gap within ±2 lb, max ≤ 135 and r ≥ 0.75 at the end (${((performance.now() - t0) / 1000).toFixed(1)} s)
`,
  );
  return ok ? 0 : 2;
}

/** The economy run: survival and median balance by month, conservation on every tick. */
function econ(values: Values): number {
  const seasons = values.seasons !== undefined ? parseCount(values.seasons, "--seasons") : 3;
  const seeds = values.seeds !== undefined ? parseCount(values.seeds, "--seeds") : 4;
  const which = values.policy ?? "both";
  const policies =
    which === "naive"
      ? ["naive" as const]
      : which === "sensible"
        ? ["sensible" as const]
        : ["naive" as const, "sensible" as const];
  const report = runEcon({ seeds, seasons, policies, seedBase: values.seed ?? "42" }, (run) => {
    if (!values.json) {
      process.stderr.write(
        `  ${run.policy.padEnd(8)} ${run.seed}: ${run.months.length} months, ${run.runs} runs, ${run.wins} wins, ${(run.ms / 1000).toFixed(1)} s${run.months.some((m) => !m.alive) ? "  (bank called it)" : ""}\n`,
      );
    }
  });
  if (values.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatEcon(report));
  }
  const failed = report.bands
    ? report.bands.naive_ok === false || report.bands.sensible_ok === false
    : false;
  return failed ? 2 : 0;
}

/** Milliseconds per 16-runner race the engine must stay under (DESIGN.md §18 Phase 1 gate). */
const SPEED_GATE_MS = 5;

/**
 * The speed gate on its own: a 7f 16-runner field from the seed, 50 races to
 * warm the JIT, then 1,000 timed. Vitest only checks the engine is not an
 * order of magnitude off (25 ms); this is the number that matters.
 */
function speed(values: Values): number {
  const seed = values.seed ?? "42";
  const world = generateWorld(seed);
  const race = world.races.find((r) => r.distance_f === 7 && r.race_type !== "handicap");
  if (!race) throw new Error("no 7f race in the world");
  const field = syntheticField(world, race, createRng(`${seed}/speed`), {
    size: 16,
    going: 4,
    tripWindow: 6,
  });
  if (!field) throw new Error("no field");
  for (let i = 0; i < 50; i++) simulateRace(field, `warm-${i}`);
  const runs = 1000;
  const t0 = performance.now();
  for (let i = 0; i < runs; i++) simulateRace(field, `speed-${i}`);
  const perRace = (performance.now() - t0) / runs;
  const ok = perRace < SPEED_GATE_MS;
  process.stdout.write(
    `Speed gate: ${perRace.toFixed(2)} ms per 16-runner race over ${runs} (limit ${SPEED_GATE_MS} ms) — ${ok ? "PASS" : "FAIL"}\n`,
  );
  return ok ? 0 : 2;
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

function race(values: Values): number {
  const seed = values.seed ?? "42";
  const world = generateWorld(seed);
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const raceRow = values.race
    ? world.races.find((r) => r.id === values.race)
    : [...world.races]
        .filter((r) => r.distance_f === 7)
        .sort((a, b) =>
          (fixtures.get(a.fixture_id) ?? "").localeCompare(fixtures.get(b.fixture_id) ?? ""),
        )[0];
  if (!raceRow) {
    process.stderr.write(`No race ${values.race ?? "(7f)"} in world ${seed}\n`);
    return 1;
  }
  const setup = syntheticField(world, raceRow, createRng(`${seed}/field:${raceRow.id}`), {
    size: values.runners !== undefined ? parseCount(values.runners, "--runners") : 12,
    ...(values.going !== undefined ? { going: parseCount(values.going, "--going") } : {}),
  });
  if (!setup) {
    process.stderr.write(`Could not build a field for ${raceRow.id}\n`);
    return 1;
  }
  const log = simulateRace(setup, values["race-seed"] ?? seed);
  if (values.json) {
    process.stdout.write(`${JSON.stringify({ setup, log }, null, 2)}\n`);
    return 0;
  }
  process.stdout.write(
    `${[formatRaceCard(world, setup), "", formatRunningOrder(world, log), "", formatResult(world, setup, log)].join("\n")}\n`,
  );
  return 0;
}

function stats(values: Values): number {
  const seed = values.seed ?? "42";
  const races = values.races !== undefined ? parseCount(values.races, "--races") : 10_000;
  const world = generateWorld(seed);
  const report = runStats(world, {
    races,
    seed,
    onProgress: values.json ? undefined : (done) => process.stderr.write(`  ${done} races…\n`),
  });
  if (values.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatStats(report)}\n`);
  }
  return report.gate_total_ok && report.gate_per_race_ok ? 0 : 2;
}

function tick(values: Values): number {
  const seed = values.seed ?? "42";
  const days = values.days !== undefined ? parseCount(values.days, "--days") : 7;
  let world: World = generateWorld(seed);
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const t0 = performance.now();
  const dayLines: string[] = [];
  const allEvents: DayEvent[] = [];
  for (let i = 0; i < days; i++) {
    const t = tickDay(world);
    world = t.world;
    allEvents.push(...t.events);
    const closed = t.events.filter((e) => e.type === "entries_closed");
    const declared = t.events.filter((e) => e.type === "declared");
    const run = t.events.filter((e) => e.type === "race_run");
    const pending = t.events.filter((e) => e.type === "race_pending");
    const entries = closed.reduce((n, e) => n + (e.type === "entries_closed" ? e.entries : 0), 0);
    const balloted = closed.reduce(
      (n, e) => n + (e.type === "entries_closed" ? e.balloted_out : 0),
      0,
    );
    dayLines.push(
      `${t.date}  ${String(closed.length).padStart(3)} closed (${entries} entries, ${balloted} balloted out)  ${String(declared.length).padStart(3)} declared  ${String(run.length).padStart(3)} run${pending.length > 0 ? `  (${pending.length} waiting for the player)` : ""}`,
    );
  }
  const elapsed = Math.round(performance.now() - t0);

  const declaredRaces = world.races.filter((r) => r.status === "declared" || r.status === "run");
  if (values.json) {
    const declared = declaredRaces.map((r) => ({
      id: r.id,
      runners: activeEntries(world, r.id).length,
    }));
    const report = { days, elapsed_ms: elapsed, events: allEvents, declared };
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return 0;
  }

  const byType = new Map<string, { races: number; runners: number }>();
  const rows = declaredRaces.map((r) => {
    const n = activeEntries(world, r.id).length;
    const acc = byType.get(r.race_type) ?? { races: 0, runners: 0 };
    byType.set(r.race_type, { races: acc.races + 1, runners: acc.runners + n });
    const balloted = world.entries.filter(
      (e) => e.race_id === r.id && e.withdrawn_reason === "balloted out",
    ).length;
    return [
      fixtures.get(r.fixture_id) ?? "?",
      r.id,
      r.race_type,
      r.class,
      r.distance_f,
      n,
      balloted,
      r.status,
    ];
  });
  const typeRows = [...byType.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([type, acc]) => [type, acc.races, (acc.runners / acc.races).toFixed(1)]);

  const out = [
    `Day tick × ${days} from ${seed} in ${elapsed} ms`,
    ...dayLines,
    "",
    table(["Date", "Race", "Type", "Cl", "Dist", "Runners", "Balloted", "Status"], rows),
    "",
    table(["Type", "Declared races", "Mean field"], typeRows),
  ];

  const pick = values.race
    ? declaredRaces.find((r) => r.id === values.race)
    : (declaredRaces.find((r) => r.status === "run" && activeEntries(world, r.id).length >= 8) ??
      declaredRaces.find((r) => activeEntries(world, r.id).length >= 8));
  if (pick) {
    const setup = setupFromEntries(world, pick);
    if (setup) {
      out.push("", formatRaceCard(world, setup));
      const log = world.race_logs.find((l) => l.id === pick.id)?.log;
      if (log) out.push("", formatRunningOrder(world, log), "", formatResult(world, setup, log));
    }
  }
  process.stdout.write(`${out.join("\n")}\n`);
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
