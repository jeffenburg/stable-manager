import { loadWfa } from "../content";
import type { Rng } from "../rng";
import type { Horse, IsoDate, Jockey, Race, RaceSetup, RunnerSetup, World } from "../schema";
import { isoWeekday } from "../time/date";
import { eligibilityContext, isEligible } from "./eligibility";
import { forecastGoing } from "./going";
import { allotWeights } from "./weights";

/**
 * Build RaceSetups from a world before entries exist: realistic fields for the
 * harness's stats runs and for printing a race. Field formation by the AI
 * stables (perceived attributes, balloting, booked jockeys) is in entries.ts;
 * this picks eligible horses whose perceived trip is near the race distance,
 * allots weights from marks and conditions, draws stalls and assigns jockeys
 * at random.
 */

export interface FieldOptions {
  /** Runners wanted; capped by eligible horses. Default 8–16 drawn at random. */
  size?: number;
  /** Going on the day. Default: the forecast from the track's going model and the weather. */
  going?: number;
  /** Widest acceptable gap between perceived trip and race distance, in furlongs. */
  tripWindow?: number;
}

/**
 * Field sizes (DESIGN.md §7 "Field sizes"; retuned 4 Dec 2026 toward GB flat racing, where
 * the average is about nine and a quarter of races go off with six or fewer): a range per kind
 * of race with a typical size, drawn as a triangle peaked at the typical. Conditions races and
 * the lesser pattern races are small, valuable handicaps big, and weekday cards a little
 * thinner than Saturday's. Small fields are where a small yard finds its chances.
 */
export const FIELDS = {
  bigHandicapPrize: 20_000,
  /** [smallest, typical, largest] by kind. */
  bigHandicap: [12, 17, 24],
  handicapGood: [6, 10, 16],
  handicap: [4, 9, 15],
  group1: [5, 9, 14],
  pattern: [4, 7, 11],
  conditions: [3, 5, 8],
  maidenGood: [5, 9, 14],
  maiden: [4, 8, 13],
  selling: [4, 7, 12],
  /** Sprint handicaps fill a little better. */
  sprintHandicapExtra: 1,
  /** Monday to Thursday: the typical and the largest come down; Saturday: up. */
  weekdayTypical: -1,
  weekdayLargest: -2,
  saturdayTypical: 1,
  saturdayLargest: 1,
} as const;

function rangeFor(race: Race): [number, number, number] {
  if (race.race_type === "handicap") {
    if (race.prize_fund >= FIELDS.bigHandicapPrize) return [...FIELDS.bigHandicap];
    const r: [number, number, number] =
      race.class <= 3 ? [...FIELDS.handicapGood] : [...FIELDS.handicap];
    if (race.distance_f <= 6) {
      r[1] += FIELDS.sprintHandicapExtra;
      r[2] += FIELDS.sprintHandicapExtra;
    }
    return r;
  }
  if (race.pattern_level === "group1") return [...FIELDS.group1];
  if (race.pattern_level !== null) return [...FIELDS.pattern];
  if (race.race_type === "conditions") return [...FIELDS.conditions];
  if (race.race_type === "maiden" || race.race_type === "novice")
    return race.class <= 4 ? [...FIELDS.maidenGood] : [...FIELDS.maiden];
  return [...FIELDS.selling];
}

export function typicalFieldSize(race: Race, rng: Rng, date?: IsoDate): number {
  const [lo, mode0, hi0] = rangeFor(race);
  let mode = mode0;
  let hi = hi0;
  if (date && race.pattern_level === null) {
    const wd = isoWeekday(date);
    if (wd <= 4) {
      mode += FIELDS.weekdayTypical;
      hi += FIELDS.weekdayLargest;
    } else if (wd === 6) {
      mode += FIELDS.saturdayTypical;
      hi += FIELDS.saturdayLargest;
    }
  }
  mode = Math.max(lo, Math.min(hi, mode));
  // A triangle on [lo, hi] peaked at the typical size.
  const u = rng.next();
  const span = hi - lo;
  const c = span === 0 ? 0.5 : (mode - lo) / span;
  const x =
    u < c ? lo + Math.sqrt(u * span * (mode - lo)) : hi - Math.sqrt((1 - u) * span * (hi - mode));
  return Math.max(lo, Math.min(hi, Math.round(x)));
}

export function syntheticField(
  world: World,
  race: Race,
  rng: Rng,
  options: FieldOptions = {},
): RaceSetup | null {
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  const track = world.tracks.find((t) => t.id === race.track_id);
  const course = track?.courses.find((c) => c.id === race.course_id);
  if (!fixture || !track || !course) return null;

  const going = options.going ?? forecastGoing(track, fixture);
  const window = options.tripWindow ?? 2;
  const candidates = world.horses.filter(
    (h) =>
      h.status === "in_training" &&
      Math.abs(h.perceived_attributes.optimal_trip.mean - race.distance_f) <= window &&
      isEligible(h, race, eligibilityContext(world, fixture.date)).eligible,
  );
  if (candidates.length < 2) return null;

  const size = Math.min(options.size ?? rng.int(8, 16), candidates.length);
  const chosen = shuffle(candidates, rng.fork("pick")).slice(0, size);
  const jockeys = shuffle(
    world.people.filter((p): p is Jockey => p.role === "jockey" && (p.retired_on ?? null) === null),
    rng.fork("jockeys"),
  );
  const draws = shuffle(
    chosen.map((_, i) => i + 1),
    rng.fork("draw"),
  );
  const booked = chosen.map((_, i) => {
    const jockey = jockeys[i % jockeys.length];
    if (!jockey) throw new Error("world has no jockeys");
    return jockey;
  });
  const weights = allotWeights(
    race,
    fixture.date,
    chosen.map((horse, i) => ({ horse, claim: booked[i]?.attributes.claim ?? 0 })),
    loadWfa(),
  );

  const runners: RunnerSetup[] = chosen.map((h, i) => {
    const jockey = booked[i] as Jockey;
    return {
      horse_id: h.id,
      number: i + 1,
      true_attributes: h.true_attributes,
      state: h.state,
      weight_lb: weights[i] ?? 126,
      draw: draws[i] ?? i + 1,
      jockey_id: jockey.id,
      jockey: jockey.attributes,
      running_style: h.running_style,
      instructions: null,
      effort: "normal",
      position: null,
      headgear: h.headgear,
    };
  });

  return { race, course, going: clampGoing(going), runners };
}

export function flatMark(horse: Horse): number | null {
  return horse.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null;
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

function clampGoing(g: number): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  return Math.max(1, Math.min(7, Math.round(g))) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}
