import { pointEstimate } from "../perception/estimate";
import { pressEstimate } from "../perception/press";
import { createRng } from "../rng";
import type { Course, GoingIndex, Race, World } from "../schema";
import { effectiveRating } from "./rating";

/**
 * The betting market (DESIGN.md §7 "The market"; decided 4 Dec 2026). Every race has
 * prices, and they are a public view: built from what the paper knows (the press
 * estimate from form and the official rating, the going, the weights, the jockey's and
 * the yard's standing) and never from true or perceived attributes. The market cannot
 * see fitness, fatigue or freshness: a horse the yard knows is cherry ripe at a price is
 * the trainer's edge. Pure and seeded on `${world.seed}/market:${race.id}`, with the
 * noise forked per horse, so a non-runner never moves another horse's price.
 */

export const ODDS = {
  /** Public ratings to win chances: a softmax with this many lb per e-fold (the harness uses the same). */
  softmaxLb: 4,
  /** Money talks, and not always sense: noise on each public rating, in lb. */
  noiseSdLb: 2,
  /** A jockey's reputation (0–100) is worth this many lb across its range, the yard's this many. */
  jockeyLbRange: 3,
  yardLbRange: 2,
  /** The book's overround: base plus a little per runner (a GB SP book runs about 115–125%). */
  overroundBase: 1.08,
  overroundPerRunner: 0.012,
  /** What the market assumes about every horse's condition, since it cannot see the yard's. */
  publicFitness: 80,
  publicFatigue: 10,
  publicFreshness: 70,
  /** Weight assumed before weights are published. */
  defaultWeightLb: 126,
} as const;

/** The GB fractional ladder, shortest first; a decimal price is 1 + num/den. */
export const LADDER: readonly (readonly [number, number])[] = [
  [1, 10],
  [1, 9],
  [1, 8],
  [1, 7],
  [1, 6],
  [1, 5],
  [2, 9],
  [1, 4],
  [2, 7],
  [3, 10],
  [1, 3],
  [4, 11],
  [2, 5],
  [4, 9],
  [1, 2],
  [8, 15],
  [4, 7],
  [8, 13],
  [4, 6],
  [8, 11],
  [4, 5],
  [5, 6],
  [10, 11],
  [1, 1],
  [11, 10],
  [6, 5],
  [5, 4],
  [11, 8],
  [6, 4],
  [13, 8],
  [7, 4],
  [15, 8],
  [2, 1],
  [9, 4],
  [5, 2],
  [11, 4],
  [3, 1],
  [100, 30],
  [7, 2],
  [4, 1],
  [9, 2],
  [5, 1],
  [11, 2],
  [6, 1],
  [13, 2],
  [7, 1],
  [15, 2],
  [8, 1],
  [9, 1],
  [10, 1],
  [11, 1],
  [12, 1],
  [14, 1],
  [16, 1],
  [18, 1],
  [20, 1],
  [22, 1],
  [25, 1],
  [28, 1],
  [33, 1],
  [40, 1],
  [50, 1],
  [66, 1],
  [80, 1],
  [100, 1],
  [125, 1],
  [150, 1],
  [200, 1],
  [250, 1],
  [500, 1],
];

const LADDER_DECIMALS = LADDER.map(([n, d]) => 1 + n / d);

/** The nearest rung of the ladder to a decimal price, as the decimal the rung stands for. */
export function ladderPrice(decimal: number): number {
  const target = Math.log(Math.max(1.01, decimal));
  let best = 0;
  let bestGap = Number.POSITIVE_INFINITY;
  for (let i = 0; i < LADDER_DECIMALS.length; i++) {
    const gap = Math.abs(Math.log(LADDER_DECIMALS[i] as number) - target);
    if (gap < bestGap) {
      bestGap = gap;
      best = i;
    }
  }
  return LADDER_DECIMALS[best] as number;
}

/** "7/2", "Evens", "4/6", "100/30": the ladder rung a decimal price stands on. */
export function formatOdds(decimal: number): string {
  const d = ladderPrice(decimal);
  const i = LADDER_DECIMALS.indexOf(d);
  const rung = LADDER[i] ?? [1, 1];
  if (rung[0] === rung[1]) return "Evens";
  return `${rung[0]}/${rung[1]}`;
}

/** "a 7/2 shot", "the even-money favourite": for a sentence. */
export function oddsWords(decimal: number): string {
  const f = formatOdds(decimal);
  return f === "Evens" ? "even money" : f;
}

export interface MarketRunner {
  horse_id: string;
  /** Null before the weights are published; the market assumes a level weight then. */
  weight_lb: number | null;
  jockey_id: string | null;
}

export interface Price {
  horse_id: string;
  /** The market's fair chance, before the overround; the field sums to 1. */
  probability: number;
  /** The price as a decimal (7/2 is 4.5), on the ladder. */
  decimal: number;
  /** The price as the ladder writes it. */
  fraction: string;
  /** F for the favourite, JF for joint, CF for co-favourites (three or more). */
  favourite: "F" | "JF" | "CF" | null;
  /** 1 for the shortest price. */
  rank: number;
}

/**
 * The market for a race: a price for every runner given, from the public view alone.
 * Pure for the world, the race and the runners.
 */
export function marketFor(
  world: World,
  race: Race,
  course: Course,
  going: GoingIndex,
  runners: readonly MarketRunner[],
): Price[] {
  if (runners.length === 0) return [];
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  const stables = new Map(world.stables.map((s) => [s.id, s]));
  const rng = createRng(`${world.seed}/market:${race.id}`);
  const ratings = runners.map((r) => {
    const horse = horses.get(r.horse_id);
    if (!horse) return 0;
    // The paper's view of the horse, at the race's trip, going and weight.
    const believed = pointEstimate(pressEstimate(horse, world.runs));
    const rating = effectiveRating(
      {
        true_attributes: believed,
        state: {
          ...horse.state,
          fitness: ODDS.publicFitness,
          fatigue: ODDS.publicFatigue,
          freshness: ODDS.publicFreshness,
          form_cycle: 0,
        },
        weight_lb: r.weight_lb ?? ODDS.defaultWeightLb,
      },
      course,
      going,
      race.distance_f,
      0,
    ).rating;
    const jockey = r.jockey_id ? people.get(r.jockey_id) : undefined;
    const jockeyLb = jockey ? ((jockey.reputation - 50) / 100) * ODDS.jockeyLbRange : 0;
    const yard = stables.get(horse.stable_id ?? "");
    const yardLb = yard ? ((yard.reputation - 50) / 100) * ODDS.yardLbRange : 0;
    const noise = rng.fork(`noise:${horse.id}`).normal(0, ODDS.noiseSdLb);
    return rating + jockeyLb + yardLb + noise;
  });
  const max = Math.max(...ratings);
  const weights = ratings.map((x) => Math.exp((x - max) / ODDS.softmaxLb));
  const sum = weights.reduce((a, b) => a + b, 0);
  const overround = ODDS.overroundBase + ODDS.overroundPerRunner * runners.length;
  const prices = runners.map((r, i) => {
    const probability = (weights[i] ?? 0) / sum;
    const decimal = ladderPrice(1 / (probability * overround));
    return { horse_id: r.horse_id, probability, decimal, fraction: formatOdds(decimal) };
  });
  const shortest = Math.min(...prices.map((p) => p.decimal));
  const atTop = prices.filter((p) => p.decimal === shortest).length;
  const tag = atTop === 1 ? "F" : atTop === 2 ? "JF" : "CF";
  const order = [...prices].sort(
    (a, b) => a.decimal - b.decimal || a.horse_id.localeCompare(b.horse_id),
  );
  return prices.map((p) => ({
    ...p,
    favourite: p.decimal === shortest ? tag : null,
    rank: order.indexOf(p) + 1,
  }));
}

/** The favourite's horse id (the first by id when joint), or null for an empty market. */
export function favouriteOf(prices: readonly Price[]): string | null {
  const top = prices
    .filter((p) => p.favourite !== null)
    .sort((a, b) => a.horse_id.localeCompare(b.horse_id));
  return top[0]?.horse_id ?? null;
}
