import {
  addDays,
  formatIsoDate,
  type IsoDate,
  isoWeekday,
  parseIsoDate,
  type World,
} from "@stable/sim";
import { seasonStart } from "./format";
import { type UpcomingRunner, upcomingRunners } from "./runners";

/**
 * The entries calendar (DESIGN.md §14 "Entries calendar"): a month grid and
 * our runners by day. Pure.
 */

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export interface Month {
  year: number;
  /** 1–12. */
  month: number;
}

export function monthOf(iso: IsoDate): Month {
  const d = parseIsoDate(iso);
  return { year: d.year, month: d.month };
}

export function shiftMonth(m: Month, by: number): Month {
  const idx = m.year * 12 + (m.month - 1) + by;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export function daysInMonth(m: Month): number {
  const first = formatIsoDate({ year: m.year, month: m.month, day: 1 });
  const next = shiftMonth(m, 1);
  const firstOfNext = formatIsoDate({ year: next.year, month: next.month, day: 1 });
  let n = 0;
  for (let d = first; d < firstOfNext; d = addDays(d, 1)) n++;
  return n;
}

/** The month as weeks of seven, Monday first, with nulls outside the month. */
export function monthGrid(m: Month): Array<Array<IsoDate | null>> {
  const days = daysInMonth(m);
  const first = formatIsoDate({ year: m.year, month: m.month, day: 1 });
  const lead = isoWeekday(first) - 1;
  const cells: Array<IsoDate | null> = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++)
    cells.push(formatIsoDate({ year: m.year, month: m.month, day: d }));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: Array<Array<IsoDate | null>> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export interface CalendarData {
  /** Our runners by day, from the start of the season, soonest first within a day. */
  byDay: Map<IsoDate, UpcomingRunner[]>;
  /** Days with at least one meeting. */
  racingDays: Set<IsoDate>;
}

export function calendarData(world: World): CalendarData {
  const byDay = new Map<IsoDate, UpcomingRunner[]>();
  for (const r of upcomingRunners(world, seasonStart(world))) {
    const list = byDay.get(r.date) ?? [];
    list.push(r);
    byDay.set(r.date, list);
  }
  return { byDay, racingDays: new Set(world.fixtures.map((f) => f.date)) };
}

/** The entries badge for a day: how many of our horses run or ran, or 0. */
export function entriesOn(data: CalendarData, day: IsoDate): number {
  return (data.byDay.get(day) ?? []).filter((r) => r.state.kind !== "balloted").length;
}
