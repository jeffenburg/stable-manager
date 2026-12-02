import type { Rng } from "../rng";
import type { IsoDate } from "../schema";

export function clamp(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}

/** Round to a fixed number of decimals so generated data stays tidy and diffable. */
export function round(x: number, decimals = 1): number {
  const f = 10 ** decimals;
  const r = Math.round(x * f) / f;
  // Never emit -0: JSON (and so jsonb) turns it into 0, which would break round trips.
  return r === 0 ? 0 : r;
}

/** Normal draw clamped into [min, max] and rounded to one decimal. */
export function normalClamped(
  rng: Rng,
  mean: number,
  sd: number,
  min: number,
  max: number,
): number {
  return round(clamp(rng.normal(mean, sd), min, max));
}

/** Pick by relative weight. Weights need not sum to 1. */
export function weightedPick<T>(rng: Rng, items: ReadonlyArray<readonly [T, number]>): T {
  let total = 0;
  for (const [, w] of items) total += w;
  let r = rng.next() * total;
  for (const [item, w] of items) {
    r -= w;
    if (r < 0) return item;
  }
  // Floating-point tail: return the last item.
  const last = items[items.length - 1];
  if (last === undefined) throw new RangeError("weightedPick called with no items");
  return last[0];
}

export function isoDate(year: number, month: number, day: number): IsoDate {
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/** A date in `year`, within the given month range, with the day capped at 28. */
export function randomDate(rng: Rng, year: number, firstMonth = 1, lastMonth = 12): IsoDate {
  return isoDate(year, rng.int(firstMonth, lastMonth), rng.int(1, 28));
}
