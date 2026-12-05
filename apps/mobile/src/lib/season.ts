import {
  addDays,
  daysBetween,
  type Fixture,
  type Horse,
  type IsoDate,
  OCTOBER,
  type Race,
  reviewOf,
  saleDays,
  saleName,
  type Track,
  turfEndDate,
  turfStartDate,
  type World,
} from "@stable/sim";
import { type UpcomingRace, upcomingRaces } from "./races";
import { runnerStateWords, upcomingRunners } from "./runners";
import { aimedRaces } from "./targets";

/**
 * The season (DESIGN.md §14 "Season" and "My entries"; reworked 4 Dec 2026): the named
 * meetings still to come, the season's races by prize, and our entries and targets with the
 * days to go. Pure.
 */

const MONTHS = [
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
];

/** The season's races still to come, richest first; the finder's filters apply to it. */
export function bigRaces(
  world: World,
  horses: Parameters<typeof upcomingRaces>[2],
): UpcomingRace[] {
  return [...upcomingRaces(world, world.current_date, horses)].sort(
    (a, b) =>
      b.race.prize_fund - a.race.prize_fund ||
      a.date.localeCompare(b.date) ||
      a.race.id.localeCompare(b.race.id),
  );
}

/** A named meeting still to come, as one row of the Season view (DESIGN.md §14; reworked 4 Dec 2026). */
export interface MeetingRow {
  key: string;
  name: string;
  character: string | null;
  track: Track;
  first: IsoDate;
  last: IsoDate;
  days: { fixture: Fixture; day: number; races: number }[];
  topPrize: number;
  /** The meeting's pattern races, richest first, with their dates. */
  big: { race: Race; date: IsoDate }[];
  /** Our entries at the meeting. */
  ours: number;
  /** Our horses aimed at one of its races and not yet entered (DESIGN.md §14, 5 Dec 2026). */
  aimed: number;
  /** "2026-06": the month it starts in, for the headers. */
  month: string;
}

/** The named meetings whose last day is today or later, soonest first. Pure. */
export function bigMeetings(world: World): MeetingRow[] {
  const today = world.current_date;
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const racesByFixture = new Map<string, Race[]>();
  for (const r of world.races)
    racesByFixture.set(r.fixture_id, [...(racesByFixture.get(r.fixture_id) ?? []), r]);
  const aimedByRace = new Map<string, number>();
  for (const h of world.horses) {
    const target = h.stable_id === world.player_stable_id ? h.state.plan?.target_race_id : null;
    if (!target) continue;
    const entered = world.entries.some(
      (e) => e.horse_id === h.id && e.race_id === target && e.withdrawn_reason === null,
    );
    if (!entered) aimedByRace.set(target, (aimedByRace.get(target) ?? 0) + 1);
  }
  const ourByRace = new Map<string, number>();
  for (const e of world.entries) {
    if (e.stable_id !== world.player_stable_id || e.withdrawn_reason !== null) continue;
    ourByRace.set(e.race_id, (ourByRace.get(e.race_id) ?? 0) + 1);
  }
  const groups = new Map<string, Fixture[]>();
  for (const f of world.fixtures) {
    if (!f.meeting_name) continue;
    // By year too: from 1 October next year's meeting of the same name is in the calendar.
    const key = `${f.date.slice(0, 4)}/${f.track_id}/${f.meeting_name}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const rows: MeetingRow[] = [];
  for (const [key, fixtures] of groups) {
    fixtures.sort((a, b) => a.date.localeCompare(b.date));
    const first = fixtures[0];
    const last = fixtures[fixtures.length - 1];
    const track = tracks.get(first?.track_id ?? "");
    if (!first || !last || !track || last.date < today) continue;
    const races = fixtures.flatMap((f) =>
      (racesByFixture.get(f.id) ?? []).map((race) => ({ race, date: f.date })),
    );
    rows.push({
      key,
      name: first.meeting_name as string,
      character: first.meeting_character ?? null,
      track,
      first: first.date,
      last: last.date,
      days: fixtures.map((f) => ({
        fixture: f,
        day: f.meeting_day ?? 1,
        races: racesByFixture.get(f.id)?.length ?? 0,
      })),
      topPrize: Math.max(0, ...races.map((x) => x.race.prize_fund)),
      big: races
        .filter((x) => x.race.pattern_level !== null)
        .sort(
          (a, b) => b.race.prize_fund - a.race.prize_fund || a.race.id.localeCompare(b.race.id),
        ),
      ours: races.reduce((n, x) => n + (ourByRace.get(x.race.id) ?? 0), 0),
      aimed: races.reduce((n, x) => n + (aimedByRace.get(x.race.id) ?? 0), 0),
      month: first.date.slice(0, 7),
    });
  }
  return rows.sort((a, b) => a.first.localeCompare(b.first) || a.key.localeCompare(b.key));
}

/**
 * The year's other dates on the Season view (DESIGN.md §14 "Brief 6.4 screens"; 5 Dec 2026):
 * the turf's first and last days, the October sale, the turf review and the year end, this
 * year's still to come and next year's once its calendar is out.
 */
export interface SeasonMarker {
  key: string;
  kind: "turf_start" | "sale" | "review" | "year_end";
  date: IsoDate;
  /** The last day, for a marker over several days (the sale). */
  last: IsoDate;
  title: string;
  subtitle: string;
  /** Where a tap goes, if anywhere. */
  href: string | null;
  month: string;
}

export function seasonMarkers(world: World): SeasonMarker[] {
  const today = world.current_date;
  const year = Number(today.slice(0, 4));
  const lastFixture = world.fixtures.reduce((m, f) => (f.date > m ? f.date : m), today);
  const out: SeasonMarker[] = [];
  for (const y of [year, year + 1]) {
    if (`${y}-01-01` > lastFixture) continue;
    const start = turfStartDate(world, y);
    if (start && start >= today)
      out.push({
        key: `${y}/turf_start`,
        kind: "turf_start",
        date: start,
        last: start,
        title: "The turf season starts",
        subtitle: "The first turf meeting of the year",
        href: null,
        month: start.slice(0, 7),
      });
    const sale = saleDays(y);
    const saleFirst = sale[0] as IsoDate;
    const saleLast = sale[sale.length - 1] as IsoDate;
    if (saleLast >= today)
      out.push({
        key: `${y}/sale`,
        kind: "sale",
        date: saleFirst,
        last: saleLast,
        title: saleName(),
        subtitle: `Newmarket · catalogue out 15 September`,
        href: today >= `${y}-${OCTOBER.catalogueOn}` && y === year ? "/sale" : null,
        month: saleFirst.slice(0, 7),
      });
    const end = turfEndDate(world, y);
    const review = reviewOf(world, y);
    if (end && (review || addDays(end, 1) >= today)) {
      const date = review?.date ?? addDays(end, 1);
      out.push({
        key: `${y}/review`,
        kind: "review",
        date,
        last: date,
        title: `The ${y} season review`,
        subtitle: review ? "Done · open the review" : "The day after the last turf meeting",
        href: review ? `/review/${y}` : null,
        month: date.slice(0, 7),
      });
    }
    const yearEnd = `${y}-12-31`;
    if (yearEnd >= today && yearEnd <= lastFixture)
      out.push({
        key: `${y}/year_end`,
        kind: "year_end",
        date: yearEnd,
        last: yearEnd,
        title: "Year end",
        subtitle: "The office's note on the year; every horse a year older tomorrow",
        href: null,
        month: yearEnd.slice(0, 7),
      });
  }
  // A review already had this year stays only while its month is on.
  return out
    .filter((m) => m.kind !== "review" || m.date.slice(0, 7) >= today.slice(0, 7))
    .sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

/** "June 2026" for a "2026-06" key. */
export function monthLabel(key: string): string {
  return `${MONTHS[Number(key.slice(5, 7)) - 1] ?? ""} ${key.slice(0, 4)}`;
}

/** One line of My entries: an entry or a target, with the days to go. */
export interface AheadRow {
  key: string;
  kind: "entry" | "aim";
  horse: Horse;
  race: Race;
  track: Track;
  date: IsoDate;
  /** Days from today; 0 is today. */
  days: number;
  /** Where an entry stands: "Entered", "Declared · Dr 4", "Balloted out". */
  status: string;
  /** Runs today (the pre-race screen is the way in). */
  today: boolean;
  /** Once run: the placing. Only with `withResults`. */
  result: { position: number; runners: number } | null;
}

/**
 * Our entries and targets from today on, soonest first, with the days to go (DESIGN.md §14
 * "My entries"; a list since 4 Dec 2026, replacing the month calendar). A target the horse is
 * already entered for shows once, as the entry. Pure.
 */
export function entriesAhead(world: World, opts: { withResults?: boolean } = {}): AheadRow[] {
  const today = world.current_date;
  const rows: AheadRow[] = [];
  const seen = new Set<string>();
  for (const r of upcomingRunners(world, today)) {
    const ran = r.state.kind === "result";
    if (ran && !opts.withResults) continue;
    if (!ran && r.date < today) continue;
    seen.add(`${r.horse.id}/${r.race.id}`);
    rows.push({
      key: r.entry.id,
      kind: "entry",
      horse: r.horse,
      race: r.race,
      track: r.track,
      date: r.date,
      days: daysBetween(today, r.date),
      status: ran ? "" : runnerStateWords(r.state),
      today: r.state.kind === "today",
      result:
        r.state.kind === "result" ? { position: r.state.position, runners: r.state.runners } : null,
    });
  }
  for (const a of aimedRaces(world)) {
    if (a.date < today || seen.has(`${a.horse.id}/${a.race.id}`)) continue;
    rows.push({
      key: `aim/${a.horse.id}/${a.race.id}`,
      kind: "aim",
      horse: a.horse,
      race: a.race,
      track: a.track,
      date: a.date,
      days: daysBetween(today, a.date),
      status: "Aimed at",
      today: false,
      result: null,
    });
  }
  return rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.race.off_time.localeCompare(b.race.off_time) ||
      a.key.localeCompare(b.key),
  );
}
