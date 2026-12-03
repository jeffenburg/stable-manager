import { loadSummerSeason, loadWfa } from "../content";
import { generateCalendar } from "../generate/calendar";
import { createRng } from "../rng";
import type { IsoDate, World } from "../schema";
import { sortById } from "../schema/ordering";
import { addDays, daysBetween } from "../time/date";

/**
 * Season roll-over (DESIGN.md §4 "Calendar"): the fixture template is
 * instantiated again one year on, with ids continuing after the world's, so
 * the pattern races keep their slots and nothing already in the world moves.
 * A season is 52 weeks, which keeps the weekdays. v1 does nothing else at
 * roll-over (no retirements, no new intake); those come with the world tick.
 */

export const SEASON_DAYS = 364;

/** The Monday the latest season in the world starts on. */
export function latestSeasonStart(world: World): IsoDate {
  const first = world.fixtures[0]?.date ?? world.current_date;
  const last = world.fixtures[world.fixtures.length - 1]?.date ?? first;
  const seasons = Math.floor(daysBetween(first, last) / SEASON_DAYS);
  return addDays(first, seasons * SEASON_DAYS);
}

/** The last fixture date in the world. */
export function lastFixtureDate(world: World): IsoDate {
  return world.fixtures[world.fixtures.length - 1]?.date ?? world.current_date;
}

export function rollSeason(world: World): World {
  const jurisdiction = world.jurisdictions[0];
  if (!jurisdiction) return world;
  const season_start = addDays(latestSeasonStart(world), SEASON_DAYS);
  const { fixtures, races } = generateCalendar(
    createRng(`${world.seed}/calendar:${season_start}`),
    loadSummerSeason(),
    {
      season_start,
      rules: jurisdiction.rules,
      tracks: world.tracks,
      default_penalties: loadWfa().pattern_penalties_lb,
      first_fixture_index: world.fixtures.length,
      first_race_index: world.races.length,
    },
  );
  return {
    ...world,
    fixtures: sortById([...world.fixtures, ...fixtures]),
    races: sortById([...world.races, ...races]),
  };
}
