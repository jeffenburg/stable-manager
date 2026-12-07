import { generateWorld, isFirstOfMonth, startPlayerStable, tickDay, type World } from "@stable/sim";
import { table } from "./format";

/**
 * Do the yard's reads keep up with the truth? (DESIGN.md §8 "What the yard learns"; 7 Dec 2026.)
 * Ticks a world through a season and, at each month's start, compares every raced horse's
 * perceived speed, acceleration, cruising and stamina with the true values, by age: the mean
 * gap (true minus read), the band's width, and how often the truth lies outside one band
 * (what the horse page shows) and outside two. A two-year-old's read used to stick while the
 * horse kept growing; the gate is the two-year-olds outside two bands at the end.
 */

export const READS_GATE = {
  /** Two-year-olds with this many runs or more are counted. */
  minRuns: 3,
  /** At the last checkpoint, at most this share of two-year-old readings outside ±2 sd. */
  maxOutside2: 0.1,
} as const;

const KEYS = ["speed", "acceleration", "cruising", "stamina"] as const;

export interface ReadsRow {
  date: string;
  age: "2yo" | "3yo" | "4yo+";
  horses: number;
  gap: number;
  sd: number;
  outside1: number;
  outside2: number;
}

export interface ReadsReport {
  rows: ReadsRow[];
  ok: boolean;
  /** The last checkpoint's two-year-olds outside ±2 sd. */
  last2yoOutside2: number | null;
}

function ageGroup(world: World, dob: string): ReadsRow["age"] {
  const age = Number(world.current_date.slice(0, 4)) - Number(dob.slice(0, 4));
  return age <= 2 ? "2yo" : age === 3 ? "3yo" : "4yo+";
}

export function readsAt(world: World): ReadsRow[] {
  const runs = new Map<string, number>();
  for (const r of world.runs) runs.set(r.horse_id, (runs.get(r.horse_id) ?? 0) + 1);
  const groups = new Map<
    ReadsRow["age"],
    { n: number; gap: number[]; sd: number[]; o1: number; o2: number }
  >();
  for (const h of world.horses) {
    if (h.status === "retired" || (runs.get(h.id) ?? 0) < READS_GATE.minRuns) continue;
    const g = groups.get(ageGroup(world, h.dob)) ?? { n: 0, gap: [], sd: [], o1: 0, o2: 0 };
    g.n++;
    for (const k of KEYS) {
      const e = h.perceived_attributes[k];
      const gap = h.true_attributes[k] - e.mean;
      g.gap.push(gap);
      g.sd.push(e.sd);
      if (Math.abs(gap) > e.sd) g.o1++;
      if (Math.abs(gap) > 2 * e.sd) g.o2++;
    }
    groups.set(ageGroup(world, h.dob), g);
  }
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  return (["2yo", "3yo", "4yo+"] as const).flatMap((age) => {
    const g = groups.get(age);
    if (!g) return [];
    const readings = g.gap.length;
    return [
      {
        date: world.current_date,
        age,
        horses: g.n,
        gap: mean(g.gap),
        sd: mean(g.sd),
        outside1: g.o1 / readings,
        outside2: g.o2 / readings,
      },
    ];
  });
}

export function runReads(seed: string, days: number): ReadsReport {
  let world = startPlayerStable(generateWorld(seed));
  const rows: ReadsRow[] = [];
  for (let d = 0; d < days; d++) {
    world = tickDay(world).world;
    if (isFirstOfMonth(world.current_date)) rows.push(...readsAt(world));
  }
  const end = readsAt(world);
  if (rows.at(-1)?.date !== world.current_date) rows.push(...end);
  const last = end.find((r) => r.age === "2yo");
  return {
    rows,
    last2yoOutside2: last ? last.outside2 : null,
    ok: last === undefined || last.outside2 <= READS_GATE.maxOutside2,
  };
}

export function formatReads(report: ReadsReport): string {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const lines = [
    table(
      ["date", "age", "horses", "true−read", "band sd", "outside ±1 sd", "outside ±2 sd"],
      report.rows.map((r) => [
        r.date,
        r.age,
        String(r.horses),
        r.gap.toFixed(1),
        r.sd.toFixed(1),
        pct(r.outside1),
        pct(r.outside2),
      ]),
    ),
    "",
    report.last2yoOutside2 === null
      ? "No two-year-olds with enough runs to judge."
      : `Two-year-olds outside ±2 sd at the end: ${pct(report.last2yoOutside2)} (gate ${pct(READS_GATE.maxOutside2)}): ${report.ok ? "ok" : "FAIL"}`,
    "",
  ];
  return lines.join("\n");
}
