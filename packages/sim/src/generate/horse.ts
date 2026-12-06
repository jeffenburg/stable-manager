import { names as defaultNames, type NameLists } from "@stable/content";
import type { Rng } from "../rng";
import type {
  Archetype,
  DevelopmentCurve,
  Estimate,
  Horse,
  HorseState,
  Id,
  PerceivedAttributes,
  RunningStyle,
  Sex,
  TrueAttributes,
} from "../schema";
import { markFromAbility, overallAbility, ratingFromAbility } from "./ability";
import {
  ARCHETYPES,
  type ArchetypeSpec,
  CHARACTER_KEYS,
  type Dist,
  maturityAt,
  PERFORMANCE_KEYS,
} from "./archetypes";
import { generateHorseName } from "./names";
import { drawQuirks } from "./quirks";
import { clamp, isoDate, normalClamped, round, weightedPick } from "./util";

export interface HorseGenContext {
  id: Id;
  owner_id: Id;
  stable_id: Id | null;
  /** Year the horse's age is reckoned from (flat horses age on 1 January). Default 2026. */
  season_year?: number;
  names?: NameLists;
}

/** Runs needed for a handicap mark. Mirrors Jurisdiction.rules.min_runs_for_mark for GB. */
const MIN_RUNS_FOR_MARK = 3;

/**
 * Generate one horse of the given archetype and age. Deterministic for a given
 * rng; each concern draws from its own fork so adding a draw to one block
 * never disturbs the others.
 */
export function generateHorse(
  rng: Rng,
  archetype: Archetype,
  age: number,
  ctx: HorseGenContext,
): Horse {
  if (!Number.isInteger(age) || age < 1 || age > 12) {
    throw new RangeError(`generateHorse: age must be an integer in 1..12, got ${age}`);
  }
  const spec = ARCHETYPES[archetype];
  const seasonYear = ctx.season_year ?? 2026;
  const nameLists = ctx.names ?? defaultNames;

  const identity = generateIdentity(rng.fork("identity"), age, seasonYear, nameLists);
  const drawn = generateTrueAttributes(rng.fork("attributes"), spec, age);
  // Quirks on a fork of their own (DESIGN.md §7; 5 Dec 2026), so no other draw moves.
  const trueAttributes = { ...drawn, quirks: drawQuirks(rng.fork("quirks"), drawn) };
  const ability = overallAbility(trueAttributes);
  const perceived = generatePerceived(rng.fork("perception"), trueAttributes, age);
  const state = generateState(rng.fork("state"), age, ability);
  const runningStyle = generateRunningStyle(rng.fork("style"), trueAttributes, state);
  const value = generateValue(rng.fork("value"), ability, age);

  return {
    id: ctx.id,
    name: identity.name,
    sex: identity.sex,
    dob: identity.dob,
    sire_text: identity.sire_text,
    dam_text: identity.dam_text,
    archetype,
    stable_id: ctx.stable_id,
    owner_id: ctx.owner_id,
    true_attributes: trueAttributes,
    perceived_attributes: perceived,
    state,
    running_style: runningStyle,
    headgear: [],
    status: "in_training",
    value,
  };
}

// ---------------------------------------------------------------------------

const PEDIGREE_SUFFIXES: ReadonlyArray<readonly [string, number]> = [
  ["GB", 55],
  ["IRE", 35],
  ["FR", 7],
  ["USA", 3],
];

function generateIdentity(rng: Rng, age: number, seasonYear: number, names: NameLists) {
  const name = generateHorseName(rng.fork("name"), names);
  const sire = `${rng.pick(names.horsePrefixes)} ${rng.pick(names.horseNouns)}`;
  const dam = `${rng.pick(names.horsePrefixes)} ${rng.pick(names.horseNouns)}`;
  const sire_text = `${sire} (${weightedPick(rng, PEDIGREE_SUFFIXES)})`;
  const dam_text = `${dam} (${weightedPick(rng, PEDIGREE_SUFFIXES)})`;
  // Thoroughbreds are foaled January to May, weighted toward the early months.
  const month = weightedPick(rng, [
    [1, 8],
    [2, 22],
    [3, 30],
    [4, 28],
    [5, 12],
  ] as const);
  const dob = isoDate(seasonYear - age, month, rng.int(1, 28));
  return { name, sire_text, dam_text, dob, sex: generateSex(rng, age) };
}

function generateSex(rng: Rng, age: number): Sex {
  // A yearling is a colt or a filly: nobody gelds one before it has been broken.
  if (age === 1) {
    return weightedPick(rng, [
      ["colt", 51],
      ["filly", 49],
    ] as const);
  }
  if (age <= 3) {
    return weightedPick(rng, [
      ["colt", 45],
      ["filly", 42],
      ["gelding", 13],
    ] as const);
  }
  if (age === 4) {
    return weightedPick(rng, [
      ["colt", 18],
      ["filly", 30],
      ["gelding", 52],
    ] as const);
  }
  return weightedPick(rng, [
    ["horse", 10],
    ["mare", 22],
    ["gelding", 68],
  ] as const);
}

function drawDist(rng: Rng, dist: Dist, min: number, max: number): number {
  return normalClamped(rng, dist.mean, dist.sd, min, max);
}

function generateTrueAttributes(rng: Rng, spec: ArchetypeSpec, age: number): TrueAttributes {
  const curve = weightedPick(
    rng,
    Object.entries(spec.development_curve) as Array<[DevelopmentCurve, number]>,
  );
  const maturity = clamp(maturityAt(curve, age) + rng.normal(0, 0.03), 0.5, 1.05);

  // Shared class factor: loads onto every performance attribute. The
  // idiosyncratic term is scaled so the marginal sd matches the spec.
  const classZ = rng.normal(0, 1);
  const load = spec.class_loading;
  const idio = Math.sqrt(1 - load * load);

  const mature = {} as Record<(typeof PERFORMANCE_KEYS)[number], number>;
  for (const key of PERFORMANCE_KEYS) {
    const { mean, sd } = spec.performance[key];
    mature[key] = clamp(mean + sd * (load * classZ + idio * rng.normal(0, 1)), 1, 100);
  }

  const character = {} as Record<(typeof CHARACTER_KEYS)[number], number>;
  for (const key of CHARACTER_KEYS) {
    character[key] = drawDist(rng, spec.character[key], 1, 100);
  }

  // Current ability is mature ability scaled by maturity. Gate and balance are
  // less age-dependent than the engine attributes.
  const current = (key: (typeof PERFORMANCE_KEYS)[number], ageSensitivity = 1) =>
    round(clamp(mature[key] * (1 - ageSensitivity * (1 - maturity)), 1, 100));

  // Trip preference drifts out as horses mature (DESIGN.md §5).
  const tripDrift = age > 3 ? (age - 3) * 0.25 : 0;

  const attrs: TrueAttributes = {
    quirks: [],
    speed: current("speed"),
    stamina: current("stamina"),
    acceleration: current("acceleration"),
    cruising: current("cruising"),
    gate: current("gate", 0.4),
    balance: current("balance", 0.4),
    temperament: character.temperament,
    courage: current("courage", 0.6),
    soundness: character.soundness,
    constitution: character.constitution,
    trainability: character.trainability,
    optimal_trip: round(
      clamp(rng.normal(spec.optimal_trip.mean, spec.optimal_trip.sd) + tripDrift, 5, 22),
      2,
    ),
    trip_tolerance: drawDist(rng, spec.trip_tolerance, 1, 100),
    going_pref: round(clamp(rng.normal(spec.going_pref.mean, spec.going_pref.sd), 1, 7), 2),
    going_tolerance: drawDist(rng, spec.going_tolerance, 1, 100),
    surface_pref: {
      turf: round(
        clamp(rng.normal(spec.surface_pref.turf.mean, spec.surface_pref.turf.sd), 0, 1),
        2,
      ),
      aw: round(clamp(rng.normal(spec.surface_pref.aw.mean, spec.surface_pref.aw.sd), 0, 1), 2),
      dirt: round(
        clamp(rng.normal(spec.surface_pref.dirt.mean, spec.surface_pref.dirt.sd), 0, 1),
        2,
      ),
    },
    handedness_pref: round(clamp(rng.normal(0, 0.25), -1, 1), 2),
    potential: 50, // placeholder, set below from mature ability
    development_curve: curve,
  };

  // Potential is the ceiling: mature ability plus a little that training can add.
  const matureAttrs: TrueAttributes = {
    ...attrs,
    speed: round(mature.speed),
    stamina: round(mature.stamina),
    acceleration: round(mature.acceleration),
    cruising: round(mature.cruising),
    courage: round(mature.courage),
  };
  attrs.potential = round(clamp(overallAbility(matureAttrs) + rng.normal(2, 2.5), 1, 100));

  return attrs;
}

/**
 * Initial perception width by age: a two-year-old is a mystery (±15); an
 * eight-year-old handicapper is an open book (±3). DESIGN.md §5.
 */
export function initialPerceptionSd(age: number): number {
  return clamp(15 - 2.5 * (age - 2), 3, 15);
}

function estimate(rng: Rng, truth: number, sd: number, min: number, max: number): Estimate {
  return {
    mean: round(clamp(truth + rng.normal(0, sd), min, max), 2),
    sd: round(sd, 2),
  };
}

/**
 * Initial perception for the stable that holds the horse at generation time.
 *
 * TODO(perception): this is the holder's view only. When a horse changes stable
 * the new yard must re-initialise perception from the public record (form,
 * mark, pedigree text) with a wide sd, not inherit this block. Replace with a
 * per-perceiver table per DESIGN.md §16 `horse_perception` (see the TODO on
 * HorseSchema.perceived_attributes).
 */
function generatePerceived(rng: Rng, t: TrueAttributes, age: number): PerceivedAttributes {
  const sd = initialPerceptionSd(age);
  const attr = (truth: number) => estimate(rng, truth, sd, 1, 100);
  const curveConfidence = 0.5 + 0.4 * (1 - sd / 15);
  const curveRest = round((1 - curveConfidence) / 2, 3);
  const dc = { early: curveRest, normal: curveRest, late: curveRest };
  dc[t.development_curve] = round(curveConfidence, 3);

  return {
    quirks: [],
    speed: attr(t.speed),
    stamina: attr(t.stamina),
    acceleration: attr(t.acceleration),
    cruising: attr(t.cruising),
    gate: attr(t.gate),
    balance: attr(t.balance),
    temperament: attr(t.temperament),
    courage: attr(t.courage),
    soundness: attr(t.soundness),
    constitution: attr(t.constitution),
    trainability: attr(t.trainability),
    optimal_trip: estimate(rng, t.optimal_trip, sd / 10, 5, 22),
    trip_tolerance: attr(t.trip_tolerance),
    going_pref: estimate(rng, t.going_pref, sd / 15, 1, 7),
    going_tolerance: attr(t.going_tolerance),
    handedness_pref: estimate(rng, t.handedness_pref, sd / 50, -1, 1),
    potential: attr(t.potential),
    surface_pref: {
      turf: estimate(rng, t.surface_pref.turf, sd / 60, 0, 1),
      aw: estimate(rng, t.surface_pref.aw, sd / 60, 0, 1),
      dirt: estimate(rng, t.surface_pref.dirt, sd / 60, 0, 1),
    },
    development_curve: dc,
  };
}

function generateState(rng: Rng, age: number, ability: number): HorseState {
  const runs_count =
    age === 1 ? 0 : age === 2 ? rng.int(0, 2) : age === 3 ? rng.int(2, 9) : rng.int(6, 25);
  const mark =
    runs_count >= MIN_RUNS_FOR_MARK
      ? clamp(markFromAbility(ability) + Math.round(rng.normal(0, 4)), 0, 140)
      : null;
  // Each past run was a win with a probability that rises with ability (~10% at 50).
  const winChance = clamp(0.06 + (ability - 40) / 250, 0.02, 0.3);
  let wins = 0;
  for (let i = 0; i < runs_count; i++) if (rng.next() < winChance) wins++;
  // Pattern wins: only the best horses have any, and the level follows the mark.
  const pattern_wins = { group1: 0, group2: 0, group3: 0, listed: 0 };
  const markForWins = mark ?? 0;
  for (let i = 0; i < wins; i++) {
    const r = rng.next();
    if (markForWins >= 115 && r < 0.4) pattern_wins.group1++;
    else if (markForWins >= 108 && r < 0.5) pattern_wins.group2++;
    else if (markForWins >= 102 && r < 0.6) pattern_wins.group3++;
    else if (markForWins >= 96 && r < 0.7) pattern_wins.listed++;
  }

  return {
    fitness: normalClamped(rng, 60, 15, 20, 95),
    fatigue: normalClamped(rng, 20, 12, 0, 60),
    freshness: normalClamped(rng, 75, 12, 30, 100),
    condition: normalClamped(rng, 85, 8, 50, 100),
    injuries: [],
    form_cycle: normalClamped(rng, 0, 1.5, -5, 5),
    handicap_marks: [
      {
        jurisdiction: "GB",
        code: "flat",
        mark,
        runs_count,
        wins,
        pattern_wins,
        last_assessed: null,
        history: [],
      },
    ],
  };
}

function generateRunningStyle(rng: Rng, t: TrueAttributes, state: HorseState): RunningStyle {
  const runs = state.handicap_marks[0]?.runs_count ?? 0;
  if (runs === 0) return "unknown";
  const front = Math.max(1, t.gate + t.cruising - 80);
  const back = Math.max(1, t.acceleration - 30);
  return weightedPick(rng, [
    ["front_runner", front * 0.6],
    ["prominent", front + 20],
    ["mid_division", 40],
    ["hold_up", back],
  ] as const);
}

const AGE_VALUE_FACTOR: readonly number[] = [1.3, 1.1, 1.0, 0.8, 0.6, 0.45, 0.35, 0.3, 0.25];

/**
 * The market's value for a horse of this ability and age, before noise (DESIGN.md §10 "Horse
 * valuation"; rescaled to real money 4 Dec 2026): £15,000 for a four-year-old rated 70,
 * doubling every ten pounds of rating (rated 60 £7,500, 80 £30,000, 100 £120,000, 125 about
 * £680,000), more for a two- or three-year-old with time on its side, less with age.
 */
export const VALUE = {
  atRating70: 15_000,
  doublingLb: 10,
} as const;

export function valueFromAbility(ability: number, age: number): number {
  const ageFactor = AGE_VALUE_FACTOR[clamp(age - 2, 0, AGE_VALUE_FACTOR.length - 1)] ?? 0.25;
  const rating = ratingFromAbility(ability);
  return VALUE.atRating70 * 2 ** ((rating - 70) / VALUE.doublingLb) * ageFactor;
}

/** The old value, cheap by three to five times: kept only to upgrade older saves (§15). */
export function legacyValueFromAbility(ability: number, age: number): number {
  const ageFactor = AGE_VALUE_FACTOR[clamp(age - 2, 0, AGE_VALUE_FACTOR.length - 1)] ?? 0.25;
  return 1500 * Math.exp((ability - 40) / 10) * ageFactor;
}

function generateValue(rng: Rng, ability: number, age: number): number {
  const raw = valueFromAbility(ability, age) * (1 + rng.normal(0, 0.15));
  return Math.max(500, Math.round(raw / 100) * 100);
}
