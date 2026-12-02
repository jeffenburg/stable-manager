import {
  addDays,
  type Entry,
  type Horse,
  type IsoDate,
  type Race,
  type Track,
  type World,
} from "@stable/sim";

/**
 * Our runners for the Home screen (DESIGN.md §14): every live entry of the
 * player's from today on, with where it stands. Pure.
 */

export type RunnerState =
  | { kind: "entered" }
  | { kind: "declared"; draw: number | null }
  | { kind: "today"; draw: number | null }
  | { kind: "result"; position: number; runners: number }
  | { kind: "balloted" };

export interface UpcomingRunner {
  entry: Entry;
  horse: Horse;
  race: Race;
  track: Track;
  date: IsoDate;
  state: RunnerState;
}

/**
 * The player's entries from `from` on, soonest first. A result stays through the day
 * after the race, since a race left to the tick runs on the following morning.
 */
export function upcomingRunners(
  world: World,
  from: IsoDate = world.current_date,
): UpcomingRunner[] {
  const playerId = world.player_stable_id;
  if (playerId === null) return [];
  const races = new Map(world.races.map((r) => [r.id, r]));
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const resultsFrom = addDays(from, -1);
  const out: UpcomingRunner[] = [];
  for (const entry of world.entries) {
    if (entry.stable_id !== playerId) continue;
    const race = races.get(entry.race_id);
    const fixture = race ? fixtures.get(race.fixture_id) : undefined;
    const track = race ? tracks.get(race.track_id) : undefined;
    const horse = horses.get(entry.horse_id);
    if (!race || !fixture || !track || !horse) continue;
    if (fixture.date < (race.status === "run" ? resultsFrom : from)) continue;
    if (entry.withdrawn_reason !== null && entry.withdrawn_reason !== "balloted out") continue;
    let state: RunnerState;
    if (entry.withdrawn_reason === "balloted out") state = { kind: "balloted" };
    else if (race.status === "run") {
      const run = world.runs.find((r) => r.race_id === race.id && r.horse_id === horse.id);
      state = run
        ? { kind: "result", position: run.position, runners: run.runners }
        : { kind: "entered" };
    } else if (race.status === "declared" && fixture.date <= from) {
      state = { kind: "today", draw: entry.drawn };
    } else if (race.status === "declared") state = { kind: "declared", draw: entry.drawn };
    else state = { kind: "entered" };
    out.push({ entry, horse, race, track, date: fixture.date, state });
  }
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.race.off_time.localeCompare(b.race.off_time) ||
      a.horse.name.localeCompare(b.horse.name),
  );
}

/** "Entered", "Declared · Dr 4", "Runs today", "won", "3rd of 11", "Balloted out". */
export function runnerStateWords(state: RunnerState): string {
  switch (state.kind) {
    case "entered":
      return "Entered";
    case "declared":
      return state.draw === null ? "Declared" : `Declared · Dr ${state.draw}`;
    case "today":
      return "Runs today";
    case "result":
      return state.position === 1 ? "Won" : `${ordinal(state.position)} of ${state.runners}`;
    case "balloted":
      return "Balloted out";
  }
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  const s = n % 10;
  return `${n}${s === 1 ? "st" : s === 2 ? "nd" : s === 3 ? "rd" : "th"}`;
}
