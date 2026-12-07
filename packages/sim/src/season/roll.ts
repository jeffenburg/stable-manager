import { loadWfa, loadYearTemplate } from "../content";
import { generateCalendar, racingYearOf, TURF_WEEKS, weekMonday } from "../generate/calendar";
import { createRng } from "../rng";
import type { IsoDate, World } from "../schema";
import { sortById } from "../schema/ordering";
import { addDays } from "../time/date";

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

/**
 * The spring turf in a save made before it existed (7 Dec 2026). The turf used to start in week
 * 17 (late April), so a world whose next year was instantiated before then has no turf and no
 * Classic trials from late March; the user's career was in January with a G1 filly and nothing
 * to run her in before May. For each calendar year the world holds, when its spring weeks
 * (13 to 16) have no turf meeting and are still at least a week away, their turf meetings from
 * the current template are added: ids after the world's, every other fixture and race left
 * alone. Idempotent: once a year has spring turf it is never touched again. Pure.
 */
export function addSpringTurf(world: World): World {
  const jurisdiction = world.jurisdictions[0];
  if (!jurisdiction) return world;
  const from = addDays(world.current_date, 7);
  const turfTrack = new Set(
    world.tracks.filter((t) => t.courses.every((c) => c.surface === "turf")).map((t) => t.id),
  );
  let w = world;
  for (let year = racingYearOf(world.current_date); year <= latestCalendarYear(world); year++) {
    const start = weekMonday(year, TURF_WEEKS.first);
    const end = weekMonday(year, SPRING_UNTIL_WEEK);
    if (end <= from) continue;
    const inWindow = (date: IsoDate) => date >= start && date < end && date >= from;
    if (w.fixtures.some((f) => f.date >= start && f.date < end && turfTrack.has(f.track_id)))
      continue;
    const taken = new Set(w.fixtures.map((f) => `${f.track_id}/${f.date}`));
    const made = generateCalendar(
      createRng(`${w.seed}/calendar-spring:${year}`),
      loadYearTemplate(),
      {
        year,
        // The later of the two (ISO dates sort as strings).
        from: [from, start].sort()[1] ?? start,
        rules: jurisdiction.rules,
        tracks: w.tracks,
        default_penalties: loadWfa().pattern_penalties_lb,
      },
    );
    const fixtures = made.fixtures.filter(
      (f) => inWindow(f.date) && turfTrack.has(f.track_id) && !taken.has(`${f.track_id}/${f.date}`),
    );
    if (fixtures.length === 0) continue;
    // Renumber after the world's own: fixtures in date order, their races in card order.
    const fixtureId = new Map<string, string>();
    fixtures.forEach((f, i) => {
      fixtureId.set(f.id, `fixture_${String(maxIndex(w.fixtures) + i + 1).padStart(5, "0")}`);
    });
    const raceBase = maxIndex(w.races);
    const races = made.races
      .filter((r) => fixtureId.has(r.fixture_id))
      .map((r, i) => ({
        ...r,
        id: `race_${String(raceBase + i + 1).padStart(5, "0")}`,
        fixture_id: fixtureId.get(r.fixture_id) as string,
      }));
    w = {
      ...w,
      fixtures: sortById([
        ...w.fixtures,
        ...fixtures.map((f) => ({ ...f, id: fixtureId.get(f.id) as string })),
      ]),
      races: sortById([...w.races, ...races]),
    };
  }
  return w;
}

/** The week the turf began before 7 Dec 2026: the spring added to older saves runs up to it. */
const SPRING_UNTIL_WEEK = 17;

/** The highest numeric suffix of `prefix_00042`-style ids (0 when none). */
function maxIndex(items: readonly { id: string }[]): number {
  let max = 0;
  for (const { id } of items) {
    const n = Number(id.slice(id.lastIndexOf("_") + 1));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max;
}
