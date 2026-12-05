import {
  addDays,
  daysBetween,
  isoWeekday,
  racingYearOf,
  TURF_WEEKS,
  type World,
  weekMonday,
} from "@stable/sim";

/** Display formatting for the app. Pure; no locale APIs (Hermes support varies). */

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** "Tue 23 Jun" */
export function formatShortDate(iso: string): string {
  const day = Number(iso.slice(8, 10));
  const month = Number(iso.slice(5, 7));
  return `${DAYS[isoWeekday(iso) - 1]} ${day} ${MONTHS[month - 1]}`;
}

const MONTH_NAMES = [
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

/** "2026-11" → "November 2026" */
export function formatMonthYear(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month} ${month.slice(0, 4)}`;
}

/** "23 Jun" */
export function formatDayMonth(iso: string): string {
  const day = Number(iso.slice(8, 10));
  const month = Number(iso.slice(5, 7));
  return `${day} ${MONTHS[month - 1]}`;
}

/**
 * The Monday the turf season started (DESIGN.md §4 "The racing year"): this racing year's turf
 * start, or last year's while the date is before it.
 */
export function seasonStart(world: World): string {
  const year = racingYearOf(world.current_date);
  const thisYear = weekMonday(year, TURF_WEEKS.first);
  return world.current_date >= thisYear ? thisYear : weekMonday(year - 1, TURF_WEEKS.first);
}

/** 1-based week of the turf season, or null in the all-weather winter. */
export function seasonWeek(world: World): number | null {
  const week = Math.floor(daysBetween(seasonStart(world), world.current_date) / 7) + 1;
  return week > TURF_WEEKS.last - TURF_WEEKS.first + 1 ? null : week;
}

/** The first Monday of the world's career, for anything counted from the very start. */
export function careerStart(world: World): string {
  const first = world.fixtures[0]?.date ?? world.current_date;
  return addDays(first, -(isoWeekday(first) - 1));
}

/** "£41,250" */
export function formatMoney(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const whole = Math.round(Math.abs(amount))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}£${whole}`;
}

/** "£6.8k", "£24k", "£1.2m" for headline strips. */
export function formatMoneyCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}£${trim(abs / 1_000_000)}m`;
  if (abs >= 10_000) return `${sign}£${Math.round(abs / 1000)}k`;
  if (abs >= 1_000) return `${sign}£${trim(abs / 1000)}k`;
  return `${sign}£${Math.round(abs)}`;
}

function trim(n: number): string {
  return n.toFixed(1).replace(/\.0$/, "");
}

/** "J. Carver" */
export function formatPersonShort(first: string, last: string): string {
  return `${first.charAt(0)}. ${last}`;
}

/**
 * The all-weather winter's countdown to the turf (DESIGN.md §14 "Home in winter"; 5 Dec 2026):
 * the next turf start's Monday and the days to it; null while the turf is on.
 */
export function turfCountdown(world: World): { start: string; days: number } | null {
  if (seasonWeek(world) !== null) return null;
  const year = Number(world.current_date.slice(0, 4));
  const thisYear = weekMonday(year, TURF_WEEKS.first);
  const start = world.current_date < thisYear ? thisYear : weekMonday(year + 1, TURF_WEEKS.first);
  return { start, days: daysBetween(world.current_date, start) };
}

/** "Turf season · 18 weeks", "· next week", "· 4 days". */
export function turfCountdownLine(c: { days: number }): string {
  if (c.days <= 1) return "Turf season · tomorrow";
  if (c.days < 7) return `Turf season · ${c.days} days`;
  const weeks = Math.round(c.days / 7);
  return `Turf season · ${weeks === 1 ? "next week" : `${weeks} weeks`}`;
}
