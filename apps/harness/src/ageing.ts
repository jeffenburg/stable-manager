import {
  addDays,
  createRng,
  developWorld,
  generateWorld,
  isoWeekday,
  newYearAgeing,
  overallAbility,
  type Regime,
  racingAge,
  type World,
} from "@stable/sim";

/**
 * The ageing check (DESIGN.md §5 "Ageing", brief 6.4 §1; 4 Dec 2026): development alone, every
 * Monday for N years on routine canters, no racing and no new crop, so one population is
 * followed as it ages. Reports, each 1 January, mean ability and soundness by racing age; the
 * mean weekly ability change in the weeks either side of each 1 January (a step there means
 * the curve reads the integer age); and, for the horses that were two at the start, mean
 * ability by year per development curve, so the peak year and the decline after can be read.
 */
export interface AgeingReport {
  years: {
    date: string;
    byAge: { age: number; n: number; ability: number; soundness: number }[];
  }[];
  /** Mean weekly ability change in the last week of December and the first of January. */
  steps: { year: number; before: number; across: number; after: number }[];
  /** The two-year-olds' cohort: mean ability at each 1 January, by curve. */
  cohort: Record<string, number[]>;
  /**
   * Two to three: the cohort ranked on 1 November of its two-year-old year against 1 September
   * of its three-year-old year ("top" is the best tenth of the cohort).
   */
  reshuffle: {
    n: number;
    rankCorrelation: number;
    topStayTop: number;
    bottomHalfToTop: number;
    middleToTop: number;
    topToBottomHalf: number;
    /** The best 2% at two still in the best tenth at three; the best two-year-old still the best. */
    starsStayTop: number;
    bestAtThree: number;
    /** The cohort's ability, mean and spread, at two and at three: the reshuffle must not widen it. */
    two: { mean: number; sd: number; potentialMean: number };
    three: { mean: number; sd: number; best: number };
  } | null;
}

const ROUTINE: Regime = { kind: "routine", gallop: null };

function mean(xs: number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function runAgeing(seed: string, years: number): AgeingReport {
  let w: World = generateWorld(seed);
  const start = w.current_date;
  const cohortIds = new Set(w.horses.filter((h) => racingAge(h.dob, start) === 2).map((h) => h.id));
  const curveOf = new Map(w.horses.map((h) => [h.id, h.true_attributes.development_curve]));
  const cohort: Record<string, number[]> = { early: [], normal: [], late: [] };
  const report: AgeingReport = { years: [], steps: [], cohort, reshuffle: null };
  let atTwo: Map<string, number> | null = null;
  let potentialAtTwo = 0;
  const cohortAbility = () =>
    new Map(
      w.horses
        .filter((h) => cohortIds.has(h.id))
        .map((h) => [h.id, overallAbility(h.true_attributes)] as const),
    );
  const rng = createRng(`${seed}/ageing`);

  const snapshot = (date: string) => {
    const byAge = new Map<number, { a: number[]; s: number[] }>();
    for (const h of w.horses) {
      if (h.status === "retired") continue;
      const age = racingAge(h.dob, date);
      const row = byAge.get(age) ?? { a: [], s: [] };
      row.a.push(overallAbility(h.true_attributes));
      row.s.push(h.true_attributes.soundness);
      byAge.set(age, row);
    }
    report.years.push({
      date,
      byAge: [...byAge.entries()]
        .sort((x, y) => x[0] - y[0])
        .map(([age, r]) => ({ age, n: r.a.length, ability: mean(r.a), soundness: mean(r.s) })),
    });
    for (const curve of Object.keys(cohort)) {
      const abilities = w.horses
        .filter((h) => cohortIds.has(h.id) && curveOf.get(h.id) === curve)
        .map((h) => overallAbility(h.true_attributes));
      cohort[curve]?.push(mean(abilities));
    }
  };

  const end = addDays(start, Math.round(years * 365.25));
  let date = start;
  let prevMean = mean(w.horses.map((h) => overallAbility(h.true_attributes)));
  const weekly: { date: string; change: number }[] = [];
  while (date < end) {
    date = addDays(date, 1);
    if (date.endsWith("-01-01")) {
      w = newYearAgeing(w, date);
      snapshot(date);
    }
    if (date === `${start.slice(0, 4)}-11-01`) {
      atTwo = cohortAbility();
      potentialAtTwo = mean(
        w.horses.filter((h) => cohortIds.has(h.id)).map((h) => h.true_attributes.potential),
      );
    }
    if (atTwo && date === `${Number(start.slice(0, 4)) + 1}-09-01`) {
      report.reshuffle = reshuffle(atTwo, cohortAbility(), potentialAtTwo);
    }
    if (isoWeekday(date) !== 1) continue;
    w = developWorld(w, date, rng.fork(date), () => ROUTINE).world;
    const m = mean(w.horses.map((h) => overallAbility(h.true_attributes)));
    weekly.push({ date, change: m - prevMean });
    prevMean = m;
  }
  // The weeks around each 1 January: the one before, the one that crosses it, the one after.
  for (let i = 1; i < weekly.length - 1; i++) {
    const cur = weekly[i];
    const prev = weekly[i - 1];
    const next = weekly[i + 1];
    if (!cur || !prev || !next) continue;
    if (cur.date.slice(0, 4) !== prev.date.slice(0, 4)) {
      report.steps.push({
        year: Number(cur.date.slice(0, 4)),
        before: prev.change,
        across: cur.change,
        after: next.change,
      });
    }
  }
  return report;
}

function ranks(m: Map<string, number>): Map<string, number> {
  const sorted = [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return new Map(sorted.map(([id], i) => [id, i / Math.max(1, sorted.length - 1)]));
}

function stats(xs: number[]) {
  const m = mean(xs);
  return { mean: m, sd: Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) };
}

function reshuffle(two: Map<string, number>, three: Map<string, number>, potentialMean: number) {
  const r2 = ranks(two);
  const r3 = ranks(three);
  const ids = [...two.keys()].filter((id) => three.has(id));
  const n = ids.length;
  let d2 = 0;
  for (const id of ids) d2 += ((r2.get(id) ?? 0) - (r3.get(id) ?? 0)) ** 2 * (n - 1) ** 2;
  const rho = 1 - (6 * d2) / (n * (n * n - 1));
  const top = (r: Map<string, number>, id: string) => (r.get(id) ?? 1) < 0.1;
  const bottomHalf = (r: Map<string, number>, id: string) => (r.get(id) ?? 0) >= 0.5;
  const middle = (r: Map<string, number>, id: string) => {
    const x = r.get(id) ?? 0;
    return x >= 0.25 && x < 0.75;
  };
  const share = (from: (id: string) => boolean, to: (id: string) => boolean) => {
    const pool = ids.filter(from);
    return pool.length === 0 ? 0 : pool.filter(to).length / pool.length;
  };
  return {
    n,
    rankCorrelation: rho,
    topStayTop: share(
      (id) => top(r2, id),
      (id) => top(r3, id),
    ),
    bottomHalfToTop: share(
      (id) => bottomHalf(r2, id),
      (id) => top(r3, id),
    ),
    middleToTop: share(
      (id) => middle(r2, id),
      (id) => top(r3, id),
    ),
    topToBottomHalf: share(
      (id) => top(r2, id),
      (id) => bottomHalf(r3, id),
    ),
    starsStayTop: share(
      (id) => (r2.get(id) ?? 1) < 0.02,
      (id) => top(r3, id),
    ),
    bestAtThree: Math.round((r3.get(ids.find((id) => r2.get(id) === 0) ?? "") ?? 1) * (n - 1)) + 1,
    two: { ...stats([...two.values()]), potentialMean },
    three: { ...stats([...three.values()]), best: Math.max(...three.values()) },
  };
}

function reshuffleLines(r: AgeingReport): string[] {
  const x = r.reshuffle;
  if (!x) return [];
  const pc = (v: number) => `${(v * 100).toFixed(1)}%`;
  return [
    `  two to three (${x.n} horses, 1 Nov at two against 1 Sep at three): rank r ${x.rankCorrelation.toFixed(2)}; a top-tenth 2yo still top ${pc(x.topStayTop)}, in the bottom half ${pc(x.topToBottomHalf)}; a middle 2yo top at three ${pc(x.middleToTop)}; a bottom-half 2yo top at three ${pc(x.bottomHalfToTop)}; the best 2% at two in the best tenth at three ${pc(x.starsStayTop)}; the best two-year-old is number ${x.bestAtThree} at three`,
    `    ability at two ${x.two.mean.toFixed(1)} ± ${x.two.sd.toFixed(1)} (potential ${x.two.potentialMean.toFixed(1)}), at three ${x.three.mean.toFixed(1)} ± ${x.three.sd.toFixed(1)}, best ${x.three.best.toFixed(1)}`,
  ];
}

export function formatAgeing(r: AgeingReport): string {
  const out: string[] = [];
  for (const y of r.years) {
    out.push(`  ${y.date}`);
    for (const a of y.byAge) {
      out.push(
        `    ${String(a.age).padStart(2)}yo  n ${String(a.n).padStart(5)}  ability ${a.ability.toFixed(1).padStart(5)}  soundness ${a.soundness.toFixed(1).padStart(5)}`,
      );
    }
  }
  out.push("  weekly mean ability change around 1 January (before · across · after):");
  for (const s of r.steps) {
    out.push(
      `    ${s.year}  ${s.before.toFixed(3)} · ${s.across.toFixed(3)} · ${s.after.toFixed(3)}`,
    );
  }
  out.push("  the two-year-olds' cohort, mean ability at each 1 January by curve:");
  for (const [curve, xs] of Object.entries(r.cohort)) {
    const peak = xs.indexOf(Math.max(...xs));
    out.push(
      `    ${curve.padEnd(6)} ${xs.map((x) => x.toFixed(1)).join("  ")}   (highest at ${peak + 3}yo)`,
    );
  }
  out.push(...reshuffleLines(r));
  return `${out.join("\n")}\n`;
}
