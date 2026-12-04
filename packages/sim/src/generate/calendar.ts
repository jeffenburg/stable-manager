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
import { addDays } from "../time/date";
import { round } from "./util";

/**
 * Instantiate a season template into dated fixtures and races (DESIGN.md §4
 * "Calendar"). Pattern races keep their fixed names; ordinary races get a
 * generic name such as "Class 5 Handicap, 7f".
 */

export interface CalendarOptions {
  /** A Monday. Week 1 of the template starts here. */
  season_start: IsoDate;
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

export function generateCalendar(
  rng: Rng,
  template: SeasonTemplate,
  opts: CalendarOptions,
): Calendar {
  const trackById = new Map(opts.tracks.map((t) => [t.id, t]));

  // Expand (template, week) pairs and sort by date so ids are stable and readable.
  const instances: Array<{ date: IsoDate; ft: SeasonTemplate["fixtures"][number] }> = [];
  for (const ft of template.fixtures) {
    for (const week of ft.weeks) {
      if (week > template.weeks) continue;
      const date = addDays(opts.season_start, (week - 1) * 7 + (ft.weekday - 1));
      instances.push({ date, ft });
    }
  }
  instances.sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.ft.id < b.ft.id ? -1 : 1,
  );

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
      weather: {
        rainfall_mm: round(Math.max(0, wx.normal(1.5, 3.5))),
        temperature_c: round(wx.normal(17, 4)),
      },
      abandoned: false,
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
