import {
  flatMark,
  generateWorld,
  lastFixtureDate,
  overallAbility,
  ratingFromAbility,
  rollSeason,
  tickDay,
  type World,
} from "@stable/sim";

/**
 * The handicapper check (DESIGN.md §7, §17; 4 Dec 2026): tick a world through N seasons and
 * report, every eight weeks, how far the official ratings sit from true ability on the same
 * scale. The marks must track ability with a sensible lag and not inflate: at the end the mean
 * gap must be within 2 lb either way, the best no higher than 135 and the correlation at least
 * 0.75 (exit 2 otherwise); it dips each winter, when horses develop unraced, and recovers.
 */
export interface HandicapPoint {
  date: string;
  rated: number;
  median: number;
  p99: number;
  max: number;
  meanGap: number;
  meanAbsGap: number;
  r: number;
}

export function handicapPoint(w: World): HandicapPoint {
  const rated = w.horses.filter((h) => h.status === "in_training" && flatMark(h) !== null);
  const marks = rated.map((h) => flatMark(h) as number);
  const truth = rated.map((h) => ratingFromAbility(overallAbility(h.true_attributes)));
  const n = rated.length;
  const sorted = [...marks].sort((a, b) => a - b);
  const mm = marks.reduce((a, b) => a + b, 0) / n;
  const mt = truth.reduce((a, b) => a + b, 0) / n;
  let cov = 0;
  let vm = 0;
  let vt = 0;
  let gap = 0;
  let absGap = 0;
  for (let i = 0; i < n; i++) {
    const m = marks[i] as number;
    const t = truth[i] as number;
    cov += (m - mm) * (t - mt);
    vm += (m - mm) ** 2;
    vt += (t - mt) ** 2;
    gap += m - t;
    absGap += Math.abs(m - t);
  }
  return {
    date: w.current_date,
    rated: n,
    median: sorted[Math.floor(n / 2)] ?? 0,
    p99: sorted[Math.floor(0.99 * n)] ?? 0,
    max: sorted[n - 1] ?? 0,
    meanGap: gap / n,
    meanAbsGap: absGap / n,
    r: cov / Math.sqrt(vm * vt),
  };
}

export function runHandicap(
  seed: string,
  seasons: number,
  onPoint?: (p: HandicapPoint) => void,
): HandicapPoint[] {
  const g = generateWorld(seed);
  let w: World = { ...g, player_stable_id: g.stables[0]?.id ?? null };
  for (let s = 1; s < seasons; s++) w = rollSeason(w);
  const end = lastFixtureDate(w);
  const points = [handicapPoint(w)];
  onPoint?.(points[0] as HandicapPoint);
  let day = 0;
  while (w.current_date < end) {
    w = tickDay(w).world;
    day++;
    if (day % 56 === 0) {
      const p = handicapPoint(w);
      points.push(p);
      onPoint?.(p);
    }
  }
  const last = handicapPoint(w);
  points.push(last);
  onPoint?.(last);
  return points;
}
