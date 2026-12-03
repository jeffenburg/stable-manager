import {
  chooseFirstOwner,
  conservationGap,
  createRng,
  dayOne,
  generateWorld,
  isFirstOfMonth,
  isGameOver,
  lastFixtureDate,
  POLICIES,
  type PolicyName,
  registerPlayer,
  rollSeason,
  runPending,
  startingOwners,
  startPlayerStable,
  tickDay,
  type World,
} from "@stable/sim";

/**
 * The economy run (DESIGN.md §17 "Method"): an AI-piloted player on each
 * policy over N seasons, conservation asserted every tick, survival and the
 * median balance by month against the §17 bands.
 */

export interface EconOptions {
  seeds: number;
  seasons: number;
  policies: PolicyName[];
  /** Seeds are `${seedBase}-${i}`. */
  seedBase: string;
}

export interface MonthPoint {
  /** 1 for the first month-end of the career. */
  index: number;
  date: string;
  balance: number;
  alive: boolean;
}

export interface EconRun {
  seed: string;
  policy: PolicyName;
  months: MonthPoint[];
  ticks: number;
  ms: number;
  /** Runs and wins by the player's horses. */
  runs: number;
  wins: number;
}

export interface PolicySummary {
  policy: PolicyName;
  byMonth: Array<{ index: number; survival: number; median_balance: number; n: number }>;
  survival_at_end: number;
}

export interface EconReport {
  options: EconOptions;
  runs: EconRun[];
  summaries: PolicySummary[];
  /** §17: naive 40–60% and informed 85%+ at 18 months; null when the run is shorter. */
  bands: { month: number; naive_ok: boolean | null; sensible_ok: boolean | null } | null;
  total_ms: number;
}

const SILKS = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
} as const;

/** A career the way the app starts one: the first owner, deterministic from the seed. */
export function careerWorld(seed: string, seasons: number): World {
  const base = registerPlayer(startPlayerStable(generateWorld(seed)), {
    name: "Harness Trainer",
    stable_name: "Harness Lodge",
    region: "newmarket",
    silks: SILKS,
  });
  const option = startingOwners(base, createRng(`${seed}/start`).fork("owners"))[0];
  if (!option) throw new Error("no first owner");
  let world = dayOne(chooseFirstOwner(base, option), option.origin);
  for (let s = 1; s < seasons; s++) world = rollSeason(world);
  return world;
}

export function runOne(seed: string, policy: PolicyName, seasons: number): EconRun {
  const t0 = performance.now();
  let world = careerWorld(seed, seasons);
  const end = lastFixtureDate(world);
  const act = POLICIES[policy].act;
  const rng = createRng(`${seed}/policy:${policy}`);
  const months: MonthPoint[] = [];
  let ticks = 0;
  let dead = false;
  while (world.current_date < end) {
    const acted = dead ? world : act(world, rng.fork(world.current_date));
    const tick = tickDay(acted);
    const gap = conservationGap(acted, tick.world, tick.flow);
    if (gap !== 0) {
      throw new Error(`conservation broke on ${tick.date} (${seed}, ${policy}): gap £${gap}`);
    }
    world = dead ? tick.world : runPending(tick.world);
    ticks++;
    if (isFirstOfMonth(world.current_date)) {
      const stable = world.stables.find((s) => s.id === world.player_stable_id);
      if (!dead && isGameOver(world)) dead = true;
      months.push({
        index: months.length + 1,
        date: world.current_date,
        balance: Math.round(stable?.balance ?? 0),
        alive: !dead,
      });
    }
  }
  const mine = world.runs.filter((r) => r.stable_id === world.player_stable_id);
  return {
    seed,
    policy,
    months,
    ticks,
    ms: Math.round(performance.now() - t0),
    runs: mine.length,
    wins: mine.filter((r) => r.position === 1).length,
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return 0;
  return sorted.length % 2 === 1
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export function summarise(runs: EconRun[], policy: PolicyName): PolicySummary {
  const mine = runs.filter((r) => r.policy === policy);
  const length = Math.max(0, ...mine.map((r) => r.months.length));
  const byMonth = Array.from({ length }, (_, i) => {
    const points = mine.flatMap((r) => (r.months[i] ? [r.months[i] as MonthPoint] : []));
    const alive = points.filter((p) => p.alive).length;
    return {
      index: i + 1,
      survival: points.length > 0 ? alive / points.length : 0,
      median_balance: Math.round(median(points.map((p) => p.balance))),
      n: points.length,
    };
  });
  return {
    policy,
    byMonth,
    survival_at_end: byMonth[byMonth.length - 1]?.survival ?? 1,
  };
}

export function runEcon(options: EconOptions, onRun?: (run: EconRun) => void): EconReport {
  const t0 = performance.now();
  const runs: EconRun[] = [];
  for (const policy of options.policies) {
    for (let i = 0; i < options.seeds; i++) {
      const run = runOne(`${options.seedBase}-${i}`, policy, options.seasons);
      runs.push(run);
      onRun?.(run);
    }
  }
  const summaries = options.policies.map((p) => summarise(runs, p));
  const longest = Math.max(0, ...summaries.map((s) => s.byMonth.length));
  const at18 = (p: PolicyName) => summaries.find((s) => s.policy === p)?.byMonth[17]?.survival;
  const bands =
    longest >= 18
      ? {
          month: 18,
          naive_ok: options.policies.includes("naive")
            ? (at18("naive") ?? 0) >= 0.4 && (at18("naive") ?? 0) <= 0.6
            : null,
          sensible_ok: options.policies.includes("sensible")
            ? (at18("sensible") ?? 0) >= 0.85
            : null,
        }
      : null;
  return { options, runs, summaries, bands, total_ms: Math.round(performance.now() - t0) };
}

function pounds(n: number): string {
  const sign = n < 0 ? "-" : "";
  return `${sign}£${Math.abs(n).toLocaleString("en-GB")}`;
}

export function formatEcon(report: EconReport): string {
  const lines: string[] = [];
  const { options } = report;
  lines.push(
    `Economy: ${options.seeds} ${options.seeds === 1 ? "seed" : "seeds"} × ${options.policies.join(", ")} × ${options.seasons} ${options.seasons === 1 ? "season" : "seasons"} in ${(report.total_ms / 1000).toFixed(1)} s`,
  );
  const longest = Math.max(0, ...report.summaries.map((s) => s.byMonth.length));
  const header = [
    "Month",
    ...report.summaries.flatMap((s) => [`${s.policy} alive`, `${s.policy} median`]),
  ];
  const rows: string[][] = [];
  for (let i = 0; i < longest; i++) {
    const row = [String(i + 1)];
    for (const s of report.summaries) {
      const m = s.byMonth[i];
      row.push(m ? `${Math.round(m.survival * 100)}%` : "", m ? pounds(m.median_balance) : "");
    }
    rows.push(row);
  }
  const widths = header.map((h, c) => Math.max(h.length, ...rows.map((r) => (r[c] ?? "").length)));
  const fmt = (r: string[]) => r.map((cell, c) => cell.padStart(widths[c] ?? 0)).join("  ");
  lines.push(fmt(header));
  for (const r of rows) lines.push(fmt(r));
  for (const s of report.summaries) {
    const mine = report.runs.filter((r) => r.policy === s.policy);
    const runs = mine.reduce((n, r) => n + r.runs, 0);
    const wins = mine.reduce((n, r) => n + r.wins, 0);
    lines.push(
      `${s.policy}: ${Math.round(s.survival_at_end * 100)}% alive at the end; ${runs} runs, ${wins} wins across ${mine.length} ${mine.length === 1 ? "career" : "careers"}`,
    );
  }
  if (report.bands) {
    const b = report.bands;
    lines.push(
      `§17 at month ${b.month}: naive 40–60% ${b.naive_ok === null ? "n/a" : b.naive_ok ? "PASS" : "FAIL"}; informed 85%+ ${b.sensible_ok === null ? "n/a" : b.sensible_ok ? "PASS" : "FAIL"}`,
    );
  } else {
    lines.push(
      `§17's survival bands read at month 18; this run covers ${longest} ${longest === 1 ? "month" : "months"}.`,
    );
  }
  lines.push("Conservation held on every tick.");
  return `${lines.join("\n")}\n`;
}
