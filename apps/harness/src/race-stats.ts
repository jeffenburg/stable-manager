import {
  createRng,
  effectiveRating,
  isEligible,
  type Race,
  type RaceSetup,
  type Rng,
  simulateRace,
  syntheticField,
  type World,
} from "@stable/sim";

/**
 * `pnpm harness stats`: run thousands of races from the generated world and
 * report against the DESIGN.md §17 bands. Fields are synthetic but realistic
 * (eligible horses whose perceived trip fits, sizes by class and distance).
 *
 * Definitions (there is no market yet):
 * - favourite: the runner with the highest effective rating before the day term
 * - implied win probability: softmax over effective ratings with a 4 lb scale,
 *   so a 20/1 shot is a winner whose implied probability was under 1/21
 * - front-runner share: races won by the early leader, the horse in front after two
 *   furlongs (how real front-runner statistics are compiled), not by declared style
 * - draw effect at Chester: lb between the low and high thirds of the draw, from
 *   mean lengths behind over 5–7.5f, with 1 lb = distance/12 lengths
 */

export interface StatsOptions {
  races: number;
  seed: string;
  /** Called after each batch of races with progress, for a long run. */
  onProgress?: (done: number) => void;
}

export interface DistanceBandStats {
  band: string;
  races: number;
  mean_winning_distance: number;
  mean_field: number;
}

export interface StatsReport {
  races: number;
  seed: string;
  favourite_strike_rate: number;
  longshot_winner_rate: number;
  mean_winning_distance_mile_handicap: number;
  by_band: DistanceBandStats[];
  front_runner_share_5f: number;
  front_runner_share_12f: number;
  front_runner_share_all: number;
  chester_draw_lb: number;
  chester_races: number;
  mean_effective_spread: number;
  runtime_ms: number;
  ms_per_race: number;
  ms_per_16_runner_race: number;
  gate_total_ok: boolean;
  gate_per_race_ok: boolean;
}

const BANDS = [
  { band: "5–6f", min: 5, max: 6.99 },
  { band: "7–8f", min: 7, max: 8.99 },
  { band: "9–12f", min: 9, max: 12.99 },
  { band: "13f+", min: 13, max: 99 },
] as const;

export const SOFTMAX_LB = 4;
export const GATE_TOTAL_MS = 30_000;
export const GATE_PER_16_MS = 5;

/** Realistic field size by class and distance. */
export function fieldSizeFor(race: Race, rng: Rng): number {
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

export function runStats(world: World, options: StatsOptions): StatsReport {
  const rng = createRng(`stats/${options.seed}`);
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const races = world.races.filter((r) => fixtures.has(r.fixture_id));

  // Cache eligible candidates per race id so field building is cheap.
  const candidateCache = new Map<string, World["horses"]>();
  const candidatesFor = (race: Race) => {
    let list = candidateCache.get(race.id);
    if (!list) {
      const fixture = fixtures.get(race.fixture_id);
      list = world.horses.filter(
        (h) =>
          h.status === "in_training" &&
          Math.abs(h.perceived_attributes.optimal_trip.mean - race.distance_f) <= 2 &&
          fixture !== undefined &&
          isEligible(h, race, { raceDate: fixture.date }).eligible,
      );
      candidateCache.set(race.id, list);
    }
    return list;
  };

  let favouriteWins = 0;
  let longshotWins = 0;
  let spreadSum = 0;
  const bandAcc = BANDS.map(() => ({ races: 0, distance: 0, field: 0 }));
  let mileHcpRaces = 0;
  let mileHcpDistance = 0;
  const fr = {
    all: { wins: 0, races: 0 },
    f5: { wins: 0, races: 0 },
    f12: { wins: 0, races: 0 },
  };
  const chester = {
    low: { lengths: 0, runners: 0 },
    high: { lengths: 0, runners: 0 },
    races: 0,
    distanceSum: 0,
  };
  let sixteenRunnerMs = 0;
  let sixteenRunnerCount = 0;

  const t0 = Date.now();
  let done = 0;
  for (let i = 0; i < options.races; i++) {
    const race = rng.pick(races);
    const candidates = candidatesFor(race);
    if (candidates.length < 4) continue;
    const size = Math.min(fieldSizeFor(race, rng.fork(`size:${i}`)), candidates.length);
    const setup = syntheticField({ ...world, horses: candidates }, race, rng.fork(`field:${i}`), {
      size,
      tripWindow: 99,
    });
    if (!setup) continue;

    const tStart = setup.runners.length === 16 ? Date.now() : 0;
    const log = simulateRace(setup, `stats-${i}`);
    if (setup.runners.length === 16) {
      sixteenRunnerMs += Date.now() - tStart;
      sixteenRunnerCount++;
    }
    done++;
    if (options.onProgress && done % 1000 === 0) options.onProgress(done);

    tally(setup, log, race, tracks.get(race.track_id)?.id === "track_chester");
  }
  const runtime_ms = Date.now() - t0;

  function tally(
    setup: RaceSetup,
    log: ReturnType<typeof simulateRace>,
    race: Race,
    isChester: boolean,
  ) {
    const ratings = setup.runners.map(
      (r) => effectiveRating(r, setup.course, setup.going, race.distance_f, 0).rating,
    );
    const winner = log.result.order[0] ?? 0;
    const fav = ratings.indexOf(Math.max(...ratings));
    if (winner === fav) favouriteWins++;
    const max = Math.max(...ratings);
    const weights = ratings.map((x) => Math.exp((x - max) / SOFTMAX_LB));
    const total = weights.reduce((a, b) => a + b, 0);
    if ((weights[winner] ?? 0) / total < 1 / 21) longshotWins++;
    spreadSum += max - Math.min(...ratings);

    const second = log.result.lengths_behind[1] ?? 0;
    const bandIndex = BANDS.findIndex((b) => race.distance_f >= b.min && race.distance_f <= b.max);
    const acc = bandAcc[bandIndex];
    if (acc) {
      acc.races++;
      acc.distance += second;
      acc.field += setup.runners.length;
    }
    if (race.race_type === "handicap" && race.distance_f >= 7.5 && race.distance_f <= 8.5) {
      mileHcpRaces++;
      mileHcpDistance += second;
    }

    const earlyLeader = leaderAt(log, Math.min(1, log.segments.length - 1));
    const wonByFrontRunner = winner === earlyLeader ? 1 : 0;
    fr.all.wins += wonByFrontRunner;
    fr.all.races++;
    if (race.distance_f <= 5.5) {
      fr.f5.wins += wonByFrontRunner;
      fr.f5.races++;
    }
    if (race.distance_f >= 11.5 && race.distance_f <= 12.5) {
      fr.f12.wins += wonByFrontRunner;
      fr.f12.races++;
    }

    if (isChester && race.distance_f <= 7.5) {
      const n = setup.runners.length;
      chester.races++;
      chester.distanceSum += race.distance_f;
      log.result.order.forEach((runnerIndex, place) => {
        const draw = setup.runners[runnerIndex]?.draw ?? 1;
        const behind = log.result.lengths_behind[place] ?? 0;
        const third = (draw - 1) / Math.max(1, n - 1);
        if (third <= 1 / 3) {
          chester.low.lengths += behind;
          chester.low.runners++;
        } else if (third >= 2 / 3) {
          chester.high.lengths += behind;
          chester.high.runners++;
        }
      });
    }
  }

  const share = (c: { wins: number; races: number }) => (c.races === 0 ? 0 : c.wins / c.races);
  const chesterMeanDistance = chester.races ? chester.distanceSum / chester.races : 6;
  const chesterLowMean = chester.low.runners ? chester.low.lengths / chester.low.runners : 0;
  const chesterHighMean = chester.high.runners ? chester.high.lengths / chester.high.runners : 0;
  const ms_per_16 = sixteenRunnerCount ? sixteenRunnerMs / sixteenRunnerCount : 0;

  return {
    races: done,
    seed: options.seed,
    favourite_strike_rate: done ? favouriteWins / done : 0,
    longshot_winner_rate: done ? longshotWins / done : 0,
    mean_winning_distance_mile_handicap: mileHcpRaces ? mileHcpDistance / mileHcpRaces : 0,
    by_band: BANDS.map((b, i) => {
      const acc = bandAcc[i] ?? { races: 0, distance: 0, field: 0 };
      return {
        band: b.band,
        races: acc.races,
        mean_winning_distance: acc.races ? acc.distance / acc.races : 0,
        mean_field: acc.races ? acc.field / acc.races : 0,
      };
    }),
    front_runner_share_5f: share(fr.f5),
    front_runner_share_12f: share(fr.f12),
    front_runner_share_all: share(fr.all),
    chester_draw_lb: ((chesterHighMean - chesterLowMean) * 12) / chesterMeanDistance,
    chester_races: chester.races,
    mean_effective_spread: done ? spreadSum / done : 0,
    runtime_ms,
    ms_per_race: done ? runtime_ms / done : 0,
    ms_per_16_runner_race: ms_per_16,
    gate_total_ok: !(options.races >= 10_000 && runtime_ms > GATE_TOTAL_MS),
    gate_per_race_ok: ms_per_16 < GATE_PER_16_MS,
  };
}

/** Runner index in front at the end of segment k. */
function leaderAt(log: ReturnType<typeof simulateRace>, k: number): number {
  const S = log.segments.length;
  let best = 0;
  let bestPos = -1;
  for (let i = 0; i < log.runners.length; i++) {
    const p = log.position[i * S + k] ?? 0;
    if (p > bestPos) {
      bestPos = p;
      best = i;
    }
  }
  return best;
}
