import type { Rng } from "../rng";
import type { Horse, Jockey, Race, RaceSetup, RunnerSetup, World } from "../schema";
import { racingAge } from "../time/date";
import { isEligible } from "./eligibility";

/**
 * Build RaceSetups from a world before entries exist: realistic fields for the
 * harness's stats runs and for printing a race. Field formation by the AI
 * stables (perceived attributes, balloting, booked jockeys) is Session 5
 * step 6; this picks eligible horses whose perceived trip is near the race
 * distance, allots weights from marks and conditions, draws stalls and
 * assigns jockeys at random.
 */

export interface FieldOptions {
  /** Runners wanted; capped by eligible horses. Default 8–16 drawn at random. */
  size?: number;
  /** Going on the day. Default: the track's typical going, rounded. */
  going?: number;
  /** Widest acceptable gap between perceived trip and race distance, in furlongs. */
  tripWindow?: number;
}

/** Weight-for-age and sex allowances in lb, simplified for the vertical slice. */
export const ALLOWANCES = {
  topWeight: 133,
  levelWeight: 126,
  longHandicap: 112,
  threeYearOldInOpenRace: 7,
  fillyInOpenRace: 3,
} as const;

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

  const going = options.going ?? Math.round(track.going_model.typical_going);
  const window = options.tripWindow ?? 2;
  const candidates = world.horses.filter(
    (h) =>
      h.status === "in_training" &&
      Math.abs(h.perceived_attributes.optimal_trip.mean - race.distance_f) <= window &&
      isEligible(h, race, { raceDate: fixture.date }).eligible,
  );
  if (candidates.length < 2) return null;

  const size = Math.min(options.size ?? rng.int(8, 16), candidates.length);
  const chosen = shuffle(candidates, rng.fork("pick")).slice(0, size);
  const jockeys = shuffle(
    world.people.filter((p): p is Jockey => p.role === "jockey"),
    rng.fork("jockeys"),
  );
  const draws = shuffle(
    chosen.map((_, i) => i + 1),
    rng.fork("draw"),
  );
  const topMark = Math.max(...chosen.map((h) => flatMark(h) ?? 0));

  const runners: RunnerSetup[] = chosen.map((h, i) => {
    const jockey = jockeys[i % jockeys.length];
    if (!jockey) throw new Error("world has no jockeys");
    return {
      horse_id: h.id,
      number: i + 1,
      true_attributes: h.true_attributes,
      state: h.state,
      weight_lb: allotWeight(h, race, fixture.date, topMark, jockey.attributes.claim),
      draw: draws[i] ?? i + 1,
      jockey_id: jockey.id,
      jockey: jockey.attributes,
      running_style: h.running_style,
      instructions: null,
      headgear: h.headgear,
    };
  });

  return { race, course, going: clampGoing(going), runners };
}

/** Weight carried, after the apprentice claim. */
export function allotWeight(
  horse: Horse,
  race: Race,
  raceDate: string,
  topMark: number,
  claim: number,
): number {
  let weight: number;
  if (race.race_type === "handicap") {
    const mark = flatMark(horse) ?? 0;
    weight = Math.max(ALLOWANCES.longHandicap, ALLOWANCES.topWeight - (topMark - mark));
  } else {
    weight = ALLOWANCES.levelWeight;
    const age = racingAge(horse.dob, raceDate);
    if (race.conditions.age === "3yo+" && age === 3) weight -= ALLOWANCES.threeYearOldInOpenRace;
    if (race.conditions.sex === "any" && (horse.sex === "filly" || horse.sex === "mare")) {
      weight -= ALLOWANCES.fillyInOpenRace;
    }
  }
  return Math.max(100, weight - claim);
}

export function flatMark(horse: Horse): number | null {
  return horse.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null;
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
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
