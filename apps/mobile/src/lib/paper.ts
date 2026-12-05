import {
  addDays,
  dayNumber,
  forecastGoing,
  formatDistance,
  formatOdds,
  type IsoDate,
  type Race,
  type Run,
  type Track,
  type World,
} from "@stable/sim";
import { careerStart, formatPersonShort } from "./format";
import { raceTitle } from "./races";

/**
 * The paper's data (DESIGN.md §12 "The paper", §14 "News"; built 4 Dec 2026, brief 6.3b
 * §7): the masthead's dateline, issue number and going, and the Results section, the day's
 * results by meeting, as racing people read them first. Pure projections of the world.
 */

export interface PaperResultRow {
  race: Race;
  title: string;
  distance: string;
  winner: string;
  /** The winning margin to the second, in lengths. */
  margin: number;
  /** The winner's starting price as the ladder writes it ("7/2"); empty before the market existed. */
  sp: string;
  jockey: string;
  runners: number;
  /** Our runners' placings in this race, in finishing order. */
  ours: { name: string; position: number }[];
}

export interface PaperMeeting {
  track: Track;
  going: string;
  rows: PaperResultRow[];
}

/** The issue number: the paper has been printing a long time, and prints daily. */
export function issueNumber(world: World, date: IsoDate = world.current_date): number {
  return 1200 + (dayNumber(date) - dayNumber(careerStart(world)));
}

/** The last day on or before `date` that had racing, or null before the first. */
export function lastRacingDay(world: World, date: IsoDate = world.current_date): IsoDate | null {
  let best: IsoDate | null = null;
  for (const r of world.runs) if (r.date <= date && (best === null || r.date > best)) best = r.date;
  return best;
}

/** The racing days before `date`, newest first, for the archive. */
export function racingDaysBefore(world: World, date: IsoDate, limit = 7): IsoDate[] {
  const days = new Set<IsoDate>();
  for (const r of world.runs) if (r.date < date) days.add(r.date);
  return [...days].sort((a, b) => b.localeCompare(a)).slice(0, limit);
}

/** The day's results by meeting, in off-time order within a meeting. */
export function paperResults(world: World, date: IsoDate): PaperMeeting[] {
  const runsByRace = new Map<string, Run[]>();
  for (const r of world.runs) {
    if (r.date !== date) continue;
    runsByRace.set(r.race_id, [...(runsByRace.get(r.race_id) ?? []), r]);
  }
  if (runsByRace.size === 0) return [];
  const races = new Map(world.races.map((r) => [r.id, r]));
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const horses = new Map(world.horses.map((h) => [h.id, h.name]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  const terms = world.jurisdictions[0]?.going_terms;
  const byTrack = new Map<string, PaperMeeting>();
  for (const [raceId, runs] of runsByRace) {
    const race = races.get(raceId);
    const track = race ? tracks.get(race.track_id) : undefined;
    const fixture = race ? fixtures.get(race.fixture_id) : undefined;
    if (!race || !track || !fixture) continue;
    const sorted = [...runs].sort((a, b) => a.position - b.position);
    const first = sorted[0];
    if (!first) continue;
    const jockey = people.get(first.jockey_person);
    const row: PaperResultRow = {
      race,
      title: raceTitle(race),
      distance: formatDistance(race.distance_f),
      winner: horses.get(first.horse_id) ?? "—",
      margin: sorted[1]?.lengths_behind ?? 0,
      sp: first.sp ? formatOdds(first.sp) : "",
      jockey: jockey ? formatPersonShort(jockey.first_name, jockey.last_name) : "",
      runners: sorted.length,
      ours: sorted
        .filter((r) => r.stable_id === world.player_stable_id)
        .map((r) => ({ name: horses.get(r.horse_id) ?? "—", position: r.position })),
    };
    const surface = track.courses[0]?.surface === "turf" ? "turf" : "aw";
    const goingIndex = fixture.going ?? forecastGoing(track, fixture);
    const going = terms?.[surface]?.[goingIndex - 1] ?? "Good";
    const meeting = byTrack.get(track.id) ?? { track, going, rows: [] };
    meeting.rows.push(row);
    byTrack.set(track.id, meeting);
  }
  for (const m of byTrack.values())
    m.rows.sort((a, b) => a.race.off_time.localeCompare(b.race.off_time));
  return [...byTrack.values()].sort((a, b) => b.track.prestige - a.track.prestige);
}

/** Today's going for the masthead: the going at the day's best meeting, else the forecast. */
export function mastheadGoing(world: World, date: IsoDate = world.current_date): string {
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const terms = world.jurisdictions[0]?.going_terms;
  const today = world.fixtures
    .filter((f) => f.date === date)
    .map((f) => ({ f, t: tracks.get(f.track_id) }))
    .filter((x): x is { f: (typeof x)["f"]; t: Track } => x.t !== undefined)
    .sort((a, b) => b.t.prestige - a.t.prestige);
  const best = today[0];
  if (!best) return "No racing";
  const surface = best.t.courses[0]?.surface === "turf" ? "turf" : "aw";
  const g = best.f.going ?? forecastGoing(best.t, best.f);
  return terms?.[surface]?.[g - 1] ?? "Good";
}

/** "Saturday 6 June". */
export function paperDateline(date: IsoDate): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  const rest = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  return `${day} ${rest}`;
}

export function yesterday(date: IsoDate): IsoDate {
  return addDays(date, -1);
}
