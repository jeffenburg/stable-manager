import { loadWfa, loadYearTemplate } from "../content";
import { generateCalendar, racingYearOf } from "../generate/calendar";
import { createRng } from "../rng";
import type { IsoDate, World } from "../schema";
import { sortById } from "../schema/ordering";

/**
 * The racing year turns (DESIGN.md §4 "The racing year"; brief 6.4, 4 Dec 2026). The next
 * calendar year is instantiated from the template on 1 October, with ids continuing after the
 * world's, so early-closing entries for next year's pattern races can open in the autumn and
 * nothing already in the world moves. On 1 January the year before last is archived: its race
 * logs and entries go, its races, fixtures and form lines stay.
 */

/** The month and day the next year's calendar is made. */
export const ROLL_ON = "10-01";

/** The latest racing year the world has fixtures in (week 52 can end in early January). */
export function latestCalendarYear(world: World): number {
  const last = world.fixtures[world.fixtures.length - 1]?.date ?? world.current_date;
  return racingYearOf(last);
}

/** The last fixture date in the world. */
export function lastFixtureDate(world: World): IsoDate {
  return world.fixtures[world.fixtures.length - 1]?.date ?? world.current_date;
}

/** Add the calendar year after the latest the world has. */
export function rollSeason(world: World): World {
  const jurisdiction = world.jurisdictions[0];
  if (!jurisdiction) return world;
  const year = latestCalendarYear(world) + 1;
  const { fixtures, races } = generateCalendar(
    createRng(`${world.seed}/calendar:${year}`),
    loadYearTemplate(),
    {
      year,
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

/** On 1 October, make next year's calendar if the world does not have it yet. */
export function rollIfDue(world: World, date: IsoDate): World {
  if (date.slice(5) !== ROLL_ON) return world;
  const next = Number(date.slice(0, 4)) + 1;
  return latestCalendarYear(world) >= next ? world : rollSeason(world);
}

/** The races before which logs and entries are archived on `date`: the start of last year. */
export function archiveBefore(date: IsoDate): IsoDate {
  return `${Number(date.slice(0, 4)) - 1}-01-01`;
}

/** The ids of the races whose logs are archived as of `date` (for the app's own log store). */
export function archivedRaceIds(world: World, date: IsoDate = world.current_date): Set<string> {
  const before = archiveBefore(date);
  const fixtureDate = new Map(world.fixtures.map((f) => [f.id, f.date]));
  return new Set(
    world.races.filter((r) => (fixtureDate.get(r.fixture_id) ?? "") < before).map((r) => r.id),
  );
}

/** On 1 January: drop the race logs and entries of races before the start of last year. */
export function archiveIfDue(world: World, date: IsoDate): World {
  if (date.slice(5) !== "01-01") return world;
  const old = archivedRaceIds(world, date);
  if (old.size === 0) return world;
  return {
    ...world,
    race_logs: world.race_logs.filter((l) => !old.has(l.id)),
    entries: world.entries.filter((e) => !old.has(e.race_id)),
  };
}
