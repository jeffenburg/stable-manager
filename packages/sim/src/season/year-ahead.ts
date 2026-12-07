import { nextMessageId, yardVoice } from "../racing/messages";
import type { Horse, IsoDate, Message, PatternLevel, World } from "../schema";
import { daysBetween } from "../time/date";
import { askForRace, type Suggestion, suggestTarget } from "../training/aftermath";
import { regimeIndex, winterHoliday } from "../training/regimes";
import { setTarget, targetOf } from "../training/target";
import { turfStartDate } from "./turf";

/**
 * The year ahead (7 Dec 2026, the user: "Jan 1 is a good place to do something about the year
 * ahead, just to give the game a little boost"). Early in January the yard writes a short note
 * that opens the Year ahead screen: the spring's big meetings with their dates, and a first race
 * for each horse of ours (from the turf start for a turf horse, the next on the all-weather for
 * one staying in), each with Aim, and Aim them all. The suggestions are kept on the message as
 * actions, so the screen shows what was suggested. Sent on the first day of January without
 * one, so a save already past 1 January gets it too. Pure.
 */

export const YEAR_AHEAD_SUBJECT = "The year ahead";
export const YEAR_AHEAD_ACTION = "year_ahead";
/** One suggested aim per action, `year_aim:<horse id>:<race id>`. */
const AIM_PREFIX = "year_aim:";

export const YEAR_AHEAD = {
  /** A turf horse's first race is looked for from the turf start to this many days after. */
  springDays: 45,
  /** The named meetings listed: from the turf start to the end of June, at most this many. */
  meetings: 8,
} as const;

export function yearAhead(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId || date.slice(5, 7) !== "01") return world;
  const year = date.slice(0, 4);
  if (world.messages.some((m) => m.subject === YEAR_AHEAD_SUBJECT && m.date.startsWith(`${year}-`)))
    return world;
  const ours = world.horses
    .filter((h) => h.stable_id === playerId && h.status === "in_training")
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  const turfStart = turfStartDate(world, Number(year));
  const index = regimeIndex(world, date);
  const yard = index.yards.get(playerId);
  const aims: string[] = [];
  for (const h of ours) {
    if (targetOf(h)) continue;
    const s = firstRace(world, h, date, turfStart, winterHoliday(h, yard));
    if (s) aims.push(`${AIM_PREFIX}${h.id}:${s.race.id}`);
  }
  const voice = yardVoice(world);
  const opening = turfStart
    ? `A new year. The turf starts on ${dayMonth(turfStart)}, with the Classic trials through April.`
    : "A new year.";
  const body =
    ours.length === 0
      ? `${opening} No horses in training yet: a year to fill the boxes.`
      : `${opening} I've a first race in mind for each of ours; it's all on one page.`;
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject: YEAR_AHEAD_SUBJECT,
    body: `${body}${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: null,
    actions: [YEAR_AHEAD_ACTION, ...aims],
    read_at: null,
  };
  return { ...world, messages: [...world.messages, message] };
}

/** A turf horse's first race from the turf start; one staying in, its next on the all-weather. */
function firstRace(
  world: World,
  horse: Horse,
  date: IsoDate,
  turfStart: IsoDate | null,
  turf: boolean,
): Suggestion | null {
  if (turf && turfStart && turfStart > date) {
    const from = daysBetween(date, turfStart);
    return suggestTarget(world, horse, date, { from, to: from + YEAR_AHEAD.springDays });
  }
  return askForRace(world, horse);
}

export interface YearAheadMeeting {
  name: string;
  track: string;
  first: IsoDate;
  last: IsoDate;
}

export interface YearAheadRace {
  race_id: string;
  name: string;
  track: string;
  date: IsoDate;
  distance_f: number;
  class: number;
  pattern_level: PatternLevel | null;
  prize_fund: number;
}

export interface YearAheadHorse {
  horse_id: string;
  name: string;
  /** The race suggested in the note, or null when nothing suited. */
  suggested: YearAheadRace | null;
  /** The horse's target now, when it is not the suggestion. */
  aimed_elsewhere: YearAheadRace | null;
  /** Aimed at the suggestion. */
  aimed: boolean;
}

export interface YearAheadView {
  year: number;
  turf_start: IsoDate | null;
  meetings: YearAheadMeeting[];
  horses: YearAheadHorse[];
  /** Suggestions not yet aimed at. */
  open: number;
}

/** The Year ahead screen's content for a note, from the world as it is now. */
export function yearAheadView(world: World, messageId: string): YearAheadView | null {
  const m = world.messages.find((x) => x.id === messageId);
  if (!m || m.subject !== YEAR_AHEAD_SUBJECT) return null;
  const year = Number(m.date.slice(0, 4));
  const turfStart = turfStartDate(world, year);
  const suggested = new Map(
    suggestionsOf(m.actions).map(({ horseId, raceId }) => [horseId, raceId]),
  );
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  const tracks = new Map(world.tracks.map((t) => [t.id, shortTrack(t.name)]));
  const races = new Map(world.races.map((r) => [r.id, r]));
  const raceView = (id: string | null | undefined): YearAheadRace | null => {
    const r = id ? races.get(id) : undefined;
    const f = r ? fixtures.get(r.fixture_id) : undefined;
    if (!r || !f) return null;
    return {
      race_id: r.id,
      name: r.name,
      track: tracks.get(r.track_id) ?? "",
      date: f.date,
      distance_f: r.distance_f,
      class: r.class,
      pattern_level: r.pattern_level,
      prize_fund: r.prize_fund,
    };
  };
  const horses = world.horses
    .filter(
      (h) =>
        h.stable_id === world.player_stable_id &&
        (h.status === "in_training" || suggested.has(h.id)),
    )
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map((h) => {
      const target = targetOf(h);
      // A note whose suggestions are gone (an earlier build cleared them when aimed): the
      // horse's own target stands in, aimed.
      const raceId = suggested.get(h.id) ?? (suggested.size === 0 ? target : null);
      return {
        horse_id: h.id,
        name: h.name,
        suggested: raceView(raceId),
        aimed_elsewhere: target && target !== raceId ? raceView(target) : null,
        aimed: raceId !== null && target === raceId,
      };
    });
  return {
    year,
    turf_start: turfStart,
    meetings: springMeetings(world, turfStart, `${year}-06-30`),
    horses,
    open: horses.filter((h) => h.suggested && !h.aimed).length,
  };
}

/** The named meetings from the turf start to `to`, with their first and last days. */
function springMeetings(world: World, from: IsoDate | null, to: IsoDate): YearAheadMeeting[] {
  if (!from) return [];
  const tracks = new Map(world.tracks.map((t) => [t.id, shortTrack(t.name)]));
  const byName = new Map<string, YearAheadMeeting>();
  for (const f of world.fixtures) {
    if (!f.meeting_name || f.date < from || f.date > to || f.abandoned) continue;
    const m = byName.get(f.meeting_name);
    if (m) {
      if (f.date < m.first) m.first = f.date;
      if (f.date > m.last) m.last = f.date;
    } else
      byName.set(f.meeting_name, {
        name: f.meeting_name,
        track: tracks.get(f.track_id) ?? "",
        first: f.date,
        last: f.date,
      });
  }
  return [...byName.values()]
    .sort((a, b) => (a.first < b.first ? -1 : 1))
    .slice(0, YEAR_AHEAD.meetings);
}

function suggestionsOf(actions: readonly string[]): Array<{ horseId: string; raceId: string }> {
  return actions.flatMap((a) => {
    if (!a.startsWith(AIM_PREFIX)) return [];
    const [horseId, raceId] = a.slice(AIM_PREFIX.length).split(":");
    return horseId && raceId ? [{ horseId, raceId }] : [];
  });
}

/**
 * Aim at the note's suggestions: one horse's, or every one still open with no `horseId`. The
 * suggestions stay on the note so the screen keeps showing them, aimed. Pure.
 */
export function acceptYearAhead(world: World, messageId: string, horseId?: string): World {
  const m = world.messages.find((x) => x.id === messageId);
  if (!m?.actions.includes(YEAR_AHEAD_ACTION)) return world;
  let w = world;
  for (const s of suggestionsOf(m.actions)) {
    if (horseId && s.horseId !== horseId) continue;
    const horse = w.horses.find((h) => h.id === s.horseId);
    if (!horse || horse.stable_id !== w.player_stable_id || targetOf(horse) === s.raceId) continue;
    w = setTarget(w, horse.id, s.raceId);
  }
  return w;
}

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

function dayMonth(iso: IsoDate): string {
  return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ""}`;
}

function shortTrack(name: string): string {
  return name.replace(/ \(.*\)$/, "");
}
