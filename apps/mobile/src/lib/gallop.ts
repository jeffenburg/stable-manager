/**
 * The procedural horse's motion (DESIGN.md §8 "Third pass: pixel-art runners", decided
 * 3 Dec 2026; spec in docs/design/sprites/README.md). Eight key poses of a rotary gallop
 * as joint angles, interpolated by stride phase, with the labouring and pushed-along
 * variants blended in. Pure, and `poseAt` is a worklet so the UI thread can call it every
 * frame for every runner.
 *
 * Angles are degrees. Legs: `U` the upper segment from the hip or shoulder, `L` the lower
 * from the knee or hock, both positive when the foot swings FORWARD (toward the nose).
 * `neck` and `head` positive when raised; `tail` positive when lifted. `bodyY` and
 * `jockeyY` in logical px, positive down. `arm` is the jockey's arm pump.
 */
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

/**
 * The rotary gallop, right lead, seen from the near side. Footfalls: far hind, near hind,
 * far fore, near fore, then the suspension with all four feet off the ground. Proportions
 * and phases follow the standard galloping-thoroughbred sequence, not any game's sprite.
 *
 *  0 far hind lands, hinds under the body, fores gathering
 *  1 near hind lands, hinds driving, fores reaching
 *  2 hinds extended behind, fores reaching full stretch, neck down and forward
 *  3 far fore lands, hinds trailing
 *  4 near fore lands, body rocking over the fores, hinds folding forward
 *  5 fores pushing off, hinds coming through
 *  6 suspension: body highest, hinds reaching, fores folded, neck gathered
 *  7 coming down toward the far hind's landing
 */
const KEYS: readonly Row[] = [
  [1, -2, 5, 0, 10, 30, -35, 20, -10, 5, -60, -15, -45, 0, 0, 0],
  [1, -1, -5, -5, 15, 15, -10, 0, -5, 35, -10, 20, -30, 0, 0, 0],
  [0, 3, -15, -10, 25, -10, 0, -25, 5, 40, 10, 30, 5, 0.5, 0, 0],
  [-1, 3, -10, -5, 30, -30, -10, -40, -20, 35, 15, 10, 0, 0.5, 0, 0],
  [-1, 0, 0, 0, 20, -40, -45, -30, -60, 20, 0, -10, -5, 0, 0, 0],
  [-2, -2, 8, 5, 10, -15, -65, 0, -70, -5, -10, -30, -20, -0.5, 0, 0],
  [-3, -3, 12, 8, 0, 10, -60, 25, -50, -30, -40, -40, -45, -1.5, 0, 0],
  [-1, -3, 10, 5, 5, 30, -50, 30, -25, -10, -60, -30, -60, -1, 0, 0],
];

/** Labouring: shorter stride, head lower, more bounce, tail flat. Blended in by `labour`. */
const LABOUR = { stride: 0.8, neck: -10, head: -14, bounce: 1.7, tail: -1 } as const;
/** Pushed along: the jockey drops lower and pumps. Blended in by `pushed`. */
const PUSHED = { lean: -14, armAmp: 28, jockeyY: 1.5 } as const;

function smooth(f: number): number {
  "worklet";
  return f * f * (3 - 2 * f);
}

/**
 * The pose at stride `phase` (0..1, wrapping), with `labour` and `pushed` each 0..1.
 * Adjacent keys are blended with a smoothstep so the motion has no corners.
 */
export function poseAt(phase: number, labour = 0, pushed = 0): Pose {
  "worklet";
  const n = KEYS.length;
  const p = ((phase % 1) + 1) % 1;
  const i = Math.floor(p * n);
  const f = smooth(p * n - i);
  const a = KEYS[i] as Row;
  const b = KEYS[(i + 1) % n] as Row;
  const mix = (k: number) => (a[k] as number) + ((b[k] as number) - (a[k] as number)) * f;
  const stride = 1 - (1 - LABOUR.stride) * labour;
  const bounce = 1 + (LABOUR.bounce - 1) * labour;
  return {
    bodyY: mix(0) * bounce,
    bodyRot: mix(1),
    neck: mix(2) + LABOUR.neck * labour,
    head: mix(3) + LABOUR.head * labour,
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
    arm: Math.sin(4 * Math.PI * p) * PUSHED.armAmp * pushed,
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
 * A horse's coat. The schema carries no coat yet (adding one is a save-format change), so
 * until it does the coat is a stable hash of the horse id: the same horse is always the
 * same colour, and the mix is about a third bay, a quarter chestnut and the rest shared.
 */
export function coatFor(horseId: string): Coat {
  let h = 2166136261;
  for (let i = 0; i < horseId.length; i++) h = Math.imul(h ^ horseId.charCodeAt(i), 16777619) >>> 0;
  const u = (h % 1000) / 1000;
  if (u < 0.35) return "bay";
  if (u < 0.6) return "chestnut";
  if (u < 0.75) return "grey";
  if (u < 0.87) return "brown";
  return "black";
}
