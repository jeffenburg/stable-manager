import type { IsoDate } from "../schema";

/**
 * Pure calendar arithmetic on "YYYY-MM-DD" strings. No Date objects, no time
 * zones, no locale: the game clock is a civil date and nothing else.
 * Algorithms from Howard Hinnant's "chrono-compatible low-level date algorithms".
 */

export interface CivilDate {
  year: number;
  month: number;
  day: number;
}

export function parseIsoDate(iso: IsoDate): CivilDate {
  // "YYYY-MM-DD" by character: this runs in the tick's hot loops.
  if (iso.length === 10 && iso.charCodeAt(4) === 45 && iso.charCodeAt(7) === 45) {
    let year = 0;
    let month = 0;
    let day = 0;
    let ok = true;
    for (let i = 0; i < 10; i++) {
      if (i === 4 || i === 7) continue;
      const d = iso.charCodeAt(i) - 48;
      if (d < 0 || d > 9) {
        ok = false;
        break;
      }
      if (i < 4) year = year * 10 + d;
      else if (i < 7) month = month * 10 + d;
      else day = day * 10 + d;
    }
    if (ok) return { year, month, day };
  }
  throw new RangeError(`Not an ISO date: ${iso}`);
}

/** Days since 1970-01-01, for comparing many dates without re-parsing. */
export function dayNumber(iso: IsoDate): number {
  return daysFromCivil(parseIsoDate(iso));
}

export function formatIsoDate(d: CivilDate): IsoDate {
  const mm = String(d.month).padStart(2, "0");
  const dd = String(d.day).padStart(2, "0");
  return `${d.year}-${mm}-${dd}`;
}

/** Days since 1970-01-01 (negative before). */
export function daysFromCivil({ year, month, day }: CivilDate): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function civilFromDays(z0: number): CivilDate {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: month <= 2 ? y + 1 : y, month, day };
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  return formatIsoDate(civilFromDays(daysFromCivil(parseIsoDate(iso)) + days));
}

/** Signed number of days from `a` to `b`. */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return daysFromCivil(parseIsoDate(b)) - daysFromCivil(parseIsoDate(a));
}

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(iso: IsoDate): number {
  const days = daysFromCivil(parseIsoDate(iso));
  // 1970-01-01 was a Thursday (ISO 4).
  return ((((days + 3) % 7) + 7) % 7) + 1;
}

export function compareIsoDates(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Age in years from foaling, fractional: what development reads (DESIGN.md §5 "Ageing"), so a
 * horse's curve has no step on 1 January the way the racing age does.
 */
export function yearsOld(dob: IsoDate, onDate: IsoDate): number {
  return daysBetween(dob, onDate) / 365.25;
}

/**
 * Racing age: flat horses age on 1 January, so it is the difference in
 * calendar years between the date of birth and the date in question.
 */
export function racingAge(dob: IsoDate, onDate: IsoDate): number {
  return Number(onDate.slice(0, 4)) - Number(dob.slice(0, 4));
}
