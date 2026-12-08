import type { Run, World } from "../schema";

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

/**
 * What of a horse's prize money has reached the player's yard: the trainer's percentage
 * of each placing, or the lot less the jockey's share when the horse is the trainer's own.
 */
export function yardEarnings(world: World, horseId: string): number {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const horse = world.horses.find((h) => h.id === horseId);
  if (!stable || !horse) return 0;
  const own = horse.owner_id === stable.trainer_person;
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const rules = new Map(world.jurisdictions.map((j) => [j.code, j.rules]));
  let total = 0;
  for (const run of world.runs) {
    if (run.horse_id !== horseId || run.stable_id !== stable.id) continue;
    const race = races.get(run.race_id);
    const track = tracks.get(run.track_id);
    const r = track ? rules.get(track.jurisdiction) : undefined;
    if (!race || !r) continue;
    const gross = Math.round(race.prize_fund * (r.prize_distribution[run.position - 1] ?? 0));
    if (gross <= 0) continue;
    const jockeyPct = run.position === 1 ? r.jockey_win_pct : r.jockey_place_pct;
    total += own ? Math.round(gross * (1 - jockeyPct)) : Math.round(gross * r.trainer_pct);
  }
  return total;
}

/** The gross prize one run earned, as the form book counts it; 0 when unplaced. */
export function runPrize(world: World, run: Run): number {
  const race = world.races.find((r) => r.id === run.race_id);
  const track = world.tracks.find((t) => t.id === run.track_id);
  const rules = track
    ? world.jurisdictions.find((j) => j.code === track.jurisdiction)?.rules
    : undefined;
  if (!race || !rules) return 0;
  const share = rules.prize_distribution[run.position - 1] ?? 0;
  return share > 0 ? Math.round(race.prize_fund * share) : 0;
}

/** One horse's career prize money, gross. */
export function horseEarnings(world: World, horseId: string): number {
  return earningsByHorse(world).get(horseId) ?? 0;
}

/** One season of a horse's racing: runs, wins, prize money gross and to the player's yard. */
export interface SeasonEarnings {
  year: number;
  runs: number;
  wins: number;
  /** Gross, as the form book counts it. */
  won: number;
  /** What reached the player's yard (the trainer's share, or the lot less the jockey's when ours). */
  net: number;
}

/**
 * A horse's prize money season by season, latest first (7 Dec 2026, the user: the Finance tab
 * by season, "with total too"). The seasons sum to `horseEarnings` and `yardEarnings`.
 */
export function earningsBySeason(world: World, horseId: string): SeasonEarnings[] {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const horse = world.horses.find((h) => h.id === horseId);
  const own = stable !== undefined && horse?.owner_id === stable.trainer_person;
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const rules = new Map(world.jurisdictions.map((j) => [j.code, j.rules]));
  const byYear = new Map<number, SeasonEarnings>();
  for (const run of world.runs) {
    if (run.horse_id !== horseId) continue;
    const year = Number(run.date.slice(0, 4));
    const row = byYear.get(year) ?? { year, runs: 0, wins: 0, won: 0, net: 0 };
    row.runs++;
    if (run.position === 1) row.wins++;
    const race = races.get(run.race_id);
    const track = tracks.get(run.track_id);
    const r = track ? rules.get(track.jurisdiction) : undefined;
    if (race && r) {
      const gross = Math.round(race.prize_fund * (r.prize_distribution[run.position - 1] ?? 0));
      row.won += gross;
      if (gross > 0 && stable && run.stable_id === stable.id) {
        const jockeyPct = run.position === 1 ? r.jockey_win_pct : r.jockey_place_pct;
        row.net += own ? Math.round(gross * (1 - jockeyPct)) : Math.round(gross * r.trainer_pct);
      }
    }
    byYear.set(year, row);
  }
  return [...byYear.values()].sort((a, b) => b.year - a.year);
}
