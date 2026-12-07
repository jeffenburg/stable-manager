import { pointEstimate } from "../perception/estimate";
import { pressEstimate } from "../perception/press";
import { createRng } from "../rng";
import type { Course, GoingIndex, IsoDate, Race, Run, World } from "../schema";
import { daysBetween } from "../time/date";
import { relativeDelta } from "./handicapper";
import { effectiveRating } from "./rating";

/**
 * The betting market (DESIGN.md §7 "The market"; decided 4 Dec 2026). Every race has
 * prices. They start from a public view (the press estimate from form and the official rating,
 * the going, the weights, recent form, the jockey's and the yard's standing) and, for a rival's
 * horse, move half the way to how good it really is, as the ring does; the player's horses are
 * priced on the public record alone, so a horse the yard knows is cherry ripe can still be a
 * price, and that stays the trainer's edge. Pure and seeded on `${world.seed}/market:${race.id}`, with the
 * noise forked per horse, so a non-runner never moves another horse's price.
 */

export const ODDS = {
  /**
   * Public ratings to win chances (calibrated 4 Dec 2026 on twelve weeks of a world, 1,313
   * races, by log loss against the winners): a softmax with this many lb per e-fold, blended
   * with this share of an even split across the field, the market's humility about what it
   * cannot see (fitness, the day, the luck in running). At 4 lb and no blend the market priced
   * its favourites at 45% when they won 24%, and a fifth of runners at 100/1 or longer.
   */
  softmaxLb: 5,
  evenShare: 0.01,
  /**
   * The ring knows a bit (decided 4 Dec 2026): a rival's market rating is this share of the
   * way from the public view to how good the horse really is today (fitness included, the
   * day's luck not), the money from the gallops, the yards and the bookmakers' own judges. The
   * player's horses are priced on the public record alone, so a fit horse of theirs can still
   * be a price. Fitted with the softmax and the even share above on twelve weeks of a world.
   */
  ringKnows: 0.5,
  /** Recent form: the last this many runs within this many days, read against their fields. */
  formRuns: 3,
  formDays: 120,
  /**
   * Pounds of public rating per pound the recent runs showed above or below the mark (fitted
   * with the softmax: 0.5 beat 0 and 1). Days since the last run were tried as a fitness guess
   * and added nothing, so the market does not use them.
   */
  formWeight: 0.5,
  /** The longest price the book lays: 200/1, and 500/1 only for a no-hoper in a Group 1. */
  maxDecimal: 201,
  maxDecimalGroup1: 501,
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
  return pricesFromRatings(race, runners, marketRatings(world, race, course, going, runners));
}

/**
 * The market's rating for each runner: the public view, and for a rival's horse that view
 * moved `ringKnows` of the way to its true rating today (the engine's, without the day's luck
 * or the form cycle); the player's horses on the public view alone.
 */
export function marketRatings(
  world: World,
  race: Race,
  course: Course,
  going: GoingIndex,
  runners: readonly MarketRunner[],
): number[] {
  const pub = publicRatings(world, race, course, going, runners);
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  return runners.map((r, i) => {
    const p = pub[i] ?? 0;
    const horse = horses.get(r.horse_id);
    if (!horse || horse.stable_id === world.player_stable_id) return p;
    const truth = effectiveRating(
      {
        true_attributes: horse.true_attributes,
        state: { ...horse.state, form_cycle: 0 },
        weight_lb: r.weight_lb ?? ODDS.defaultWeightLb,
      },
      course,
      going,
      race.distance_f,
      0,
    ).rating;
    return (1 - ODDS.ringKnows) * p + ODDS.ringKnows * truth;
  });
}

/** The market's public rating for each runner, in lb: what the paper can see, and a little noise. */
export function publicRatings(
  world: World,
  race: Race,
  course: Course,
  going: GoingIndex,
  runners: readonly MarketRunner[],
): number[] {
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const runsByRace = runsByRaceOf(world);
  const wanted = new Set(runners.map((r) => r.horse_id));
  const runsByHorse = new Map<string, Run[]>();
  for (const r of world.runs) {
    if (!wanted.has(r.horse_id)) continue;
    const list = runsByHorse.get(r.horse_id);
    if (list) list.push(r);
    else runsByHorse.set(r.horse_id, [r]);
  }
  const marks = flatMarks(world);
  const people = new Map(world.people.map((p) => [p.id, p]));
  const stables = new Map(world.stables.map((s) => [s.id, s]));
  const rng = createRng(`${world.seed}/market:${race.id}`);
  const ratings = runners.map((r) => {
    const horse = horses.get(r.horse_id);
    if (!horse) return 0;
    // The paper's view of the horse, at the race's trip, going and weight.
    // The level alone (`shape: false`), as before the paper read make-up (7 Dec 2026), from the
    // horse's own runs, grouped once: the same reading as from every run, without scanning the
    // season's runs for each runner (7 Dec 2026).
    const believed = pointEstimate(
      pressEstimate(horse, runsByHorse.get(horse.id) ?? [], { shape: false }),
    );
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
    const formLb =
      ODDS.formWeight * publicForm(world, horse.id, race, runsByRace, marks, runsByHorse).shown;
    return rating + jockeyLb + yardLb + noise + formLb;
  });
  return ratings;
}

/** Every horse's flat mark, for reading form against the field. */
function flatMarks(world: World): Map<string, number | null> {
  return new Map(
    world.horses.map((h) => [
      h.id,
      h.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null,
    ]),
  );
}

/** Every run by race, for reading form against the field. */
function runsByRaceOf(world: World): Map<string, Run[]> {
  const out = new Map<string, Run[]>();
  for (const r of world.runs) {
    const list = out.get(r.race_id);
    if (list) list.push(r);
    else out.set(r.race_id, [r]);
  }
  return out;
}

/**
 * What the public record says about a horse's recent form (4 Dec 2026): the mean of its last
 * runs read against their fields (pounds above or below its mark; 0 with none), and the days
 * since it last ran (null when it never has).
 */
export function publicForm(
  world: World,
  horseId: string,
  race: Race,
  runsByRace: ReadonlyMap<string, readonly Run[]>,
  marks: ReadonlyMap<string, number | null> = flatMarks(world),
  /** Runs grouped by horse, so a race's runners do not each scan every run in the world. */
  runsByHorse?: ReadonlyMap<string, readonly Run[]>,
): { shown: number; daysOff: number | null } {
  const raceDate: IsoDate =
    world.fixtures.find((f) => f.id === race.fixture_id)?.date ?? world.current_date;
  const mine = (runsByHorse?.get(horseId) ?? world.runs.filter((r) => r.horse_id === horseId))
    .filter((r) => r.date < raceDate)
    .sort((a, b) => b.date.localeCompare(a.date));
  const last = mine[0];
  if (!last) return { shown: 0, daysOff: null };
  const markOf = (id: string) => marks.get(id) ?? null;
  const readings = mine
    .filter((r) => daysBetween(r.date, raceDate) <= ODDS.formDays)
    .slice(0, ODDS.formRuns)
    .map((r) => relativeDelta(r, runsByRace.get(r.race_id) ?? [r], markOf))
    .filter((x): x is number => x !== null);
  const shown = readings.length > 0 ? readings.reduce((a, b) => a + b, 0) / readings.length : 0;
  return { shown, daysOff: daysBetween(last.date, raceDate) };
}

/** Public ratings to prices: the chances, the book, the ladder and the favourite. */
export function pricesFromRatings(
  race: Race,
  runners: readonly MarketRunner[],
  ratings: readonly number[],
): Price[] {
  const max = Math.max(...ratings);
  const weights = ratings.map((x) => Math.exp((x - max) / ODDS.softmaxLb));
  const sum = weights.reduce((a, b) => a + b, 0);
  const overround = ODDS.overroundBase + ODDS.overroundPerRunner * runners.length;
  const prices = runners.map((r, i) => {
    const probability =
      (1 - ODDS.evenShare) * ((weights[i] ?? 0) / sum) + ODDS.evenShare / runners.length;
    const cap = race.pattern_level === "group1" ? ODDS.maxDecimalGroup1 : ODDS.maxDecimal;
    const decimal = Math.min(cap, ladderPrice(1 / (probability * overround)));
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
