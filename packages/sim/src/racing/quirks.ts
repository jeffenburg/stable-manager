import type { Rng } from "../rng";
import {
  type MoreInstructions,
  PLAIN_ORDERS,
  type Quirk,
  type RaceSetup,
  type RunnerSetup,
} from "../schema";

/**
 * Quirks and the instructions that meet them (DESIGN.md §7 "More instructions"; brief 6.8,
 * 5 Dec 2026). Each quirk costs pounds when the ride ignores it and little or nothing when the
 * right order is given and carried out; a better rider carries the orders out more faithfully.
 * Pure: the engine calls these with its own forks.
 */
export const QUIRK = {
  /** The chance a rider ignores or forgets the extra orders: × the rider's error factor. */
  ignoreOrders: 0.25,
  /** lb: idles (in front or not), hates kickback, needs a pace (none, or made), dominates, lazy, hangs (the wrong way, straight). */
  idlesFront: 2.5,
  idlesBehind: 1,
  kickback: 2.5,
  kickbackClearCost: 0.3,
  noPace: 3,
  noPaceMade: 0.5,
  strongPace: 0.8,
  dominatesBehind: 2,
  dominatesFront: 0.5,
  lazy: 2,
  hangsWrongWay: 2.5,
  hangsStraight: 0.8,
  slowStrideLengths: 1,
  slowStrideFront: 1,
  /** Holding a horse that does not idle costs this. */
  holdFrontCost: 0.5,
  /** A keen horse pulls with this chance uncovered, the second covered up, × √(the rider's handling factor). */
  keenUncovered: 0.5,
  keenCovered: 0.08,
  /** Cover: traffic × this for getting cover, × the second for keeping clear; slots wider for clear. */
  coverTraffic: 1.4,
  clearTraffic: 0.5,
  clearSlots: 2,
  /** Waiting for a gap: traffic × this. Coming wide for better ground on soft: lb × sensitivity/3, slots wider. */
  gapTraffic: 1.5,
  softGroundLb: 0.6,
  groundSlots: 2,
  /** An education ride: the running-green chance × this. */
  educationGreen: 0.5,
} as const;

/** The orders the rider actually rides to: the ones given, unless they are ignored. */
export function ridersOrders(r: RunnerSetup, rng: Rng, errorFactor: number): MoreInstructions {
  const given = r.more ?? PLAIN_ORDERS;
  if (given === PLAIN_ORDERS) return given;
  return rng.next() < QUIRK.ignoreOrders * errorFactor ? PLAIN_ORDERS : given;
}

/** What a horse's quirks cost or gain on this ride, in lb, and which of them showed. */
export function quirkEffects(
  r: RunnerSetup,
  setup: RaceSetup,
  orders: MoreInstructions,
  intent: number,
  leadersBefore: number,
): { lb: number; shown: Quirk[] } {
  const quirks = r.true_attributes.quirks ?? [];
  let lb = 0;
  const shown: Quirk[] = [];
  const handling = (r.jockey.horse_handling - 50) / 100;
  for (const q of quirks) {
    switch (q) {
      case "idles":
        if (!orders.hold_front) {
          lb -= intent >= 0.6 ? QUIRK.idlesFront : QUIRK.idlesBehind;
          shown.push(q);
        }
        break;
      case "hates_kickback":
        if (orders.cover === "clear") lb -= QUIRK.kickbackClearCost;
        else if (intent < 0.6) {
          lb -= QUIRK.kickback;
          shown.push(q);
        }
        break;
      case "needs_pace":
        if (leadersBefore === 0) {
          lb -= orders.no_pace === "make" ? QUIRK.noPaceMade : QUIRK.noPace;
          shown.push(q);
        } else if (leadersBefore >= 2) lb += QUIRK.strongPace;
        break;
      case "dominates":
        if (intent >= 1) lb += QUIRK.dominatesFront;
        else {
          lb -= QUIRK.dominatesBehind;
          shown.push(q);
        }
        break;
      case "lazy":
        if (r.effort !== "all_out") {
          lb -= QUIRK.lazy * (1 - Math.max(0, (r.jockey.strength - 50) / 100));
          shown.push(q);
        }
        break;
      case "hangs_left":
      case "hangs_right": {
        const wrong = q === "hangs_left" ? "right" : "left";
        const h = setup.course.handedness;
        const cost = h === wrong ? QUIRK.hangsWrongWay : h === "straight" ? QUIRK.hangsStraight : 0;
        if (cost > 0) {
          lb -= cost * (1 - handling);
          shown.push(q);
        }
        break;
      }
      case "slow_to_stride":
        if (intent >= 1) lb -= QUIRK.slowStrideFront;
        shown.push(q);
        break;
      case "keen":
        break;
    }
  }
  // Holding up a horse that has no need of it costs a little.
  if (orders.hold_front && !quirks.includes("idles")) lb -= QUIRK.holdFrontCost;
  // Better ground wide on a soft day, where the course's ground changes most.
  const going = setup.going;
  if (orders.ground === "wide" && going >= 5)
    lb += (QUIRK.softGroundLb * setup.course.ground_sensitivity) / 3;
  return { lb, shown };
}
