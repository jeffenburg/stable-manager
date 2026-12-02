import { LATERAL_SLOTS, LENGTH_F, logCell, type RaceLog } from "@stable/sim";

/**
 * The replay model behind the race view (DESIGN.md §8 "Presentation"). The
 * log samples every runner at the moments the leader passes each segment
 * boundary; this turns those samples into continuous position and lateral
 * curves of race time, plus the camera that follows the field. Pure, and the
 * sampling functions are worklets so the UI thread can call them every frame.
 */

export const VIEW = {
  /** Pixels per length at the reference width; a head is about 3 px, a length 12. */
  pxPerLength: 12,
  /** Where the leader sits across the width, so the field fills the right two-thirds. */
  anchor: 0.88,
  /** Marker sizes. */
  disc: 22,
  ourDisc: 28,
  /** Hold on the frozen finish before the result: tight finish, and ordinary. */
  holdTightMs: 1500,
  holdMs: 600,
  /** Two runners within this many lengths at the line is a tight finish. */
  tightLengths: 0.3,
} as const;

/** Pixels per furlong at the view's scale. */
export const PX_PER_FURLONG = VIEW.pxPerLength / LENGTH_F;

export interface ReplayModel {
  distance_f: number;
  /** Race time at each sample, starting at 0 for the gate; one more than the segments. */
  times: number[];
  /** Per runner, furlongs covered at each sample time. */
  pos: number[][];
  /** Per runner, lateral slot at each sample time (0 = stands' side). */
  slot: number[][];
  /** Winner's time: the leader reaches the line at the last sample. */
  total: number;
}

export function replayModel(log: RaceLog): ReplayModel {
  const S = log.segments.length;
  const times = [0];
  for (const s of log.result.sectionals_s) times.push((times[times.length - 1] ?? 0) + s);
  const pos = log.runners.map((_, i) => [
    0,
    ...Array.from({ length: S }, (_, k) => logCell(log, "position", i, k)),
  ]);
  const slot = log.runners.map((_, i) => {
    const first = logCell(log, "slot", i, 0);
    return [first, ...Array.from({ length: S }, (_, k) => logCell(log, "slot", i, k))];
  });
  return { distance_f: log.distance_f, times, pos, slot, total: times[S] ?? 0 };
}

/** Linear (or eased) interpolation of a sampled curve at time t; clamped at both ends. */
export function sampleAt(
  samples: readonly number[],
  times: readonly number[],
  t: number,
  eased: boolean,
): number {
  "worklet";
  const n = times.length;
  if (n === 0) return 0;
  if (t <= (times[0] ?? 0)) return samples[0] ?? 0;
  if (t >= (times[n - 1] ?? 0)) return samples[n - 1] ?? 0;
  let k = 1;
  while (k < n - 1 && (times[k] ?? 0) < t) k++;
  const t0 = times[k - 1] ?? 0;
  const t1 = times[k] ?? t0;
  const a = samples[k - 1] ?? 0;
  const b = samples[k] ?? a;
  const span = t1 - t0;
  let u = span > 0 ? (t - t0) / span : 1;
  if (eased) u = u * u * (3 - 2 * u);
  return a + (b - a) * u;
}

/** The leader's position at time t. */
export function leaderAt(
  pos: readonly (readonly number[])[],
  times: readonly number[],
  t: number,
): number {
  "worklet";
  let best = 0;
  for (let i = 0; i < pos.length; i++) {
    const p = sampleAt(pos[i] ?? [], times, t, false);
    if (p > best) best = p;
  }
  return best;
}

/**
 * The left edge of the camera window in furlongs: the leader at the anchor
 * fraction of the width, never scrolling past the point where the line sits
 * at the anchor.
 */
export function cameraLeft(leaderPos: number, widthPx: number, distance_f: number): number {
  "worklet";
  const windowF = widthPx / PX_PER_FURLONG;
  const left = leaderPos - VIEW.anchor * windowF;
  const max = distance_f - VIEW.anchor * windowF;
  return Math.min(left, max);
}

/** Vertical position of a slot within a band of `height` px, stands' side at the top. */
export function slotY(slot: number, height: number, inset: number): number {
  "worklet";
  return inset + (slot / (LATERAL_SLOTS - 1)) * (height - 2 * inset);
}

/** How many segment boundaries the leader has passed by time t (0 at the gate, S at the line). */
export function boundariesPassed(times: readonly number[], t: number): number {
  "worklet";
  let n = 0;
  for (let k = 1; k < times.length; k++) if ((times[k] ?? 0) <= t) n++;
  return n;
}

export interface LiveOrderRow {
  runner: number;
  behind: number;
}

/** The order at time t from the interpolated positions, leader first, with lengths behind. */
export function orderAtTime(model: ReplayModel, t: number): LiveOrderRow[] {
  const rows = model.pos.map((p, i) => ({ runner: i, pos: sampleAt(p, model.times, t, false) }));
  rows.sort((a, b) => b.pos - a.pos || a.runner - b.runner);
  const lead = rows[0]?.pos ?? 0;
  return rows.map((r) => ({ runner: r.runner, behind: (lead - r.pos) / LENGTH_F }));
}

/** Furlongs still to run for the leader at time t. */
export function furlongsLeftAt(model: ReplayModel, t: number): number {
  return Math.max(0, model.distance_f - leaderAt(model.pos, model.times, t));
}

/** The surface as a word for a label. */
export const SURFACE_LABEL: Record<"turf" | "tapeta" | "polytrack" | "fibresand" | "dirt", string> =
  {
    turf: "Turf",
    tapeta: "Tapeta",
    polytrack: "Polytrack",
    fibresand: "Fibresand",
    dirt: "Dirt",
  };

export const SURFACE_COLOUR: Record<
  "turf" | "tapeta" | "polytrack" | "fibresand" | "dirt",
  string
> = {
  turf: "#3f7a3a",
  tapeta: "#a7855a",
  polytrack: "#8b8072",
  fibresand: "#b08a5e",
  dirt: "#b08a5e",
};
