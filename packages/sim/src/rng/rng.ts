/**
 * Seeded pseudo-random number generator for the simulation.
 *
 * - xoshiro128** for the stream (fast, 128-bit state, good statistical quality).
 * - cyrb128 string hash to turn a human-readable seed into the initial state.
 * - `fork(label)` derives a child stream from the parent's *seed path* plus the
 *   label, never from the parent's current position. Forking "horses" then
 *   "owners" gives the same two streams as forking "owners" then "horses", and
 *   drawing from the parent before forking changes nothing. This is what lets
 *   generation order change without disturbing unrelated draws.
 *
 * Everything here is pure. No Date, no Math.random, no Node APIs.
 */

export interface Rng {
  /** The seed path this stream was created from, e.g. "42/horses/horse:17". */
  readonly seed: string;
  /** Uniform float in [0, 1) with 32 bits of precision. */
  next(): number;
  /** Uniform integer in [min, max], both ends inclusive. */
  int(min: number, max: number): number;
  /** Uniformly chosen element. Throws on an empty array. */
  pick<T>(array: readonly T[]): T;
  /** Normally distributed value with the given mean and standard deviation. */
  normal(mean: number, sd: number): number;
  /** Independent child stream keyed by `label`. Same label, same stream. */
  fork(label: string): Rng;
}

const TWO_POW_32 = 4294967296;
const FORK_SEPARATOR = "/";

/** cyrb128: hash a string to four well-mixed 32-bit words. */
function hashSeed(str: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

function rotl(x: number, k: number): number {
  return (x << k) | (x >>> (32 - k));
}

/**
 * Create a seeded generator. The same seed string always yields the same
 * sequence on every platform.
 */
export function createRng(seed: string): Rng {
  let [s0, s1, s2, s3] = hashSeed(seed);
  // xoshiro must never be seeded with all zeros; astronomically unlikely but cheap to guard.
  if ((s0 | s1 | s2 | s3) === 0) {
    s0 = 1;
  }

  function nextU32(): number {
    const result = Math.imul(rotl(Math.imul(s1, 5), 7), 9) >>> 0;
    const t = s1 << 9;
    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    s2 ^= t;
    s3 = rotl(s3, 11);
    return result;
  }

  const rng: Rng = {
    seed,

    next() {
      return nextU32() / TWO_POW_32;
    },

    int(min, max) {
      if (!Number.isInteger(min) || !Number.isInteger(max)) {
        throw new RangeError(`rng.int bounds must be integers, got ${min} and ${max}`);
      }
      if (max < min) {
        throw new RangeError(`rng.int requires min <= max, got ${min} > ${max}`);
      }
      const span = max - min + 1;
      return min + Math.floor(rng.next() * span);
    },

    pick(array) {
      if (array.length === 0) {
        throw new RangeError("rng.pick called with an empty array");
      }
      // Index is always in bounds; the cast only removes the `undefined` that
      // noUncheckedIndexedAccess adds.
      return array[rng.int(0, array.length - 1)] as (typeof array)[number];
    },

    normal(mean, sd) {
      // Box–Muller. u1 is shifted into (0, 1] so Math.log never sees zero.
      const u1 = (nextU32() + 1) / TWO_POW_32;
      const u2 = nextU32() / TWO_POW_32;
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      return mean + sd * z;
    },

    fork(label) {
      return createRng(`${seed}${FORK_SEPARATOR}${label}`);
    },
  };

  return rng;
}
