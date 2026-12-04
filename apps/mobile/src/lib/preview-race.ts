import { createRng, type RaceLog, simulateRace, syntheticField, type World } from "@stable/sim";

/**
 * A race for looking at, not for the career (DESIGN.md §8 "Presentation", dev screen):
 * a random scheduled race run on a synthetic field, with the jockey each runner carried
 * so the result reads like a real one. Nothing here touches the World. Pure for a seed.
 */
export interface PreviewRace {
  raceId: string;
  log: RaceLog;
  /** horse id → jockey person id. */
  jockeys: Record<string, string>;
  /** A runner the live screen treats as ours, so our marker and lines can be checked (4 Dec 2026). */
  ours: string | null;
  /** horse id → stall, so the live screen can show the draw after each name. */
  draws: Record<string, number>;
  seed: string;
}

export function previewRace(
  world: World,
  seed: string,
  /** "group1" for the big-day scene (the dev screen's test run); any race otherwise. */
  want: "any" | "group1" | "pattern" = "any",
  /** Mark one runner, drawn from the field, as ours. */
  withOurs = false,
  /** Narrow the race to a track (by name prefix) and trip, and ask for a field size (the dev screen's Chester 5f test, 4 Dec 2026). */
  pick: { track?: string; distance_f?: number; size?: number } = {},
): PreviewRace | null {
  const rng = createRng(`preview:${seed}`);
  const all = world.races.filter((r) => r.status === "scheduled");
  const byWant =
    want === "group1"
      ? all.filter((r) => r.pattern_level === "group1")
      : want === "pattern"
        ? all.filter((r) => r.pattern_level !== null)
        : all;
  const trackIds = new Set(
    pick.track
      ? world.tracks.filter((t) => t.name.startsWith(pick.track as string)).map((t) => t.id)
      : [],
  );
  const atTrack = pick.track ? byWant.filter((r) => trackIds.has(r.track_id)) : byWant;
  const atTrip =
    pick.distance_f !== undefined
      ? atTrack.filter((r) => r.distance_f === pick.distance_f)
      : atTrack;
  // Fall back a step at a time: the trip at the track, then the track, then anything.
  const scheduled =
    atTrip.length > 0 ? atTrip : atTrack.length > 0 ? atTrack : byWant.length > 0 ? byWant : all;
  const options = pick.size !== undefined ? { size: pick.size } : {};
  for (let attempt = 0; attempt < 20 && scheduled.length > 0; attempt++) {
    const race = scheduled[rng.fork(`pick:${attempt}`).int(0, scheduled.length - 1)];
    if (!race) break;
    const setup = syntheticField(world, race, rng.fork(`field:${attempt}`), options);
    if (!setup || setup.runners.length < 6) continue;
    const log = simulateRace(setup, `preview:${seed}/race:${race.id}`);
    const jockeys: Record<string, string> = {};
    const draws: Record<string, number> = {};
    for (const r of setup.runners) {
      jockeys[r.horse_id] = r.jockey_id;
      draws[r.horse_id] = r.draw;
    }
    const ours = withOurs
      ? (log.runners[rng.fork(`ours:${attempt}`).int(0, log.runners.length - 1)] ?? null)
      : null;
    return { raceId: race.id, log, jockeys, ours, draws, seed };
  }
  return null;
}

/** A fresh seed for the next preview; the app may be random, the sim never is. */
export function previewSeed(): string {
  return Math.random().toString(36).slice(2, 8);
}
