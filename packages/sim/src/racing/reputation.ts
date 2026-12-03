import type { PatternLevel, Race, Run, World } from "../schema";

/**
 * Reputation and value from results (DESIGN.md §9, §11; built 3 Dec 2026). A win in a
 * pattern race is what a yard is known for and what a horse is worth: the winner's stable
 * gains reputation by the level, a placed horse's stable a share of it, and the horse's
 * value rises by the level. Ordinary wins count for a little. Every week reputation
 * drifts one per cent of the way back toward the middle, so a yard has to keep winning
 * to stay where it is.
 */
export const REPUTATION = {
  win: { group1: 4, group2: 2.5, group3: 1.5, listed: 1 } as Record<PatternLevel, number>,
  /** A handicap or other win by class, when not a pattern race. */
  winByClass: { 1: 0.8, 2: 0.5, 3: 0.3 } as Record<number, number>,
  otherWin: 0.1,
  /** Second or third in a pattern race earns this share of the win's reputation. */
  placeShare: 0.35,
  /** Weekly drift toward the middle (50), as a share of the distance. */
  weeklyDrift: 0.01,
  middle: 50,
  value: {
    pattern: { group1: 0.6, group2: 0.4, group3: 0.25, listed: 0.15 } as Record<
      PatternLevel,
      number
    >,
    otherWin: 0.05,
    patternPlace: 0.08,
  },
} as const;

/** The reputation a win in this race is worth. */
export function winReputation(race: Race): number {
  if (race.pattern_level) return REPUTATION.win[race.pattern_level];
  return REPUTATION.winByClass[race.class] ?? REPUTATION.otherWin;
}

/** How much a horse's value grows for finishing `position` in this race; 0 when nothing. */
export function valueGrowth(race: Race, position: number): number {
  if (position === 1) {
    return race.pattern_level
      ? REPUTATION.value.pattern[race.pattern_level]
      : REPUTATION.value.otherWin;
  }
  if (race.pattern_level && position <= 3) return REPUTATION.value.patternPlace;
  return 0;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** After a race: the stables' reputation and the horses' value for its runs. */
export function applyResultReputation(world: World, race: Race, runs: readonly Run[]): World {
  const repDelta = new Map<string, number>();
  const valueFactor = new Map<string, number>();
  for (const run of runs) {
    let rep = 0;
    if (run.position === 1) rep = winReputation(race);
    else if (race.pattern_level && run.position <= 3)
      rep = winReputation(race) * REPUTATION.placeShare;
    if (rep > 0) repDelta.set(run.stable_id, (repDelta.get(run.stable_id) ?? 0) + rep);
    const growth = valueGrowth(race, run.position);
    if (growth > 0) valueFactor.set(run.horse_id, 1 + growth);
  }
  if (repDelta.size === 0 && valueFactor.size === 0) return world;
  return {
    ...world,
    stables: repDelta.size
      ? world.stables.map((s) => {
          const d = repDelta.get(s.id);
          return d
            ? { ...s, reputation: clamp(Math.round((s.reputation + d) * 10) / 10, 1, 100) }
            : s;
        })
      : world.stables,
    horses: valueFactor.size
      ? world.horses.map((h) => {
          const f = valueFactor.get(h.id);
          return f ? { ...h, value: Math.round((h.value * f) / 100) * 100 } : h;
        })
      : world.horses,
  };
}

/** The weekly drift of every stable's reputation toward the middle. */
export function reputationWeek(world: World): World {
  return {
    ...world,
    stables: world.stables.map((s) => ({
      ...s,
      reputation:
        Math.round(
          (s.reputation + (REPUTATION.middle - s.reputation) * REPUTATION.weeklyDrift) * 10,
        ) / 10,
    })),
  };
}
