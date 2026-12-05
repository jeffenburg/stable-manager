import type { IsoDate, World } from "../schema";

/**
 * The turf season's ends (DESIGN.md §4 "The racing year"): the year's first and last turf
 * meetings, and the winter between. No other imports, so training can read it. Pure.
 */

export const WINTER = {
  /** The winter is looked for from this day of the year; turf ends in early November. */
  from: "10-15",
  /** The last day of the winter: horses turned out come back into work after it. */
  until: "01-31",
} as const;

/** The last turf meeting of a year: the latest fixture with a race on turf. */
export function turfEndDate(world: World, year: number): IsoDate | null {
  const prefix = `${year}-`;
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  let last: IsoDate | null = null;
  for (const race of world.races) {
    const date = fixtures.get(race.fixture_id);
    if (!date?.startsWith(prefix) || (last !== null && date <= last)) continue;
    const course = tracks.get(race.track_id)?.courses.find((c) => c.id === race.course_id);
    if (course?.surface === "turf") last = date;
  }
  return last;
}

/** The winter (DESIGN.md §6 "Turned out"): after the year's last turf meeting, to 31 January. */
export function isWinter(world: World, date: IsoDate): boolean {
  const md = date.slice(5);
  if (md <= WINTER.until) return true;
  if (md < WINTER.from) return false;
  const end = turfEndDate(world, Number(date.slice(0, 4)));
  return end !== null && date > end;
}

/** The first turf meeting of a year: the earliest fixture with a race on turf. */
export function turfStartDate(world: World, year: number): IsoDate | null {
  const prefix = `${year}-`;
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  let first: IsoDate | null = null;
  for (const race of world.races) {
    const date = fixtures.get(race.fixture_id);
    if (!date?.startsWith(prefix) || (first !== null && date >= first)) continue;
    const course = tracks.get(race.track_id)?.courses.find((c) => c.id === race.course_id);
    if (course?.surface === "turf") first = date;
  }
  return first;
}
