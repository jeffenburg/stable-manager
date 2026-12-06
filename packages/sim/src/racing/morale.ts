import type { Rng } from "../rng";
import type { Staff, World } from "../schema";
import type { MomentTier } from "./moment";

/**
 * Staff morale moves with the week's weight (DESIGN.md §9, §12; brief 6.3b §6; built 4 Dec
 * 2026): a career day lifts the whole yard, a blow flattens it, an injury to the yard's best
 * horse likewise, and every Monday morale drifts a tenth of the way back to its resting
 * level. It shows in the tone of what the staff write for a few days after. Pure.
 */
export const MORALE = {
  /** The level morale drifts back to, and the weekly share of the gap closed. */
  resting: 70,
  weeklyDrift: 0.1,
  /** Per result of ours, by the moment's tier; blows and injuries take. */
  byTier: { routine: 0, pleased: 2, big_day: 6, career_day: 12 } as Record<MomentTier, number>,
  blow: { 1: -1, 2: -3, 3: -6 } as Record<number, number>,
  bestHorseInjured: -5,
  /** Tone: buoyant at or above, flat at or below. */
  buoyantAt: 82,
  flatAt: 52,
} as const;

export type Mood = "buoyant" | "steady" | "flat";

export function moodOf(morale: number): Mood {
  return morale >= MORALE.buoyantAt ? "buoyant" : morale <= MORALE.flatAt ? "flat" : "steady";
}

function clamp(x: number): number {
  return Math.max(1, Math.min(100, Math.round(x * 10) / 10));
}

/** Shift every member of the player's staff by `delta`. */
export function shiftMorale(world: World, delta: number): World {
  if (delta === 0 || world.player_stable_id === null) return world;
  return {
    ...world,
    people: world.people.map((p) =>
      p.role === "staff" && p.stable_id === world.player_stable_id
        ? { ...p, morale: clamp(p.morale + delta) }
        : p,
    ),
  };
}

/** After a race of ours: the sum of the day's tiers and blows, applied once. */
export function applyResultMorale(
  world: World,
  moments: ReadonlyArray<{ tier: MomentTier; blow: number }>,
): World {
  let delta = 0;
  for (const m of moments) delta += MORALE.byTier[m.tier] + (MORALE.blow[m.blow] ?? 0);
  return shiftMorale(world, delta);
}

/**
 * Monday: morale drifts back toward its resting level: 70, or per person by their wage and the
 * workload when the caller says (staff/contracts.ts `restingMorale`, 5 Dec 2026).
 */
export function moraleWeek(
  world: World,
  resting: (p: Staff) => number = () => MORALE.resting,
): World {
  if (world.player_stable_id === null) return world;
  return {
    ...world,
    people: world.people.map((p) =>
      p.role === "staff" && p.stable_id === world.player_stable_id
        ? { ...p, morale: clamp(p.morale + (resting(p) - p.morale) * MORALE.weeklyDrift) }
        : p,
    ),
  };
}

/** The yard's mood: the mean morale of the player's staff, and the word for it. */
export function yardMood(world: World): { morale: number; mood: Mood } {
  const staff = world.people.filter(
    (p): p is Staff => p.role === "staff" && p.stable_id === world.player_stable_id,
  );
  if (staff.length === 0) return { morale: MORALE.resting, mood: "steady" };
  const morale = staff.reduce((n, p) => n + p.morale, 0) / staff.length;
  return { morale: Math.round(morale), mood: moodOf(morale) };
}

/** A first line in the writer's mood, or nothing when the yard is steady. */
const BUOYANT = [
  "Still smiling from the weekend.",
  "Good mood in the yard this morning; you can hear it from the car park.",
  "Everyone's walking a bit taller this week.",
  "The lads are still talking about it.",
  "Spirits high.",
];
const FLAT = [
  "Quiet yard this morning.",
  "Nobody's saying much after the weekend.",
  "Heads are down a bit, I'll not pretend otherwise.",
  "A flat few days. We'll get over it.",
  "Not the brightest of mornings in the yard.",
];
export function moodLine(morale: number, rng: Rng): string | null {
  const mood = moodOf(morale);
  if (mood === "steady") return null;
  const pool = mood === "buoyant" ? BUOYANT : FLAT;
  return pool[rng.int(0, pool.length - 1)] as string;
}

export const MOOD_WORDS: Record<Mood, string> = {
  buoyant: "buoyant",
  steady: "steady",
  flat: "flat",
};
