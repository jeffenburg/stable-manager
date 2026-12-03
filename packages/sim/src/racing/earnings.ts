import type { World } from "../schema";

/**
 * Career prize money per horse: the gross prize for each placing it has run into, from
 * the race's fund and the jurisdiction's distribution, as the form book counts it (the
 * owner's money before the jockey's and trainer's shares). Pure; one pass over the runs.
 */
export function earningsByHorse(world: World): Map<string, number> {
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const distributions = new Map(
    world.jurisdictions.map((j) => [j.code, j.rules.prize_distribution]),
  );
  const totals = new Map<string, number>();
  for (const run of world.runs) {
    const race = races.get(run.race_id);
    const track = tracks.get(run.track_id);
    if (!race || !track) continue;
    const share = distributions.get(track.jurisdiction)?.[run.position - 1] ?? 0;
    if (share <= 0) continue;
    totals.set(run.horse_id, (totals.get(run.horse_id) ?? 0) + Math.round(race.prize_fund * share));
  }
  return totals;
}

/** One horse's career prize money, gross. */
export function horseEarnings(world: World, horseId: string): number {
  return earningsByHorse(world).get(horseId) ?? 0;
}
