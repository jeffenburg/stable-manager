import { formatDistance } from "../generate/calendar";
import { createRng, type Rng } from "../rng";
import type { Fixture, IsoDate, PatternLevel, World } from "../schema";
import { addDays } from "../time/date";
import type { PaperPiece } from "./paper";

/**
 * The paper's build-up to a named meeting (DESIGN.md §4, §12; brief 6.3b §2; built 4 Dec
 * 2026): one preview piece in the week before the meeting's first day, printed on the
 * first racing day of that week, naming the meeting, its character, its biggest races and
 * the likely runners among the entries. Deterministic; nothing stored.
 */

export const PREVIEW = {
  /** The preview runs in the window from this many days before the first day to the day before it. */
  windowDays: 7,
  racesNamed: 3,
  runnersNamed: 3,
} as const;

const LEVEL: Record<PatternLevel, string> = {
  group1: "Group 1",
  group2: "Group 2",
  group3: "Group 3",
  listed: "Listed",
};

const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[rng.int(0, xs.length - 1)] as T;
const pounds = (n: number) => `£${Math.round(n / 1000)}k`;

interface Big {
  name: string;
  level: string;
  distance: string;
  prize: string;
  day: number;
  runners: string[];
  race_id: string;
}

/** The meetings whose preview prints on `date`: the first racing day of each one's week before. */
export function previewPieces(world: World, date: IsoDate): PaperPiece[] {
  const named = world.fixtures.filter((f) => f.meeting_name);
  if (named.length === 0) return [];
  const racingDays = new Set(world.runs.map((r) => r.date));
  const byMeeting = new Map<string, Fixture[]>();
  for (const f of named) {
    const key = `${f.meeting_name}:${f.date.slice(0, 4)}`;
    byMeeting.set(key, [...(byMeeting.get(key) ?? []), f]);
  }
  const out: PaperPiece[] = [];
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const yards = new Map(world.stables.map((s) => [s.id, s.name]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t.name]));
  for (const [key, fixtures] of byMeeting) {
    fixtures.sort((a, b) => a.date.localeCompare(b.date));
    const first = fixtures[0] as Fixture;
    const windowStart = addDays(first.date, -PREVIEW.windowDays);
    if (date < windowStart || date >= first.date) continue;
    // Printed once: on the first racing day inside the window.
    let printDay: IsoDate | null = null;
    for (let d = windowStart; d < first.date; d = addDays(d, 1)) {
      if (racingDays.has(d)) {
        printDay = d;
        break;
      }
    }
    if (printDay !== date) continue;
    const name = first.meeting_name as string;
    const character = first.meeting_character ?? "";
    const track = (tracks.get(first.track_id) ?? "the track").replace(/ \(.*\)$/, "");
    const fixtureIds = new Set(fixtures.map((f) => f.id));
    const bigRaces: Big[] = world.races
      .filter((r) => fixtureIds.has(r.fixture_id) && r.pattern_level !== null)
      .sort((a, b) => b.prize_fund - a.prize_fund)
      .slice(0, PREVIEW.racesNamed)
      .map((r) => {
        const fixture = fixtures.find((f) => f.id === r.fixture_id);
        const entered = world.entries
          .filter((e) => e.race_id === r.id && e.withdrawn_reason === null)
          .map((e) => horses.get(e.horse_id))
          .filter((h): h is NonNullable<typeof h> => h !== undefined)
          .sort(
            (a, b) =>
              (b.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? 0) -
              (a.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? 0),
          )
          .slice(0, PREVIEW.runnersNamed);
        return {
          name: r.name,
          level: LEVEL[r.pattern_level as PatternLevel],
          distance: formatDistance(r.distance_f),
          prize: pounds(r.prize_fund),
          day: fixture?.meeting_day ?? 1,
          runners: entered.map((h) => `${h.name} (${yards.get(h.stable_id ?? "") ?? "unknown"})`),
          race_id: r.id,
        };
      });
    if (bigRaces.length === 0) continue;
    const rng = createRng(`${world.seed}/preview:${key}`);
    const lead = bigRaces[0] as Big;
    const days = first.meeting_days ?? fixtures.length;
    const raceList = bigRaces
      .map((b) => `the ${b.name} (${b.level}, ${b.distance}, ${b.prize})`)
      .join(", ");
    const runnerLine =
      lead.runners.length > 0
        ? `Among the entries for the ${lead.name}: ${lead.runners.join(", ")}.`
        : `Entries for the ${lead.name} have yet to settle into a shape worth describing.`;
    const dayWord =
      days === 1
        ? "A single afternoon"
        : `${["", "One", "Two", "Three", "Four", "Five", "Six"][days] ?? days} days`;
    out.push({
      id: `${key}/preview`,
      kind: "pattern_result",
      kicker: `Next week · ${track}`,
      headline: pick(rng.fork("h"), [
        `${name}: a week to go`,
        `Seven days to ${name.replace(/^The /, "the ")}`,
        `${name} looms`,
        `The road to ${track}`,
        `${name}: who's entered`,
        `Next week at ${track}`,
        `Counting down to ${name.replace(/^The /, "the ")}`,
        `${name}, previewed`,
      ]),
      dateline: `${track}, next week`,
      body: pick(rng.fork("b"), [
        `${name} is a week away. ${character} ${dayWord} at ${track}, and the races that matter are ${raceList}. ${runnerLine} Entries close in the usual way; the weather, as usual, will not.`,
        `A week from now ${track} stages ${name.replace(/^The /, "the ")}: ${character.toLowerCase()} The feature races are ${raceList}. ${runnerLine} This column will be there, probably in the wrong enclosure.`,
        `${dayWord} of ${name.replace(/^The /, "the ")} begin a week today. ${character} The big ones: ${raceList}. ${runnerLine} Expect the going to be the first topic of conversation and the last.`,
        `Next week's business is at ${track}: ${name.replace(/^The /, "the ")}, ${days === 1 ? "one day" : `${days} days`}, and ${raceList}. ${runnerLine} The smaller yards will be hoping for one runner good enough to be there; the bigger ones will be hoping for the weather.`,
        `${name} is seven days off and the entries are in. ${runnerLine} The races to circle are ${raceList}. ${character}`,
        `Preview, then: ${name.replace(/^The /, "the ")} at ${track}, ${days === 1 ? "a single day" : `${days} days`} built around ${raceList}. ${runnerLine} Form students have a week to work it out and will still be arguing on the day.`,
        `${character} That is ${name.replace(/^The /, "the ")}, and it starts a week today at ${track}. The headline races are ${raceList}. ${runnerLine}`,
        `The calendar's next big week is at ${track}: ${name.replace(/^The /, "the ")}. ${raceList.charAt(0).toUpperCase()}${raceList.slice(1)} will decide most of the arguments. ${runnerLine} Our preview of each day follows in the week.`,
      ]),
      horse_id: null,
      race_id: lead.race_id,
      stable_id: null,
      weight: 5 + (lead.level === "Group 1" ? 2 : 0),
      ours: lead.runners.some((r) =>
        r.includes(yards.get(world.player_stable_id ?? "") ?? "\u0000"),
      ),
    });
  }
  return out;
}
