/**
 * The procedural horse's motion (DESIGN.md §8 "Third pass: pixel-art runners", decided
 * 3 Dec 2026; gaits decided the same day; spec in docs/design/sprites/README.md). Three
 * gaits, each eight key poses as joint angles interpolated by stride phase, blended by a
 * continuous gait value (0 canter, 1 racing gallop, 2 flat out), with labouring and
 * pushed-along layered on whichever gait is active. Pure, and `poseAt` is a worklet so the
 * UI thread can call it every frame for every runner.
 *
 * Angles are degrees. Legs: `U` the upper segment from the hip or shoulder, `L` the lower
 * from the knee or hock, both positive when the foot swings FORWARD (toward the nose).
 * `neck` and `head` positive when raised; `tail` positive when lifted. `bodyY` and
 * `jockeyY` in logical px, positive down. `jockeyLean` positive sits the jockey up, negative
 * lays him along the neck. `arm` is the jockey's arm pump.
 */

import { coatColour } from "@stable/sim";
export interface Pose {
  bodyY: number;
  bodyRot: number;
  neck: number;
  head: number;
  tail: number;
  nhU: number;
  nhL: number;
  fhU: number;
  fhL: number;
  nfU: number;
  nfL: number;
  ffU: number;
  ffL: number;
  jockeyY: number;
  jockeyLean: number;
  arm: number;
}

export const POSE_KEYS = [
  "bodyY",
  "bodyRot",
  "neck",
  "head",
  "tail",
  "nhU",
  "nhL",
  "fhU",
  "fhL",
  "nfU",
  "nfL",
  "ffU",
  "ffL",
  "jockeyY",
  "jockeyLean",
  "arm",
] as const satisfies readonly (keyof Pose)[];

type Row = [
  bodyY: number,
  bodyRot: number,
  neck: number,
  head: number,
  tail: number,
  nhU: number,
  nhL: number,
  fhU: number,
  fhL: number,
  nfU: number,
  nfL: number,
  ffU: number,
  ffL: number,
  jockeyY: number,
  jockeyLean: number,
  arm: number,
];

/** The gaits as values of the continuous gait blend. */
export const GAIT = { canter: 0, gallop: 1, flatOut: 2 } as const;
export type Gait = (typeof GAIT)[keyof typeof GAIT];
export const GAIT_NAMES = ["canter", "gallop", "flat out"] as const;

/**
 * The canter, right lead, seen from the near side: three beats (far hind; near hind and
 * far fore together; near fore, the leading leg) then a short suspension. Collected: short
 * stride, body more upright and rocking, head carried high and nodding, tail swinging, the
 * jockey sitting up. Going to post, pulling up, and a keen horse restrained early.
 *
 *  0 far hind lands, body rocking back, fores gathered in the air
 *  1 near hind and far fore land together, body level
 *  2 near fore lands reaching, hinds pushing
 *  3 body rocks forward over the leading fore, hinds leave the ground and fold
 *  4 near fore pushes off, suspension begins
 *  5 suspension: body highest, hinds reaching under, fores folded
 *  6 coming down, far hind reaching for the ground
 *  7 far hind about to land
 */
const CANTER: readonly Row[] = [
  [1.5, -3, 15, 8, 12, 15, -10, 25, -15, -5, -40, -20, -30, 0, 10, 0],
  [0.5, -1, 10, 4, 15, 5, -5, 0, -5, 20, -10, 10, -25, 0, 10, 0],
  [0, 2, 5, 0, 20, -10, -5, -20, 0, 30, 10, 0, -5, 0.5, 10, 0],
  [-0.5, 3, 8, 2, 22, -25, -25, -30, -35, 15, 5, -15, -15, 0.5, 10, 0],
  [-2, 0, 15, 8, 15, -15, -50, -10, -55, -5, -10, -25, -30, -0.5, 10, 0],
  [-3.5, -3, 20, 12, 5, 10, -45, 20, -40, -20, -35, -30, -40, -1.5, 10, 0],
  [-2.5, -4, 22, 12, 2, 20, -30, 30, -25, -15, -45, -25, -40, -1, 10, 0],
  [0, -4, 18, 10, 8, 20, -15, 30, -15, -10, -45, -22, -35, -0.5, 10, 0],
];

/**
 * The racing gallop, right lead, seen from the near side: four beats (far hind, near hind,
 * far fore, near fore) then a short suspension. Long and flat, head level, the horse
 * travelling. Proportions and phases follow the standard galloping-thoroughbred sequence,
 * not any game's sprite.
 *
 * Real joint ranges (3 Dec 2026): shoulder and hip swing about 90° across the stride,
 * knee and hock folding to about 90° in the recovery, so the three key silhouettes read
 * apart: extension (fores reaching ~45° ahead with the lower leg straight, hinds trailing
 * ~50° behind, nose down, neck stretched), gather (all four under the body, knees and
 * hocks folded, back rounded, head coming up) and suspension (airborne, body lifted
 * 3–4 px, legs mid-swing).
 *
 *  0 far hind lands, hinds under the body, fores folded and swinging forward
 *  1 near hind lands, hinds driving, fores unfolding to reach
 *  2 extension: hinds trailing behind, fores at full reach, lower legs straight, nose down
 *  3 far fore lands, hinds trailing far back
 *  4 near fore lands, body over the fores, hocks folding as the hinds start forward
 *  5 gather: fores pushing off and folding back, hinds swung under the belly, back rounded
 *  6 suspension: body highest, hinds reaching, fores folded under the chest, head up
 *  7 coming down, hinds extended to land, fores still folded
 */
/**
 * The gallops ride flatter than the keys are drawn (3 Dec 2026: at full gallop the field
 * bounced like a row of rocking horses): the body's rise and fall and its pitch in the
 * gallop keys are scaled to these; the canter keeps its full bounce.
 */
const RIDE = { bounce: 0.6, pitch: 0.7 } as const;

const GALLOP: readonly Row[] = (
  [
    [-1, -2, 8, 4, 8, 35, -20, 25, -10, -10, -85, 10, -70, -0.5, 0, 0],
    [0, 0, 0, 0, 14, 20, -10, 0, 0, 25, -50, 40, -25, 0, 0, 0],
    [0.5, 4, -14, -8, 24, -20, 0, -35, 5, 45, -10, 45, 5, 0.5, 0, 0],
    [1, 3, -8, -4, 28, -45, 5, -50, 10, 40, 0, 20, 0, 0.5, 0, 0],
    [1, 0, -2, 0, 20, -30, -45, -40, -35, 15, 0, -20, -10, 0, 0, 0],
    [-1, -3, 6, 6, 10, 20, -90, 10, -85, -35, -45, -45, -60, -0.5, 0, 0],
    [-3.5, -3, 10, 8, 0, 45, -70, 35, -60, -30, -85, -20, -90, -1.5, 0, 0],
    [-2.5, -2, 9, 6, 4, 45, -45, 40, -30, -15, -90, 0, -90, -1, 0, 0],
  ] as Row[]
).map(
  (r): Row => [
    r[0] * RIDE.bounce,
    r[1] * RIDE.pitch,
    ...(r.slice(2) as Row extends [number, number, ...infer T] ? T : never),
  ],
);

/**
 * Flat out: the gallop stretched. Longer stride and a longer, flatter suspension, the whole
 * frame lower, the neck fully extended and the head pushed forward and low on every reach,
 * the jockey flat along the neck and driving. Derived from the gallop keys so the two share
 * their footfall timing and blend cleanly.
 */
const FLAT_OUT_STRETCH = {
  stride: 1.15,
  /** Extra lift through the suspension keys (6 and 7), so the horse is longer in the air. */
  air: 1.6,
  lower: 0.6,
  rock: 1.15,
  neck: -8,
  neckAmp: 1.3,
  head: -10,
  tail: 1.1,
  jockeyY: 0.6,
  jockeyLean: -6,
  armAmp: 20,
} as const;

const FLAT_OUT: readonly Row[] = GALLOP.map(
  (r, i): Row => [
    r[0] * 0.8 + FLAT_OUT_STRETCH.lower - (i >= 6 ? FLAT_OUT_STRETCH.air : 0),
    r[1] * FLAT_OUT_STRETCH.rock,
    r[2] * FLAT_OUT_STRETCH.neckAmp + FLAT_OUT_STRETCH.neck,
    r[3] + FLAT_OUT_STRETCH.head,
    r[4] * FLAT_OUT_STRETCH.tail,
    r[5] * FLAT_OUT_STRETCH.stride,
    r[6] * FLAT_OUT_STRETCH.stride,
    r[7] * FLAT_OUT_STRETCH.stride,
    r[8] * FLAT_OUT_STRETCH.stride,
    r[9] * FLAT_OUT_STRETCH.stride,
    r[10] * FLAT_OUT_STRETCH.stride,
    r[11] * FLAT_OUT_STRETCH.stride,
    r[12] * FLAT_OUT_STRETCH.stride,
    r[13] * 0.7 + FLAT_OUT_STRETCH.jockeyY,
    FLAT_OUT_STRETCH.jockeyLean,
    0,
  ],
);

const TABLES: readonly (readonly Row[])[] = [CANTER, GALLOP, FLAT_OUT];

/** Seconds per stride at each gait: about 0.6 cantering, 0.45 at racing speed, 0.42 flat out. */
export const STRIDE_SECONDS = [0.6, 0.45, 0.42] as const;

/** How long a change of gait takes to blend, so it never pops. */
export const GAIT_BLEND_MS = 400;

/** Below this fraction of the field's par speed a horse is cantering. */
export const CANTER_BELOW = 0.7;
/** Above this fraction of par a horse is flat out even without an effort tag. */
export const FLAT_OUT_ABOVE = 1.04;

/**
 * Labouring, layered on any gait: shorter and choppier, the head coming up and rolling,
 * more bounce, tail flat. Blended in by `labour`. A horse flat out and labouring is the
 * beaten horse in the last furlong.
 */
const LABOUR = { stride: 0.8, neck: 8, head: 4, roll: 10, bounce: 1.4, tail: -1 } as const;

/** Pushed along: the jockey drops lower and pumps. Blended in by `pushed`. */
const PUSHED = { lean: -6, armAmp: 28, jockeyY: 0.8 } as const;

/** Standing in the stalls: legs straight under the body, head up, the jockey sitting up. */
const STAND: Row = [0, 0, 18, 6, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 0];

function smooth(f: number): number {
  "worklet";
  return f * f * (3 - 2 * f);
}

/** Seconds per stride at a (possibly fractional) gait. */
export function strideSeconds(gait: number): number {
  "worklet";
  const g = Math.max(0, Math.min(2, gait));
  const i = Math.min(1, Math.floor(g));
  const a = STRIDE_SECONDS[i] as number;
  const b = STRIDE_SECONDS[i + 1] as number;
  return a + (b - a) * (g - i);
}

/**
 * Which gait a runner should be in: cantering before the Off, after the line, or below
 * ~70% of par; flat out when driven (the finish, kicked, challenged, a leader pressed) or
 * clearly above par; the racing gallop otherwise. The caller blends toward it over
 * `GAIT_BLEND_MS`.
 */
export function gaitTarget(relSpeed: number, driving: boolean, racing = true): Gait {
  "worklet";
  if (!racing || relSpeed < CANTER_BELOW) return GAIT.canter;
  if (driving || relSpeed > FLAT_OUT_ABOVE) return GAIT.flatOut;
  return GAIT.gallop;
}

/**
 * The pose at stride `phase` (0..1, wrapping) and `gait` (0 canter .. 1 gallop .. 2 flat
 * out, fractional between), with `labour`, `pushed` and `stand` each 0..1. Adjacent keys
 * are blended with a smoothstep so the motion has no corners; adjacent gaits are blended
 * linearly; `stand` blends the whole pose toward standing still.
 */
export function poseAt(phase: number, gait = 1, labour = 0, pushed = 0, stand = 0): Pose {
  "worklet";
  const n = GALLOP.length;
  const p = ((phase % 1) + 1) % 1;
  const i = Math.floor(p * n);
  const f = smooth(p * n - i);
  const g = Math.max(0, Math.min(2, gait));
  const gi = Math.min(1, Math.floor(g));
  const gf = g - gi;
  const ta = TABLES[gi] as readonly Row[];
  const tb = TABLES[gi + 1] as readonly Row[];
  const a0 = ta[i] as Row;
  const a1 = ta[(i + 1) % n] as Row;
  const b0 = tb[i] as Row;
  const b1 = tb[(i + 1) % n] as Row;
  const st = Math.max(0, Math.min(1, stand));
  const mix = (k: number) => {
    const a = (a0[k] as number) + ((a1[k] as number) - (a0[k] as number)) * f;
    const b = (b0[k] as number) + ((b1[k] as number) - (b0[k] as number)) * f;
    const moving = a + (b - a) * gf;
    return moving + ((STAND[k] as number) - moving) * st;
  };
  const stride = 1 - (1 - LABOUR.stride) * labour;
  const bounce = 1 + (LABOUR.bounce - 1) * labour;
  const drive = Math.max(0, g - 1);
  const armAmp = Math.min(32, FLAT_OUT_STRETCH.armAmp * drive + PUSHED.armAmp * pushed);
  return {
    bodyY: mix(0) * bounce,
    bodyRot: mix(1),
    neck: mix(2) + LABOUR.neck * labour,
    head: mix(3) + (LABOUR.head + Math.sin(2 * Math.PI * p) * LABOUR.roll) * labour,
    tail: mix(4) * (1 + LABOUR.tail * labour),
    nhU: mix(5) * stride,
    nhL: mix(6) * stride,
    fhU: mix(7) * stride,
    fhL: mix(8) * stride,
    nfU: mix(9) * stride,
    nfL: mix(10) * stride,
    ffU: mix(11) * stride,
    ffL: mix(12) * stride,
    jockeyY: mix(13) + PUSHED.jockeyY * pushed,
    jockeyLean: mix(14) + PUSHED.lean * pushed,
    arm: Math.sin(4 * Math.PI * p) * armAmp * (1 - st),
  };
}

/**
 * What makes one runner move unlike the next (DESIGN.md §8 "Third pass", 3 Dec 2026): a
 * stride phase offset at the Off, a stride tempo within ±8% (a stride length factor, so the
 * cadence at a given speed differs), and a body pitch and head carriage a couple of degrees
 * off the norm, so two horses in the same gait at the same speed are never frame-locked and
 * no two silhouettes are identical even frozen. Seeded from the horse id, with the tempo
 * leaning on the yard's view of its constitution (a stronger horse strides longer).
 */
export interface RunnerVariant {
  /** Added to the stride phase, 0..1. */
  phase: number;
  /** Multiplies the stride length, 0.92..1.08. */
  stride: number;
  /** Degrees added to the body pitch, about ±2. */
  pitch: number;
  /** Degrees added to the head carriage, about ±2. */
  carriage: number;
  /** 0..1: where in the going-in this horse walks into its stall (4 Dec 2026). */
  loadOrder?: number;
  /** 0..1: how long after the gates open this horse leaves, as a share of the break spread. */
  breakDelay?: number;
}

export function runnerVariant(horseId: string, constitution = 50): RunnerVariant {
  let h = 2166136261;
  for (let i = 0; i < horseId.length; i++) h = Math.imul(h ^ horseId.charCodeAt(i), 16777619) >>> 0;
  const u = (shift: number) => ((h >>> shift) & 0xff) / 256;
  const c = Math.max(-1, Math.min(1, (constitution - 50) / 50));
  const stride = Math.max(0.92, Math.min(1.08, 1 + 0.045 * c + (u(8) - 0.5) * 0.07));
  // A second hash for the stalls: the order this horse goes in, and how sharply it leaves.
  const h2 = Math.imul(h ^ 0x9e3779b9, 16777619) >>> 0;
  return {
    phase: u(0),
    stride,
    pitch: (u(16) - 0.5) * 4,
    carriage: (u(24) - 0.5) * 4,
    loadOrder: (h2 & 0xffff) / 65536,
    breakDelay: ((h2 >>> 16) & 0xffff) / 65536,
  };
}

/** The five coats, each a body colour with darker points (mane, tail, lower legs) and a shade for the far side. */
export const COATS = ["bay", "chestnut", "grey", "black", "brown"] as const;
export type Coat = (typeof COATS)[number];

export const COAT_PALETTE: Record<Coat, { body: string; points: string; far: string }> = {
  bay: { body: "#7a4a24", points: "#1f1611", far: "#5c3719" },
  chestnut: { body: "#a85a2a", points: "#6e3414", far: "#84431d" },
  grey: { body: "#b8bcc2", points: "#6b7079", far: "#8f949c" },
  black: { body: "#242122", points: "#0d0c0c", far: "#161414" },
  brown: { body: "#4e3120", points: "#1c110b", far: "#372215" },
};

/**
 * A horse's coat: the sim's cosmetic colour from the id, the same one the profile names, so
 * a horse described as black runs black (3 Dec 2026: the race view had its own hash and
 * the two disagreed).
 */
export function coatFor(horseId: string): Coat {
  return coatColour(horseId);
}
