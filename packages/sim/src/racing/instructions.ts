import type { Effort, IsoDate, Race, RidePosition, RunningInstruction, World } from "../schema";
import { activeEntries } from "./entries";
import { type RunRaceResult, runRace } from "./results";

/**
 * The player's say over a run (DESIGN.md §7 "Headgear and tactics", §14
 * "Pre-race screen"): instructions on an entry, the races left pending for
 * the player on race day, and starting one of them.
 */

export interface InstructionPatch {
  instructions?: RunningInstruction | null;
  effort?: Effort;
  position?: RidePosition | null;
}

/** The tactics, effort and position on an entry; anything left out is unchanged. */
export function setInstructions(world: World, entryId: string, patch: InstructionPatch): World {
  return {
    ...world,
    entries: world.entries.map((e) =>
      e.id === entryId
        ? {
            ...e,
            instructions: patch.instructions === undefined ? e.instructions : patch.instructions,
            effort: patch.effort ?? e.effort,
            position: patch.position === undefined ? e.position : patch.position,
          }
        : e,
    ),
  };
}

/** Whether the player has a declared runner in the race. */
export function hasPlayerRunner(world: World, raceId: string): boolean {
  if (world.player_stable_id === null) return false;
  return activeEntries(world, raceId).some(
    (e) => e.declared && e.stable_id === world.player_stable_id,
  );
}

/**
 * Declared races with a runner of the player's that have reached their day
 * and not been run: the tick leaves these for the pre-race screen. Off-time
 * order, earliest day first.
 */
export function pendingRaces(world: World, date: IsoDate = world.current_date): Race[] {
  const fixtureDate = new Map(world.fixtures.map((f) => [f.id, f.date]));
  return world.races
    .filter(
      (r) =>
        r.status === "declared" &&
        (fixtureDate.get(r.fixture_id) ?? "") <= date &&
        hasPlayerRunner(world, r.id),
    )
    .sort(
      (a, b) =>
        (fixtureDate.get(a.fixture_id) ?? "").localeCompare(fixtureDate.get(b.fixture_id) ?? "") ||
        a.off_time.localeCompare(b.off_time) ||
        a.id.localeCompare(b.id),
    );
}

/**
 * Start a pending race now: the same seed the tick would use, so a replay is
 * identical, and the same write-back. Null before race day or when the race is not
 * declared.
 */
export function startRace(
  world: World,
  raceId: string,
  date: IsoDate = world.current_date,
): RunRaceResult | null {
  const race = world.races.find((r) => r.id === raceId);
  if (race?.status !== "declared") return null;
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  if (!fixture || fixture.date > date) return null;
  return runRace(world, race, date);
}
