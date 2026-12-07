import {
  activeEntries,
  type Course,
  claimsApply,
  drawBiasFor,
  type Entry,
  entryFee,
  type Fixture,
  forecastGoing,
  formatDistance,
  formatOdds,
  type GoingIndex,
  goingFactor,
  type Horse,
  type Jockey,
  type Jurisdiction,
  marketFor,
  type Price,
  type Race,
  staffOpinion,
  type Track,
  tripFactor,
  type World,
} from "@stable/sim";
import { formatDayMonth } from "./format";
import { flatMark } from "./horse";
import { acceptsEntries } from "./races";

export { acceptsEntries };

/**
 * The race card and the entry sheet, as pure data (DESIGN.md §7, §14). Reads
 * the public record (entries, marks, jockeys, the official going) and, for the
 * player's own horses, their perceived attributes. Nothing here reads the
 * hidden layer, and the AI stables' beliefs about their horses stay theirs.
 */

export interface RacecardRow {
  entry: Entry;
  horse: Horse;
  /** Racecard number: weight order, top weight first, as the engine lists them. */
  number: number;
  draw: number | null;
  weight_lb: number | null;
  mark: number | null;
  jockey: Jockey | null;
  /** The jockey's claim in lb where it applies; 0 otherwise. */
  claim: number;
  ours: boolean;
  /** The market's price (DESIGN.md §7): the forecast before the race, the SP once run; null when there is none. */
  price: Price | null;
}

export type RacecardSortKey = "number" | "mark" | "weight" | "draw" | "odds";
export interface RacecardSort {
  key: RacecardSortKey;
  dir: "asc" | "desc";
}

/** Racecard order: number ascending. */
export const DEFAULT_RACECARD_SORT: RacecardSort = { key: "number", dir: "asc" };

/** Tap a header: a new column starts in its natural direction, the same column flips. */
export function nextRacecardSort(sort: RacecardSort, key: RacecardSortKey): RacecardSort {
  if (sort.key === key) return { key, dir: sort.dir === "asc" ? "desc" : "asc" };
  return { key, dir: key === "mark" || key === "weight" ? "desc" : "asc" };
}

/** The card sorted; a missing mark, weight or draw sorts last either way, ties by number. */
export function sortRacecardRows(rows: readonly RacecardRow[], sort: RacecardSort): RacecardRow[] {
  const value = (r: RacecardRow): number | null =>
    sort.key === "number"
      ? r.number
      : sort.key === "mark"
        ? r.mark
        : sort.key === "weight"
          ? r.weight_lb
          : sort.key === "odds"
            ? (r.price?.decimal ?? null)
            : r.draw;
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === null && vb === null) return a.number - b.number;
    if (va === null) return 1;
    if (vb === null) return -1;
    const d = sort.dir === "asc" ? va - vb : vb - va;
    return d !== 0 ? d : a.number - b.number;
  });
}

export interface RaceContext {
  race: Race;
  fixture: Fixture;
  track: Track;
  course: Course;
  jurisdiction: Jurisdiction;
  /** The official going once announced, else the forecast. */
  going: GoingIndex;
  goingAnnounced: boolean;
}

export function raceContext(world: World, raceId: string): RaceContext | null {
  const race = world.races.find((r) => r.id === raceId);
  if (!race) return null;
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  const track = world.tracks.find((t) => t.id === race.track_id);
  const course = track?.courses.find((c) => c.id === race.course_id);
  const jurisdiction = world.jurisdictions.find((j) => j.code === track?.jurisdiction);
  if (!fixture || !track || !course || !jurisdiction) return null;
  return {
    race,
    fixture,
    track,
    course,
    jurisdiction,
    going: fixture.going ?? forecastGoing(track, fixture),
    goingAnnounced: fixture.going !== null,
  };
}

/**
 * The runners of a declared race in racecard order (weight, then id), or the
 * entries so far in mark order for a race that is not yet declared.
 */
export function racecardRows(
  world: World,
  race: Race,
  playerStableId: string | null,
): RacecardRow[] {
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  const declared = race.status === "declared" || race.status === "run";
  const rows: Omit<RacecardRow, "price">[] = activeEntries(world, race.id)
    .filter((e) => !declared || e.declared)
    .flatMap((entry) => {
      const horse = horses.get(entry.horse_id);
      if (!horse) return [];
      const person = entry.jockey_person ? people.get(entry.jockey_person) : undefined;
      const jockey = person?.role === "jockey" ? person : null;
      return [
        {
          entry,
          horse,
          number: 0,
          draw: entry.drawn,
          weight_lb: entry.weight_lb,
          mark: flatMark(horse),
          jockey,
          claim: jockey && claimsApply(race) ? jockey.attributes.claim : 0,
          ours: playerStableId !== null && entry.stable_id === playerStableId,
        },
      ];
    });
  rows.sort((a, b) =>
    declared
      ? (b.weight_lb ?? 0) - (a.weight_lb ?? 0) || a.horse.id.localeCompare(b.horse.id)
      : (b.mark ?? -1) - (a.mark ?? -1) || a.horse.id.localeCompare(b.horse.id),
  );
  const numbered = rows.map((r, i) => ({ ...r, number: i + 1 }));
  return numbered.map((r, i) => ({ ...r, price: pricesFor(world, race, numbered)[i] ?? null }));
}

/** The price against each row: the SP from the run once the race is run, else the market now. */
function pricesFor(
  world: World,
  race: Race,
  rows: readonly Omit<RacecardRow, "price">[],
): (Price | null)[] {
  if (rows.length === 0) return [];
  if (race.status === "run") {
    const runs = world.runs.filter((r) => r.race_id === race.id);
    const sps = rows.map((row) => runs.find((r) => r.horse_id === row.horse.id)?.sp ?? null);
    const known = sps.filter((x): x is number => x !== null);
    const shortest = known.length > 0 ? Math.min(...known) : null;
    const atTop = known.filter((x) => x === shortest).length;
    const tag = atTop === 1 ? "F" : atTop === 2 ? "JF" : "CF";
    const ranked = [...known].sort((a, b) => a - b);
    return rows.map((row, i) => {
      const sp = sps[i] ?? null;
      if (sp === null) return null;
      return {
        horse_id: row.horse.id,
        probability: 1 / sp,
        decimal: sp,
        fraction: formatOdds(sp),
        favourite: sp === shortest ? tag : null,
        rank: ranked.indexOf(sp) + 1,
      };
    });
  }
  const ctx = raceContext(world, race.id);
  if (!ctx) return rows.map(() => null);
  const prices = marketFor(
    world,
    race,
    ctx.course,
    ctx.going,
    rows.map((row) => ({
      horse_id: row.horse.id,
      weight_lb: row.weight_lb,
      jockey_id: row.jockey?.id ?? null,
    })),
  );
  return rows.map((row) => prices.find((p) => p.horse_id === row.horse.id) ?? null);
}

/** "11 declared", "14 entered · declarations 25 Jun", "3 entered"; null with nobody in yet. */
export function raceStatusLine(race: Race, rows: readonly RacecardRow[]): string | null {
  const ours = rows.filter((r) => r.ours).length;
  const oursText = ours > 0 ? ` · ${ours} of ours` : "";
  if (race.status === "declared") return `${rows.length} declared${oursText}`;
  if (race.status === "run") return `${rows.length} ran${oursText}`;
  if (race.status === "abandoned") return "abandoned";
  if (race.status === "entries_closed") {
    return `${rows.length} entered${oursText} · declarations ${formatDayMonth(race.decs_close_at)}`;
  }
  return rows.length > 0 ? `${rows.length} entered${oursText}` : null;
}

/**
 * The entries line, on its own under the facts (6 Dec 2026): "Entries close 23 Jun" while
 * they are open, "Entries closed" once that day has passed. Null once the field is declared.
 */
export function entriesLine(race: Race, today: string): string | null {
  if (race.status !== "scheduled" && race.status !== "entries_closed") return null;
  return race.status === "entries_closed" || today > race.entries_close_at
    ? "Entries closed"
    : `Entries close ${formatDayMonth(race.entries_close_at)}`;
}

/** The fee an entry made today would cost: supplementary after an early close. */
export function feeToday(ctx: RaceContext, today: string): number {
  const supplementary = today > ctx.race.entries_close_at || ctx.race.status === "entries_closed";
  return entryFee(ctx.race, ctx.jurisdiction.rules, supplementary);
}

/**
 * The going's colour (DESIGN.md §14, 4 Dec 2026): dry ground in the golds, good in green,
 * the wet side in blues, the all-weather in greys from light (fast) to dark (slow). One
 * palette wherever the going is shown, so the eye reads the ground before the word.
 */
export function goingColour(index: number, surface: "turf" | "aw" = "turf"): string {
  if (surface === "aw") return AW_GOING[Math.min(7, Math.max(1, index)) - 1] as string;
  return TURF_GOING[Math.min(7, Math.max(1, index)) - 1] as string;
}
const TURF_GOING = ["#e0a63a", "#d9b24a", "#b7b55a", "#5c9a5c", "#4a9a94", "#3f7fc2", "#5b5fb8"];
const AW_GOING = ["#d6d2c8", "#d6d2c8", "#bfbbb2", "#a39f97", "#86837c", "#6a6762", "#6a6762"];

/** "Good to firm" → "Gd-Fm", "Standard to slow" → "Std-Slw". */
export function goingShort(term: string): string {
  const WORD: Record<string, string> = {
    hard: "Hd",
    firm: "Fm",
    good: "Gd",
    soft: "Sft",
    heavy: "Hvy",
    yielding: "Yld",
    standard: "Std",
    fast: "Fst",
    slow: "Slw",
  };
  return term
    .toLowerCase()
    .split(" to ")
    .map((w) => WORD[w.trim()] ?? w.trim())
    .join("-");
}

export function goingTerm(ctx: RaceContext): string {
  const terms =
    ctx.course.surface === "turf"
      ? ctx.jurisdiction.going_terms.turf
      : ctx.jurisdiction.going_terms.aw;
  return terms[ctx.going - 1] ?? "Good";
}

export type GoingVerdict = { label: string; tone: "good" | "warn" | "muted" };

export interface TripVerdict {
  label: string;
  /** The trip the yard thinks is right, as text. */
  short: string;
  tone: "good" | "warn" | "muted";
}

/** Whether the yard thinks the race's trip is right for one of ours, from the perceived trip curve. */
export function tripVerdict(horse: Horse, distance_f: number): TripVerdict {
  const p = horse.perceived_attributes;
  const best = formatDistance(Math.round(p.optimal_trip.mean * 2) / 2);
  if (p.optimal_trip.sd >= 1.3) return { label: "Trip unknown", short: best, tone: "muted" };
  const f = tripFactor(distance_f, p.optimal_trip.mean, p.trip_tolerance.mean);
  if (f >= 0.93) return { label: "Right trip", short: best, tone: "good" };
  const short = distance_f < p.optimal_trip.mean;
  if (f >= 0.8) return { label: short ? "A bit sharp" : "A bit far", short: best, tone: "muted" };
  return { label: short ? "Too sharp" : "Too far", short: best, tone: "warn" };
}

/** How the staff think the ground will suit one of ours, from the perceived preference. */
export function goingVerdict(horse: Horse, going: GoingIndex): GoingVerdict {
  const p = horse.perceived_attributes;
  const she = horse.sex === "filly" || horse.sex === "mare";
  const object = she ? "her" : "him";
  if (p.going_pref.sd >= 1.2) return { label: "Ground unknown", tone: "muted" };
  const f = goingFactor(going, p.going_pref.mean, p.going_tolerance.mean);
  if (f >= 0.93) return { label: `Suits ${object}`, tone: "good" };
  if (f >= 0.8) return { label: "Should be fine", tone: "muted" };
  return { label: `Against ${object}`, tone: "warn" };
}

/** Where the draw sits for a runner on a course with a bias: "Draw's fine", "Drawn on the wrong side". */
export function drawVerdict(
  course: Course,
  distance_f: number,
  going: GoingIndex,
  draw: number | null,
  fieldSize: number,
): string {
  const bias = drawBiasFor(course, distance_f, going);
  if (draw === null || fieldSize < 4) return "";
  if (!bias || bias.strength < 1) return "Draw's no issue here.";
  if (bias.favoured === "pace_side") return "Draw follows the pace.";
  const side = draw <= fieldSize / 3 ? "low" : draw > (2 * fieldSize) / 3 ? "high" : "middle";
  if (side === "middle") return "Draw's fine.";
  return side === bias.favoured ? "Draw's in our favour." : "Drawn on the wrong side.";
}

/** The assistant trainer's one line on the card: type, ground and draw. */
export function assistantsView(
  horse: Horse,
  ctx: RaceContext,
  draw: number | null,
  fieldSize: number,
): string {
  const opinion = staffOpinion(horse.perceived_attributes, horse.sex).assistant;
  const ground = goingVerdict(horse, ctx.going);
  const groundText =
    ground.tone === "good"
      ? "Ground should suit."
      : ground.tone === "warn"
        ? "Would want different ground."
        : "";
  const drawText = drawVerdict(ctx.course, ctx.race.distance_f, ctx.going, draw, fieldSize);
  return [opinion, groundText, drawText].filter((s) => s.length > 0).join(" ");
}

/** "Unraced" or "3 runs" until form records exist (step 8). */
export function lastRunLabel(horse: Horse): string {
  const record = horse.state.handicap_marks.find((m) => m.code === "flat");
  const runs = record?.runs_count ?? 0;
  if (runs === 0) return "unraced";
  return `${runs} run${runs === 1 ? "" : "s"}`;
}
