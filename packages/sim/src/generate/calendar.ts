import type { Rng } from "../rng";
import type {
  Course,
  Fixture,
  IsoDate,
  JurisdictionRules,
  MeetingType,
  PatternPenalties,
  Race,
  RaceTemplate,
  SeasonTemplate,
  Track,
} from "../schema";
import { addDays, daysBetween } from "../time/date";
import { round } from "./util";

/**
 * Instantiate a season template into dated fixtures and races (DESIGN.md §4
 * "Calendar"). Pattern races keep their fixed names; ordinary races get a
 * generic name such as "Class 5 Handicap, 7f".
 */

export interface CalendarOptions {
  /** The calendar year: week 1 of the template is the week of its first Monday in January. */
  year: number;
  /** Fixtures before this date are not made (a new world starts at the turf start). */
  from?: IsoDate;
  rules: JurisdictionRules;
  tracks: readonly Track[];
  /** Default penalty table for races that carry penalties (content wfa.json). */
  default_penalties: PatternPenalties;
  /** Where ids start: a season rolled onto a world continues after its fixtures and races. */
  first_fixture_index?: number;
  first_race_index?: number;
}

/** Race types that carry the default penalty table when the template does not say otherwise. */
const PENALISED_TYPES = new Set<RaceTemplate["race_type"]>(["conditions", "listed", "group"]);

/** The penalties a race instantiated from this template carries. Group 1s never do. */
export function penaltiesFor(
  slot: RaceTemplate,
  defaults: PatternPenalties,
): PatternPenalties | null {
  if (slot.penalties !== undefined) return slot.penalties;
  if (slot.pattern_level === "group1") return null;
  if (!PENALISED_TYPES.has(slot.race_type)) return null;
  // Copy the three figures only: the content table may carry a $comment.
  return {
    group1_win: defaults.group1_win,
    group2_win: defaults.group2_win,
    group3_or_listed_win: defaults.group3_or_listed_win,
  };
}

export interface Calendar {
  fixtures: Fixture[];
  races: Race[];
}

const FIRST_OFF: Record<MeetingType, number> = {
  afternoon: 13 * 60 + 50,
  twilight: 16 * 60,
  evening: 17 * 60 + 30,
};
const RACE_INTERVAL_MIN = 35;

/**
 * The season's weather as wet and dry spells (DESIGN.md §4 "going", 4 Dec 2026): each week
 * is dry, ordinary, wet or very wet, drawn from the month's odds and the week before (a
 * wet week tends to follow a wet week), so soft ground arrives in spells, as it does in
 * Britain, rather than never. Spring and autumn are wetter than high summer.
 */
export const WEATHER = {
  /** Mean rainfall per fixture (mm) by spell; the per-fixture draw adds its own noise. */
  rainMean: { dry: 0.2, ordinary: 1.5, wet: 9, very_wet: 19 } as Record<Spell, number>,
  rainSd: { dry: 0.4, ordinary: 2.5, wet: 5, very_wet: 7 } as Record<Spell, number>,
  /** Odds of a wet week (and, within it, a very wet one) by month, the whole year (brief 6.4). */
  wetByMonth: {
    1: 0.36,
    2: 0.33,
    3: 0.3,
    4: 0.3,
    5: 0.24,
    6: 0.16,
    7: 0.14,
    8: 0.16,
    9: 0.26,
    10: 0.34,
    11: 0.4,
    12: 0.38,
  } as Record<number, number>,
  veryWetShare: 0.3,
  dryByMonth: {
    1: 0.12,
    2: 0.14,
    3: 0.16,
    4: 0.15,
    5: 0.2,
    6: 0.3,
    7: 0.34,
    8: 0.3,
    9: 0.2,
    10: 0.12,
    11: 0.08,
    12: 0.1,
  } as Record<number, number>,
  /** A wet week follows a wet week this often, whatever the month says. */
  persistence: 0.45,
  /** Autumn and winter ground holds the wet: extra mm on top of the spell. */
  autumnMm: { 10: 1.5, 11: 3, 12: 3, 1: 2.5, 2: 2, 3: 1 } as Record<number, number>,
} as const;
type Spell = "dry" | "ordinary" | "wet" | "very_wet";

function weatherSpells(rng: Rng, seasonStart: IsoDate, weeks: number): Spell[] {
  const w = rng.fork("weather-spells");
  const out: Spell[] = [];
  let prev: Spell = "ordinary";
  for (let i = 0; i < weeks + 1; i++) {
    const month = Number(addDays(seasonStart, i * 7).slice(5, 7));
    const wet = WEATHER.wetByMonth[month] ?? 0.2;
    const dry = WEATHER.dryByMonth[month] ?? 0.2;
    const r = w.next();
    let spell: Spell;
    if (prev === "wet" || prev === "very_wet") {
      spell =
        r < WEATHER.persistence
          ? w.next() < WEATHER.veryWetShare
            ? "very_wet"
            : "wet"
          : r < WEATHER.persistence + dry * 0.5
            ? "dry"
            : "ordinary";
    } else if (r < wet) spell = w.next() < WEATHER.veryWetShare ? "very_wet" : "wet";
    else if (r < wet + dry) spell = "dry";
    else spell = "ordinary";
    out.push(spell);
    prev = spell;
  }
  return out;
}

function weatherFor(
  wx: Rng,
  spells: readonly Spell[],
  date: IsoDate,
  seasonStart: IsoDate,
): { rainfall_mm: number; temperature_c: number } {
  const week = Math.max(0, Math.floor(daysBetween(seasonStart, date) / 7));
  const spell = spells[Math.min(week, spells.length - 1)] ?? "ordinary";
  const month = Number(date.slice(5, 7));
  const rain =
    wx.normal(WEATHER.rainMean[spell], WEATHER.rainSd[spell]) + (WEATHER.autumnMm[month] ?? 0);
  const temp =
    month >= 6 && month <= 8
      ? 19
      : month === 5 || month === 9
        ? 15
        : month === 4 || month === 10
          ? 11
          : month === 3 || month === 11
            ? 8
            : 5;
  return {
    rainfall_mm: round(Math.max(0, rain)),
    temperature_c: round(wx.normal(temp - (spell === "wet" || spell === "very_wet" ? 2 : 0), 3)),
  };
}

/**
 * The turf season in the racing year's weeks: the end of March to the first week of November
 * (week 13 since 7 Dec 2026; it was 17, late April, with no trials before the Guineas).
 */
export const TURF_WEEKS = { first: 13, last: 44 } as const;

/** The first Monday of a calendar year: week 1 of the racing year starts here. */
export function firstMonday(year: number): IsoDate {
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const offset = (8 - jan1.getUTCDay()) % 7; // days to the first Monday (0 when 1 January is one)
  return new Date(Date.UTC(year, 0, 1 + offset)).toISOString().slice(0, 10);
}

/**
 * The racing year a date belongs to: from its first Monday in January to the day before the
 * next year's, so week 52's Sunday can fall in early January.
 */
export function racingYearOf(date: IsoDate): number {
  const y = Number(date.slice(0, 4));
  return date >= firstMonday(y) ? y : y - 1;
}

/** The Monday of a calendar week of the racing year. */
export function weekMonday(year: number, week: number): IsoDate {
  return addDays(firstMonday(year), (week - 1) * 7);
}

export function generateCalendar(
  rng: Rng,
  template: SeasonTemplate,
  opts: CalendarOptions,
): Calendar {
  const trackById = new Map(opts.tracks.map((t) => [t.id, t]));

  // Expand (template, week) pairs and sort by date so ids are stable and readable.
  const weekOne = firstMonday(opts.year);
  // A year with 53 Mondays repeats the template's last week, so Christmas is never empty.
  const weeksInYear = Math.round(daysBetween(weekOne, firstMonday(opts.year + 1)) / 7);
  const instances: Array<{ date: IsoDate; ft: SeasonTemplate["fixtures"][number] }> = [];
  for (const ft of template.fixtures) {
    const weeks =
      weeksInYear > template.weeks && ft.weeks.includes(template.weeks)
        ? [...ft.weeks, template.weeks + 1]
        : ft.weeks;
    for (const week of weeks) {
      if (week > weeksInYear) continue;
      const date = addDays(weekOne, (week - 1) * 7 + (ft.weekday - 1));
      if (opts.from && date < opts.from) continue;
      instances.push({ date, ft });
    }
  }
  instances.sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.ft.id < b.ft.id ? -1 : 1,
  );
  const spells = weatherSpells(rng, weekOne, template.weeks);

  const fixtures: Fixture[] = [];
  const races: Race[] = [];
  const decDays = Math.ceil(opts.rules.declaration_close_hours / 24);

  for (const { date, ft } of instances) {
    const track = trackById.get(ft.track_id);
    if (!track)
      throw new Error(`Fixture template ${ft.id} references unknown track ${ft.track_id}`);
    const fixtureId = `fixture_${String((opts.first_fixture_index ?? 0) + fixtures.length + 1).padStart(5, "0")}`;
    const wx = rng.fork(`weather:${ft.id}:${date}`);
    fixtures.push({
      id: fixtureId,
      date,
      track_id: track.id,
      meeting_type: ft.meeting_type,
      going: null,
      weather: weatherFor(wx, spells, date, weekOne),
      abandoned: false,
      ...(ft.meeting_name
        ? {
            meeting_name: ft.meeting_name,
            meeting_character: ft.meeting_character,
            meeting_day: ft.meeting_day,
            meeting_days: ft.meeting_days,
          }
        : {}),
    });

    let offMinutes = FIRST_OFF[ft.meeting_type];
    for (const slot of ft.races) {
      const course = pickCourse(track, slot.distance_f);
      races.push({
        id: `race_${String((opts.first_race_index ?? 0) + races.length + 1).padStart(5, "0")}`,
        fixture_id: fixtureId,
        race_template_id: slot.id,
        name: slot.fixed_name ?? genericRaceName(slot),
        code: slot.code,
        race_type: slot.race_type,
        class: slot.class,
        pattern_level: slot.pattern_level,
        track_id: track.id,
        course_id: course.id,
        distance_f: slot.distance_f,
        prize_fund: slot.base_prize,
        conditions: {
          age: slot.age,
          sex: slot.sex,
          rating_band: slot.rating_band,
          novice_max_wins: slot.novice_max_wins,
          claiming_price: slot.claiming_price,
          base_weight_lb: slot.base_weight_lb ?? null,
          top_weight_lb: slot.top_weight_lb ?? null,
          penalties: penaltiesFor(slot, opts.default_penalties),
        },
        off_time: formatOffTime(offMinutes),
        entries_close_at: addDays(
          date,
          slot.entries_close_weeks ? -7 * slot.entries_close_weeks : -opts.rules.entry_close_days,
        ),
        decs_close_at: addDays(date, -decDays),
        status: "scheduled",
      });
      offMinutes += RACE_INTERVAL_MIN;
    }
  }

  return { fixtures, races };
}

/**
 * The course at a track that offers a distance. Straight courses win ties
 * (Ascot and Doncaster offer 1m on both), so sprints and miles run straight.
 */
export function pickCourse(track: Track, distance_f: number): Course {
  const offering = track.courses.filter((c) => c.distances_f.includes(distance_f));
  const course = offering.find((c) => c.handedness === "straight") ?? offering[0];
  if (!course) {
    throw new Error(`${track.name} has no course over ${distance_f}f`);
  }
  return course;
}

const TYPE_LABEL: Record<RaceTemplate["race_type"], string> = {
  maiden: "Maiden Stakes",
  novice: "Novice Stakes",
  handicap: "Handicap",
  conditions: "Conditions Stakes",
  listed: "Listed Stakes",
  group: "Group Stakes",
  claimer: "Claiming Stakes",
  seller: "Selling Stakes",
  auction: "Auction Stakes",
  median_auction: "Median Auction Stakes",
};

export function genericRaceName(slot: RaceTemplate): string {
  const sex =
    slot.sex === "fillies"
      ? "Fillies' "
      : slot.sex === "fillies_and_mares"
        ? "Fillies' and Mares' "
        : slot.sex === "colts_and_geldings"
          ? "Colts' and Geldings' "
          : "";
  const dist = formatDistance(slot.distance_f);
  // A nursery is the two-year-olds' handicap, and the word says so (3 Dec 2026).
  if (slot.race_type === "handicap" && slot.age === "2yo")
    return `Class ${slot.class} ${sex}Nursery Handicap, ${dist}`;
  // A generated pattern race carries its level, not its class (3 Dec 2026).
  if (slot.pattern_level !== null) {
    const level = PATTERN_LABEL[slot.pattern_level];
    const age2 = slot.age === "2yo" ? "Juvenile " : "";
    return `${level} ${sex}${age2}Stakes, ${dist}`;
  }
  const age = slot.age === "2yo" ? "Two-Year-Old " : "";
  return `Class ${slot.class} ${sex}${age}${TYPE_LABEL[slot.race_type]}, ${dist}`;
}

const PATTERN_LABEL: Record<NonNullable<RaceTemplate["pattern_level"]>, string> = {
  group1: "Group 1",
  group2: "Group 2",
  group3: "Group 3",
  listed: "Listed",
};

/** 5 → "5f", 8 → "1m", 10.5 → "1m2½f", 16 → "2m". */
export function formatDistance(furlongs: number): string {
  const miles = Math.floor(furlongs / 8);
  const rest = furlongs - miles * 8;
  const whole = Math.floor(rest);
  const half = rest - whole >= 0.5 ? "½" : "";
  const f = whole > 0 || half ? `${whole > 0 ? whole : ""}${half}f` : "";
  return miles > 0 ? `${miles}m${f}` : f;
}

function formatOffTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
