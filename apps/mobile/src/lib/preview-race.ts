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
  seed: string;
}

export function previewRace(
  world: World,
  seed: string,
  /** "group1" for the big-day scene and the parade (the dev screen's test run); any race otherwise. */
  want: "any" | "group1" | "pattern" = "any",
): PreviewRace | null {
  const rng = createRng(`preview:${seed}`);
  const all = world.races.filter((r) => r.status === "scheduled");
  const wanted =
    want === "group1"
      ? all.filter((r) => r.pattern_level === "group1")
      : want === "pattern"
        ? all.filter((r) => r.pattern_level !== null)
        : all;
  const scheduled = wanted.length > 0 ? wanted : all;
  for (let attempt = 0; attempt < 20 && scheduled.length > 0; attempt++) {
    const race = scheduled[rng.fork(`pick:${attempt}`).int(0, scheduled.length - 1)];
    if (!race) break;
    const setup = syntheticField(world, race, rng.fork(`field:${attempt}`));
    if (!setup || setup.runners.length < 6) continue;
    const log = simulateRace(setup, `preview:${seed}/race:${race.id}`);
    const jockeys: Record<string, string> = {};
    for (const r of setup.runners) jockeys[r.horse_id] = r.jockey_id;
    return { raceId: race.id, log, jockeys, seed };
  }
  return null;
}

/** A fresh seed for the next preview; the app may be random, the sim never is. */
export function previewSeed(): string {
  return Math.random().toString(36).slice(2, 8);
}
