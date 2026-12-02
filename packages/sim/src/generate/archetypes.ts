import type { Archetype, DevelopmentCurve } from "../schema";

/**
 * Horse archetypes (DESIGN.md §5 "Archetypes"). Each is a set of correlated
 * attribute distributions so horses feel like types rather than random vectors.
 *
 * Correlation model (see generateHorse): one shared "class" factor is drawn
 * per horse and loaded onto the performance attributes, so a good horse tends
 * to be good across the board; the archetype means set the *shape* (speed vs
 * stamina, trip, going). Marginal sds are preserved.
 *
 * All numbers here are tuning constants. Changes go in TUNING.md.
 */

export interface Dist {
  mean: number;
  sd: number;
}

export const PERFORMANCE_KEYS = [
  "speed",
  "stamina",
  "acceleration",
  "cruising",
  "gate",
  "balance",
  "courage",
] as const;
export type PerformanceKey = (typeof PERFORMANCE_KEYS)[number];

export const CHARACTER_KEYS = ["temperament", "soundness", "constitution", "trainability"] as const;
export type CharacterKey = (typeof CHARACTER_KEYS)[number];

export interface ArchetypeSpec {
  key: Archetype;
  label: string;
  /** Relative frequency in a generic population of horses in training. */
  weight: number;
  /** Means at full maturity, before the class factor. */
  performance: Record<PerformanceKey, Dist>;
  character: Record<CharacterKey, Dist>;
  optimal_trip: Dist;
  trip_tolerance: Dist;
  going_pref: Dist;
  going_tolerance: Dist;
  surface_pref: { turf: Dist; aw: Dist; dirt: Dist };
  development_curve: Record<DevelopmentCurve, number>;
  /** 0–1. How strongly the performance attributes move together. */
  class_loading: number;
}

const d = (mean: number, sd: number): Dist => ({ mean, sd });

const basePerformance: Record<PerformanceKey, Dist> = {
  speed: d(50, 12),
  stamina: d(50, 12),
  acceleration: d(50, 12),
  cruising: d(50, 12),
  gate: d(50, 12),
  balance: d(50, 12),
  courage: d(50, 14),
};

const baseCharacter: Record<CharacterKey, Dist> = {
  temperament: d(55, 15),
  soundness: d(55, 15),
  constitution: d(55, 15),
  trainability: d(50, 15),
};

const turfHorse = { turf: d(0.8, 0.1), aw: d(0.55, 0.15), dirt: d(0.35, 0.15) };

function spec(
  key: Archetype,
  label: string,
  weight: number,
  overrides: Partial<
    Omit<ArchetypeSpec, "key" | "label" | "weight" | "performance" | "character">
  > & {
    performance?: Partial<Record<PerformanceKey, Dist>>;
    character?: Partial<Record<CharacterKey, Dist>>;
  },
): ArchetypeSpec {
  return {
    key,
    label,
    weight,
    performance: { ...basePerformance, ...overrides.performance },
    character: { ...baseCharacter, ...overrides.character },
    optimal_trip: overrides.optimal_trip ?? d(9, 2),
    trip_tolerance: overrides.trip_tolerance ?? d(50, 15),
    // Most horses handle most ground: preferences cluster on good (3–5) with a wide
    // curve. Only the mudlark and the fast-ground horse sit off-centre and narrow
    // (TUNING.md step 5 change 7).
    going_pref: overrides.going_pref ?? d(4, 0.5),
    going_tolerance: overrides.going_tolerance ?? d(60, 12),
    surface_pref: overrides.surface_pref ?? turfHorse,
    development_curve: overrides.development_curve ?? { early: 0.25, normal: 0.55, late: 0.2 },
    class_loading: overrides.class_loading ?? 0.6,
  };
}

export const ARCHETYPES: Record<Archetype, ArchetypeSpec> = {
  speedy_2yo: spec("speedy_2yo", "Speedy two-year-old", 10, {
    performance: { speed: d(58, 10), acceleration: d(58, 10), gate: d(60, 10), stamina: d(36, 9) },
    character: { trainability: d(55, 12) },
    optimal_trip: d(5.5, 0.5),
    trip_tolerance: d(35, 10),
    development_curve: { early: 0.8, normal: 0.2, late: 0 },
  }),
  sprinter: spec("sprinter", "Sprinter", 14, {
    performance: { speed: d(64, 10), acceleration: d(56, 11), stamina: d(38, 9), gate: d(58, 11) },
    optimal_trip: d(5.75, 0.6),
    trip_tolerance: d(40, 12),
    development_curve: { early: 0.4, normal: 0.5, late: 0.1 },
  }),
  miler: spec("miler", "Miler", 20, {
    performance: {
      speed: d(54, 10),
      stamina: d(52, 10),
      acceleration: d(55, 11),
      cruising: d(54, 11),
    },
    optimal_trip: d(8, 0.6),
    trip_tolerance: d(50, 12),
  }),
  middle_distance: spec("middle_distance", "Middle-distance horse", 18, {
    performance: { speed: d(49, 10), stamina: d(60, 10), cruising: d(57, 11), courage: d(54, 13) },
    optimal_trip: d(11, 1),
    trip_tolerance: d(52, 12),
    development_curve: { early: 0.15, normal: 0.6, late: 0.25 },
  }),
  stayer: spec("stayer", "Stayer", 8, {
    performance: {
      speed: d(42, 10),
      stamina: d(70, 9),
      cruising: d(62, 10),
      acceleration: d(42, 11),
    },
    optimal_trip: d(15.5, 1.8),
    trip_tolerance: d(55, 12),
    development_curve: { early: 0.05, normal: 0.45, late: 0.5 },
  }),
  mudlark: spec("mudlark", "Mudlark", 7, {
    performance: { stamina: d(58, 10), balance: d(58, 10), courage: d(56, 12) },
    optimal_trip: d(10, 2.2),
    going_pref: d(6, 0.5),
    going_tolerance: d(32, 10),
  }),
  fast_ground: spec("fast_ground", "Fast-ground horse", 5, {
    performance: { speed: d(56, 10), balance: d(54, 10) },
    optimal_trip: d(8, 2),
    going_pref: d(2.5, 0.5),
    going_tolerance: d(35, 10),
  }),
  all_weather_specialist: spec("all_weather_specialist", "All-weather specialist", 8, {
    performance: { cruising: d(56, 10), gate: d(56, 11) },
    optimal_trip: d(8, 1.8),
    going_tolerance: d(60, 12),
    surface_pref: { turf: d(0.45, 0.12), aw: d(0.88, 0.08), dirt: d(0.6, 0.15) },
  }),
  quirky_talent: spec("quirky_talent", "Quirky talent", 4, {
    performance: { speed: d(60, 11), acceleration: d(62, 11), courage: d(38, 12) },
    character: { temperament: d(28, 10), trainability: d(42, 14) },
    optimal_trip: d(8.5, 2),
    development_curve: { early: 0.2, normal: 0.45, late: 0.35 },
    class_loading: 0.7,
  }),
  iron_horse: spec("iron_horse", "Iron horse", 6, {
    performance: { speed: d(50, 9), stamina: d(54, 9), cruising: d(56, 9), courage: d(62, 10) },
    character: { soundness: d(86, 7), constitution: d(85, 7), temperament: d(78, 9) },
    optimal_trip: d(9.5, 2),
    trip_tolerance: d(68, 10),
    going_tolerance: d(66, 10),
    development_curve: { early: 0.15, normal: 0.6, late: 0.25 },
    class_loading: 0.5,
  }),
  generic: spec("generic", "Generic", 5, {
    optimal_trip: d(9, 2.5),
  }),
};

export const ARCHETYPE_LIST: readonly ArchetypeSpec[] = Object.values(ARCHETYPES);

/** Weighted (archetype, weight) pairs for picking an archetype in a population. */
export const ARCHETYPE_WEIGHTS: ReadonlyArray<readonly [Archetype, number]> = ARCHETYPE_LIST.map(
  (a) => [a.key, a.weight] as const,
);

/**
 * Fraction of mature ability shown at each age (2–10) per development curve
 * (DESIGN.md §5 "Development and ageing"). Index 0 is age 2.
 */
export const MATURITY: Record<DevelopmentCurve, readonly number[]> = {
  early: [0.86, 0.96, 1.0, 0.99, 0.96, 0.92, 0.88, 0.84, 0.8],
  normal: [0.74, 0.88, 0.97, 1.0, 0.98, 0.95, 0.91, 0.87, 0.83],
  late: [0.62, 0.8, 0.92, 0.98, 1.0, 0.98, 0.95, 0.91, 0.87],
};

export function maturityAt(curve: DevelopmentCurve, age: number): number {
  const table = MATURITY[curve];
  const idx = clampIndex(age - 2, table.length);
  return table[idx] ?? 1;
}

function clampIndex(i: number, length: number): number {
  return i < 0 ? 0 : i >= length ? length - 1 : i;
}
