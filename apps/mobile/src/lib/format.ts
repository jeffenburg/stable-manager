import { addDays, daysBetween, isoWeekday, type World } from "@stable/sim";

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

/** "23 Jun" */
export function formatDayMonth(iso: string): string {
  const day = Number(iso.slice(8, 10));
  const month = Number(iso.slice(5, 7));
  return `${day} ${MONTHS[month - 1]}`;
}

/** The Monday that starts the season: the week of the first fixture. */
export function seasonStart(world: World): string {
  const first = world.fixtures[0]?.date ?? world.current_date;
  return addDays(first, -(isoWeekday(first) - 1));
}

/** 1-based week of the season for the current date. */
export function seasonWeek(world: World): number {
  return Math.floor(daysBetween(seasonStart(world), world.current_date) / 7) + 1;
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
