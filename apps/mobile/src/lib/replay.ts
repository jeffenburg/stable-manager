import { LATERAL_SLOTS, LENGTH_F, logCell, type RaceLog } from "@stable/sim";

/**
 * The replay model behind the race view (DESIGN.md §8 "Presentation"). The
 * log samples every runner at the moments the leader passes each segment
 * boundary; this turns those samples into continuous position and lateral
 * curves of race time, plus the camera that follows the field. Pure, and the
 * sampling functions are worklets so the UI thread can call them every frame.
 */

export const VIEW = {
  /**
   * Pixels per length at the reference width; a head is about 4.5 px, a length 18, and the
   * ground passes at about 120 px/s at racing speed (3 Dec 2026: 12 felt slow with sprites).
   */
  pxPerLength: 18,
  /** The runner sprite's scale in the race view (64 × 44 logical px drawn at this). */
  spriteScale: 0.55,
  /** The far layer (trees, the stand) scrolls at this share of the track's speed. */
  farParallax: 0.5,
  /** Where the leader sits across the width through the race. */
  anchor: 0.5,
  /** Where the winning post stops; from then on the field runs toward it. */
  postAnchor: 0.92,
  /** Marker sizes. */
  disc: 22,
  ourDisc: 28,
  /** Hold after the line before the result, while the field eases down: tight finish, and ordinary. */
  holdTightMs: 3200,
  holdMs: 2600,
  /** Two runners within this many lengths at the line is a tight finish. */
  tightLengths: 0.3,
  /** Second pass (DESIGN.md §8): a racing stride is about 7 m, so 0.035 f; at 16 m/s that is 0.44 s a stride. */
  strideLengthF: 0.035,
  /** The camera zooms in to this scale over the last furlongs. */
  zoomMax: 1.35,
  zoomFurlongs: 2,
  /** The photographer's flash as the leader crosses the line in a tight finish (4 Dec 2026). */
  photoFlashMs: 420,
  /** Past the line, a horse pulls up no faster than those that crossed before it within this many slots. */
  laneHoldSlots: 1,
  /** How fast the camera and the zoom ease toward their targets, per second. */
  cameraEase: 6,
  zoomEase: 3,
  /**
   * Before the Off (DESIGN.md §8 "Before the Off", 4 Dec 2026): the field stands behind the
   * stalls and goes in one at a time, each walking in over `loadWalkS`, the last one home a
   * moment before the gates open. Race time runs from minus `goingInS`.
   */
  goingInS: 5.2,
  loadWalkS: 0.9,
  /** A horse that missed the break stands in its stall this long after the Off before it gets going. */
  missedBreakS: 0.55,
  /** The rest leave a shade apart, up to this long after the gates open. */
  breakSpreadS: 0.18,
  /** The canter's speed as a share of racing speed, and its stride length in furlongs. */
  canterSpeed: 0.45,
  canterStrideF: 0.02,
  /** After the line the field eases from racing speed to the canter over this long. */
  easeS: 2.5,
} as const;

/** Race time at which the field is first seen, standing behind the stalls. */
export const PRE_ROLL_S = -VIEW.goingInS;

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
  /** Per runner, race time at which it crosses the line itself (the winner's is `total`). */
  lineTimes: number[];
  /**
   * Per runner, the speed it eases down from past the line: its own at the line, capped by
   * that of every horse that crossed before it within a lane of it, so a fast finisher never
   * runs through a slower horse ahead as the field pulls up (4 Dec 2026).
   */
  afterV: number[];
  /** When the last horse crosses the line. */
  last: number;
  /** Winner's time: the leader reaches the line at the last sample. */
  total: number;
  /** Per runner, energy 0–100 at each sample time (100 at the gate). */
  energy: number[][];
  /** Per runner, the RACE_EVENT code for each segment (one fewer than the samples). */
  event: number[][];
  /** A neck or less in it at the line: the finish gets the photo flash. */
  photoFinish: boolean;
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
  const energy = log.runners.map((_, i) => [
    100,
    ...Array.from({ length: S }, (_, k) => logCell(log, "energy", i, k)),
  ]);
  const event = log.runners.map((_, i) =>
    Array.from({ length: S }, (_, k) => logCell(log, "event", i, k)),
  );
  // A neck or less between the first two at the line.
  const photoFinish =
    log.result.lengths_behind.length >= 2 &&
    (log.result.lengths_behind[1] ?? 0) <= VIEW.tightLengths;
  // Each runner reaches the line at its last-segment speed from where the winner's time left it.
  const total = times[S] ?? 0;
  const span = (times[S] ?? 0) - (times[S - 1] ?? 0);
  const vLine = pos.map((p) => (span > 0 ? ((p[S] ?? 0) - (p[S - 1] ?? 0)) / span : 0));
  const lineTimes = pos.map((p, i) => {
    const at = p[S] ?? 0;
    const v = vLine[i] ?? 0;
    return v > 0 ? total + Math.max(0, log.distance_f - at) / v : total;
  });
  // Past the line each horse eases down on its own clock, so one crossing later and faster
  // would run through a slower one ahead in its lane. Taken in the order they cross, each
  // eases from no more than the speed of any horse before it within a lane: the eased
  // distance grows with both speed and time past the line, so the order in a lane holds.
  const afterV = [...vLine];
  const crossing = pos
    .map((_, i) => i)
    .sort((a, b) => (lineTimes[a] ?? 0) - (lineTimes[b] ?? 0) || a - b);
  for (let x = 0; x < crossing.length; x++) {
    const i = crossing[x] as number;
    const si = slot[i]?.[S] ?? 0;
    for (let y = 0; y < x; y++) {
      const j = crossing[y] as number;
      if ((lineTimes[j] ?? 0) >= (lineTimes[i] ?? 0)) continue;
      if (Math.abs((slot[j]?.[S] ?? 0) - si) <= VIEW.laneHoldSlots)
        afterV[i] = Math.min(afterV[i] ?? 0, afterV[j] ?? 0);
    }
  }
  return {
    distance_f: log.distance_f,
    times,
    pos,
    slot,
    lineTimes,
    afterV,
    last: Math.max(total, ...lineTimes),
    total,
    energy,
    event,
    photoFinish,
  };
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

/** Which segment race time t falls in: 0 for the first, S−1 for the last; clamped. */
export function segmentAt(times: readonly number[], t: number): number {
  "worklet";
  const S = times.length - 1;
  let k = 0;
  while (k < S - 1 && (times[k + 1] ?? 0) <= t) k++;
  return Math.max(0, k);
}

/** A runner's speed in furlongs per second at time t: the slope of its current segment. */
export function speedAt(samples: readonly number[], times: readonly number[], t: number): number {
  "worklet";
  const k = segmentAt(times, t);
  const t0 = times[k] ?? 0;
  const t1 = times[k + 1] ?? t0;
  const span = t1 - t0;
  if (span <= 0) return 0;
  return ((samples[k + 1] ?? 0) - (samples[k] ?? 0)) / span;
}

/** The field's mean speed at time t, so a runner's trail reads relative to the race. */
export function fieldSpeedAt(
  pos: readonly (readonly number[])[],
  times: readonly number[],
  t: number,
): number {
  "worklet";
  let sum = 0;
  for (let i = 0; i < pos.length; i++) sum += speedAt(pos[i] ?? [], times, t);
  return pos.length > 0 ? sum / pos.length : 0;
}

/** The runner index of the leader at time t. */
export function leaderIndexAt(
  pos: readonly (readonly number[])[],
  times: readonly number[],
  t: number,
): number {
  "worklet";
  let best = -1;
  let bestPos = -1;
  for (let i = 0; i < pos.length; i++) {
    const p = sampleAt(pos[i] ?? [], times, t, false);
    if (p > bestPos) {
      bestPos = p;
      best = i;
    }
  }
  return best;
}

/** The camera's zoom for the furlongs the leader has left: 1 until the last two, then in to zoomMax. */
export function zoomAt(furlongsLeft: number): number {
  "worklet";
  const u = Math.min(1, Math.max(0, (VIEW.zoomFurlongs - furlongsLeft) / VIEW.zoomFurlongs));
  return 1 + (VIEW.zoomMax - 1) * u;
}

/**
 * The left edge of the camera window in furlongs: the leader at the anchor
 * fraction of the width, never scrolling past the point where the line sits
 * at the anchor. `scale` is the zoom, which narrows the window.
 */
export function cameraLeft(
  leaderPos: number,
  widthPx: number,
  distance_f: number,
  scale = 1,
): number {
  "worklet";
  const windowF = widthPx / (PX_PER_FURLONG * scale);
  const left = leaderPos - VIEW.anchor * windowF;
  const max = distance_f - VIEW.postAnchor * windowF;
  return Math.min(left, max);
}

/**
 * After the line: how far (furlongs) a runner at racing speed `v` has run `tau` seconds past it,
 * easing from `v` to the canter over `easeS`, and its speed then.
 */
export function easedAfterLine(v: number, tau: number): { dist: number; speed: number } {
  "worklet";
  const T = VIEW.easeS;
  const u = Math.max(0, Math.min(1, tau / T));
  const drop = 1 - VIEW.canterSpeed;
  // The speed follows a smoothstep down, so the pull-up has no corner at either end;
  // its integral is u³ − u⁴/2.
  const dist =
    v * T * (u - drop * (u * u * u - (u * u * u * u) / 2)) +
    (tau > T ? v * VIEW.canterSpeed * (tau - T) : 0);
  const speed = v * (1 - drop * u * u * (3 - 2 * u));
  return { dist, speed };
}

/**
 * Stride phase after the line: the stride lengthens from the gallop's to the canter's as
 * the horse eases, so the cadence slows without a jump. A short fixed-step integral.
 */
export function easedPhaseAfterLine(v: number, tau: number, strideScale = 1): number {
  "worklet";
  const T = VIEW.easeS;
  const end = Math.min(T, Math.max(0, tau));
  const steps = 8;
  const h = end / steps;
  let phase = 0;
  for (let i = 0; i < steps; i++) {
    const m = (i + 0.5) * h;
    const um = m / T;
    const speed = v * (1 - (1 - VIEW.canterSpeed) * um * um * (3 - 2 * um));
    const stride =
      (VIEW.strideLengthF + (VIEW.canterStrideF - VIEW.strideLengthF) * (m / T)) * strideScale;
    phase += (speed / stride) * h;
  }
  if (tau > T) phase += ((v * VIEW.canterSpeed) / (VIEW.canterStrideF * strideScale)) * (tau - T);
  return phase;
}

/** The camera after the line: it follows the leader out with the post at the post anchor. */
export function cameraLeftAfterLine(leaderPos: number, widthPx: number, scale = 1): number {
  "worklet";
  const windowF = widthPx / (PX_PER_FURLONG * scale);
  return leaderPos - VIEW.postAnchor * windowF;
}

/**
 * Vertical position of a slot between the stands' rail at `top` and the near rail at
 * `bottom` (px). The stands, the crowd and the sky are at the top of the picture, so the
 * stands' rail (slot 0) is the far one and the camera looks across the track from the
 * inside (decided 3 Dec 2026).
 */
export function slotY(slot: number, top: number, bottom: number): number {
  "worklet";
  return top + (slot / (LATERAL_SLOTS - 1)) * (bottom - top);
}

/** How far across the track a slot is: 0 at the near rail (the bottom), 1 at the stands' rail. */
export function slotDepth(slot: number): number {
  "worklet";
  return 1 - Math.max(0, Math.min(1, slot / (LATERAL_SLOTS - 1)));
}

/** The sprites' pseudo-depth scale: full size at the near rail, this at the far rail. */
export const FAR_SCALE = 0.88;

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
