import {
  type BuildUp,
  buildUp,
  type Horse,
  type IsoDate,
  type Race,
  regimeIndex,
  type Track,
  type World,
} from "@stable/sim";

/** A horse of ours aimed at a race (DESIGN.md §6 "Aim at"), with the build-up's verdict. */
export interface AimedRace {
  horse: Horse;
  race: Race;
  track: Track;
  date: IsoDate;
  build: BuildUp;
}

/** Every target of ours still ahead, soonest first. Pure. */
export function aimedRaces(world: World): AimedRace[] {
  const playerId = world.player_stable_id;
  if (playerId === null) return [];
  const index = regimeIndex(world, world.current_date);
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const out: AimedRace[] = [];
  for (const horse of world.horses) {
    if (horse.stable_id !== playerId) continue;
    const target = index.targets.get(horse.id);
    if (!target) continue;
    const race = races.get(target.race_id);
    const track = race ? tracks.get(race.track_id) : undefined;
    const build = buildUp(horse, world, world.current_date, index);
    if (!race || !track || !build) continue;
    out.push({ horse, race, track, date: build.race_date, build });
  }
  return out.sort(
    (a, b) => a.date.localeCompare(b.date) || a.horse.name.localeCompare(b.horse.name),
  );
}
