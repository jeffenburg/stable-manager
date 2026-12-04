import { loadWfa } from "../content";
import type { Rng } from "../rng";
import type { Horse, Jockey, Race, RaceSetup, RunnerSetup, World } from "../schema";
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
 * Realistic field size by class and distance: small for the best races, big
 * for low-grade handicaps and sprints. Valuable handicaps attract more entries
 * than the safety limit allows, which is what makes the ballot bite.
 */
export function typicalFieldSize(race: Race, rng: Rng): number {
  if (race.race_type === "handicap" && race.prize_fund >= 20_000) return rng.int(16, 26);
  let lo = 8;
  let hi = 14;
  if (race.class <= 1) {
    lo = 6;
    hi = 12;
  } else if (race.class <= 3) {
    lo = 8;
    hi = 13;
  } else if (race.class <= 5) {
    lo = 9;
    hi = 16;
  }
  if (race.distance_f <= 6) hi = Math.min(16, hi + 2);
  return rng.int(lo, hi);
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
    world.people.filter((p): p is Jockey => p.role === "jockey"),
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
