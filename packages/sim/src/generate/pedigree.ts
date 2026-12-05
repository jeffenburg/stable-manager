import { names as defaultNames } from "@stable/content";
import { createRng, type Rng } from "../rng";
import type { Archetype, Horse, World } from "../schema";
import { overallAbility } from "./ability";
import { ARCHETYPE_WEIGHTS, ARCHETYPES } from "./archetypes";
import { valueFromAbility } from "./horse";
import { generateHorseName } from "./names";
import { weightedPick } from "./util";

/**
 * Pedigree (DESIGN.md §11 "Shopping with a brief", part 1; 5 Dec 2026): sires and dams are
 * causes, not labels. A stallion has a grade, the trip his stock want and how forward they
 * are; a dam has a class and a trip from her racing record. A sale horse's type is drawn
 * towards its pedigree's trip, its quality moves with the sire's grade and the dam's class,
 * and the public reads of both are what a catalogue prints. Used by both sales.
 */
export const PEDIGREE = {
  stallions: 60,
  /** Potential points per standard unit of a sire's grade, and of a dam's class. */
  sireEffect: 2.5,
  damEffect: 1.5,
  /** How sharply a pedigree's trip picks the type: closeness sd in furlongs. */
  tripSd: 1.8,
  /** How far the horse's own trip is pulled to its pedigree's. */
  tripPull: 0.35,
  /** The generated two-year-olds' potential, for the catalogue's expectation. */
  centre: 54.4,
  /**
   * The sire's share of a pedigree's trip, and the dams' trips (5 Dec 2026: an even mean of
   * the two, dams about 9½f, pulled every pedigree to the middle: 8% sprint).
   */
  sireShare: 0.6,
  damTrip: 8.5,
  damTripSd: 2.2,
  /** Pedigree types by trip: under 7½f sprint, under 9¾f mile, under 12f middle, then staying. */
  sprintBelow: 7.5,
  mileBelow: 9.75,
  middleBelow: 12,
} as const;

export type Precocity = "early" | "normal" | "late";
export type PedigreeType = "sprint" | "mile" | "middle" | "staying";

export interface Stallion {
  /** "Golden Harbour (IRE)" */
  name: string;
  /** Hidden grade in standard units: better sires cover more mares and get better stock. */
  grade: number;
  /** The trip his stock want, in furlongs: public, as stud books print it. */
  trip: number;
  precocity: Precocity;
}

export interface DamProfile {
  name: string;
  /** Her class in standard units, from her racing record. */
  class: number;
  trip: number;
}

const SUFFIXES: ReadonlyArray<readonly [string, number]> = [
  ["GB", 50],
  ["IRE", 35],
  ["FR", 8],
  ["USA", 7],
];

/** The kinds of stallion on a roster: their trip and how forward their stock are. */
const SIRE_KINDS: ReadonlyArray<
  readonly [{ trip: number; sd: number; lean: Precocity[] }, number]
> = [
  [{ trip: 6, sd: 0.5, lean: ["early", "early", "normal"] }, 22],
  [{ trip: 8, sd: 0.7, lean: ["early", "normal", "normal"] }, 32],
  [{ trip: 10.5, sd: 0.9, lean: ["normal", "normal", "late"] }, 30],
  [{ trip: 14, sd: 1.5, lean: ["normal", "late", "late"] }, 16],
];

const rosters = new Map<string, Stallion[]>();

/**
 * The world's stallion roster: sixty stallions made from the seed alone, so it is the same for
 * the life of the world whatever horses come and go (DESIGN.md §11). Best first.
 */
export function stallionRoster(seed: string): Stallion[] {
  const cached = rosters.get(seed);
  if (cached) return cached;
  const rng = createRng(`${seed}/stallions`);
  const roster: Stallion[] = [];
  const used = new Set<string>();
  for (let i = 0; roster.length < PEDIGREE.stallions && i < PEDIGREE.stallions * 4; i++) {
    const r = rng.fork(`stallion:${i}`);
    // A stallion has a plain name: one word or two, never a joke or a phrase.
    const pattern = r.fork("pattern").next() < 0.5 ? "single" : "two_words";
    const base = generateHorseName(r.fork("name"), defaultNames, pattern);
    if (used.has(base)) continue;
    used.add(base);
    const kind = weightedPick(r.fork("kind"), SIRE_KINDS);
    roster.push({
      name: `${base} (${weightedPick(r.fork("suffix"), SUFFIXES)})`,
      grade: r.fork("grade").normal(0, 1),
      trip: round2(Math.min(16, Math.max(5, r.fork("trip").normal(kind.trip, kind.sd)))),
      precocity: kind.lean[r.fork("lean").int(0, kind.lean.length - 1)] ?? "normal",
    });
  }
  roster.sort((a, b) => b.grade - a.grade || (a.name < b.name ? -1 : 1));
  rosters.set(seed, roster);
  return roster;
}

/** How many mares a sire covers: the better, the more. */
export function bookWeight(s: Stallion): number {
  return Math.exp(0.6 * s.grade);
}

/** The roster's mean grade over the mares it covers: lifts are centred on it. */
export function meanBookGrade(roster: readonly Stallion[]): number {
  let n = 0;
  let w = 0;
  for (const s of roster) {
    n += s.grade * bookWeight(s);
    w += bookWeight(s);
  }
  return w === 0 ? 0 : n / w;
}

/**
 * A sire for a mare: the better covering more. `forward` weights early stallions up and
 * late ones down, for the career-start sale's unraced two-year-olds (a spring sale buys
 * horses to run this year).
 */
export function pickSire(rng: Rng, roster: readonly Stallion[], forward = false): Stallion {
  const weight = (s: Stallion) =>
    bookWeight(s) *
    (forward ? (s.precocity === "early" ? 2.5 : s.precocity === "late" ? 0.3 : 1) : 1);
  let total = 0;
  for (const s of roster) total += weight(s);
  let r = rng.next() * total;
  for (const s of roster) {
    r -= weight(s);
    if (r <= 0) return s;
  }
  return roster[roster.length - 1] as Stallion;
}

/** A dam's class and trip, from her name and the seed: the same wherever she appears. */
export function damProfile(seed: string, name: string): DamProfile {
  const rng = createRng(`${seed}/dam:${name}`);
  return {
    name,
    class: round2(rng.fork("class").normal(0, 1)),
    trip: round2(
      Math.min(16, Math.max(5, rng.fork("trip").normal(PEDIGREE.damTrip, PEDIGREE.damTripSd))),
    ),
  };
}

/** The trip a pedigree points to: the sire's and the dam's, the sire counting for more. */
export function pedigreeTrip(sire: Stallion, dam: DamProfile): number {
  return PEDIGREE.sireShare * sire.trip + (1 - PEDIGREE.sireShare) * dam.trip;
}

export function pedigreeType(trip: number): PedigreeType {
  return trip < PEDIGREE.sprintBelow
    ? "sprint"
    : trip < PEDIGREE.mileBelow
      ? "mile"
      : trip < PEDIGREE.middleBelow
        ? "middle"
        : "staying";
}

export const PEDIGREE_TYPE_WORDS: Record<PedigreeType, string> = {
  sprint: "sprint",
  mile: "mile",
  middle: "middle-distance",
  staying: "staying",
};

/**
 * A type for a horse of this pedigree: the usual mix by age (as `pickArchetype`), weighted to
 * the types whose trip is near the pedigree's, and to forward types for an early sire.
 */
export function pickPedigreeArchetype(
  rng: Rng,
  age: number,
  trip: number,
  precocity: Precocity,
): Archetype {
  const weights = ARCHETYPE_WEIGHTS.map(([key, w]) => {
    let x = w;
    if (key === "speedy_2yo") x = age <= 2 ? w * 3 : age === 3 ? w : 0;
    if (key === "stayer" && age <= 2) x = w * 0.3;
    const d = ARCHETYPES[key].optimal_trip.mean - trip;
    x *= Math.exp(-(d * d) / (2 * PEDIGREE.tripSd ** 2));
    const curve = ARCHETYPES[key].development_curve;
    if (precocity === "early") x *= 0.6 + curve.early * 1.6;
    if (precocity === "late") x *= 0.6 + curve.late * 1.6;
    return [key, x] as const;
  });
  return weightedPick(rng, weights);
}

/**
 * A horse made to its pedigree: the sire's and dam's names, its trip pulled towards theirs,
 * and its quality moved by the sire's grade and the dam's class (centred on the roster), its
 * value restated from the new ability.
 */
export function applyPedigree(
  horse: Horse,
  sire: Stallion,
  dam: DamProfile,
  meanGrade: number,
  age: number,
): Horse {
  const t = horse.true_attributes;
  const lift = PEDIGREE.sireEffect * (sire.grade - meanGrade) + PEDIGREE.damEffect * dam.class;
  const trip = t.optimal_trip + PEDIGREE.tripPull * (pedigreeTrip(sire, dam) - t.optimal_trip);
  const at = (x: number) => round2(Math.min(100, Math.max(1, x)));
  const true_attributes = {
    ...t,
    speed: at(t.speed + lift),
    stamina: at(t.stamina + lift),
    acceleration: at(t.acceleration + lift),
    cruising: at(t.cruising + lift),
    potential: at(t.potential + lift),
    optimal_trip: round2(Math.min(22, Math.max(5, trip))),
  };
  return {
    ...horse,
    sire_text: sire.name,
    dam_text: dam.name,
    true_attributes,
    value: Math.round(valueFromAbility(overallAbility(true_attributes), Math.max(2, age))),
  };
}

/** What a pedigree says a yearling should be, on the potential scale: public, for estimates. */
export function pedigreeExpectation(sire: Stallion, dam: DamProfile, meanGrade: number): number {
  return (
    PEDIGREE.centre +
    PEDIGREE.sireEffect * (sire.grade - meanGrade) +
    PEDIGREE.damEffect * dam.class
  );
}

// ---- Words: what the catalogue prints.

/** "1m4f", "7f", "2m" */
export function furlongWords(f: number): string {
  const r = Math.round(f);
  const m = Math.floor(r / 8);
  const rest = r % 8;
  if (m === 0) return `${rest}f`;
  return rest === 0 ? `${m}m` : `${m}m${rest}f`;
}

/** "gets stayers · slow to mature" */
export function sireProfileWords(s: Stallion): string {
  const kind = {
    sprint: "gets sprinters",
    mile: "gets milers",
    middle: "gets middle-distance horses",
    staying: "gets stayers",
  }[pedigreeType(s.trip)];
  const lean =
    s.precocity === "early" ? " · early types" : s.precocity === "late" ? " · slow to mature" : "";
  return `${kind}${lean}`;
}

/** The dam's record in a phrase: "won a maiden over 1m2f", "a Listed winner over 7f". */
export function damRecordWords(d: DamProfile): string {
  const trip = furlongWords(d.trip);
  if (d.class < -1.1) return "unraced";
  if (d.class < -0.4) return "placed, never won";
  if (d.class < 0.3) return `won a maiden over ${trip}`;
  if (d.class < 1.0) return `won handicaps up to ${trip}`;
  if (d.class < 1.5) return `Listed-placed over ${trip}`;
  if (d.class < 2.0) return `a Listed winner over ${trip}`;
  return `won a Group 3 over ${trip}`;
}

export interface PedigreeWords {
  type: PedigreeType;
  /** "staying pedigree" */
  typeWords: string;
  /** "1m2f–1m6f" */
  tripWords: string;
  sire: string;
  dam: string;
}

/** A horse's pedigree as a catalogue prints it; null when its sire is not a known stallion. */
export function pedigreeWords(world: World, horse: Horse): PedigreeWords | null {
  const sire = sireOf(world, horse.sire_text);
  if (!sire) return null;
  const dam = damOf(world, horse.dam_text);
  const trip = pedigreeTrip(sire, dam);
  const type = pedigreeType(trip);
  return {
    type,
    typeWords: `${PEDIGREE_TYPE_WORDS[type]} pedigree`,
    tripWords: `${furlongWords(trip - 1)}–${furlongWords(trip + 1)}`,
    sire: sireProfileWords(sire),
    dam: damRecordWords(dam),
  };
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

// ---- Horses retired to stud and to the paddocks (DESIGN.md §11 "Retirement", 5 Dec 2026).

/** Years from retiring to a first crop at the sale: covered next spring, foaled, then sold. */
export const FIRST_CROP_AFTER = 3;

/** A retired horse's name as a pedigree carries it. */
export function studName(h: Horse): string {
  return `${h.name} (GB)`;
}

/** A stallion from the world: one of ours or the AI yards', retired to stud. */
function fromStud(h: Horse): Stallion {
  const t = h.true_attributes;
  return {
    name: studName(h),
    grade: (t.potential - PEDIGREE.centre) / 8,
    trip: t.optimal_trip,
    precocity: t.development_curve,
  };
}

/** A broodmare from the world: her class from her best rating, her trip her own. */
function fromPaddocks(h: Horse): DamProfile {
  const record = h.state.handicap_marks.find((m) => m.code === "flat");
  const best = Math.max(record?.mark ?? 0, ...(record?.history ?? []).map((c) => c.to));
  return {
    name: studName(h),
    class: round2((best - 75) / 15),
    trip: h.true_attributes.optimal_trip,
  };
}

function retiredTo(world: World, destination: "stud" | "paddocks", byYear?: number): Horse[] {
  return world.horses.filter(
    (h) =>
      h.retirement?.destination === destination &&
      (byYear === undefined || Number(h.retirement.date.slice(0, 4)) <= byYear),
  );
}

/** A stallion by his pedigree name: the seed's roster, or one retired to stud in this world. */
export function sireOf(world: World, name: string): Stallion | undefined {
  const seeded = stallionRoster(world.seed).find((s) => s.name === name);
  if (seeded) return seeded;
  const h = retiredTo(world, "stud").find((x) => studName(x) === name);
  return h ? fromStud(h) : undefined;
}

/** A dam by her pedigree name: a broodmare retired in this world, else her name's own record. */
export function damOf(world: World, name: string): DamProfile {
  const h = retiredTo(world, "paddocks").find((x) => studName(x) === name);
  return h ? fromPaddocks(h) : damProfile(world.seed, name);
}

/** The stallions standing for a crop: the seed's sixty and those retired three years before it. */
export function rosterFor(world: World, cropYear: number): Stallion[] {
  const studs = retiredTo(world, "stud", cropYear - FIRST_CROP_AFTER).map(fromStud);
  return [...stallionRoster(world.seed), ...studs].sort(
    (a, b) => b.grade - a.grade || (a.name < b.name ? -1 : 1),
  );
}

/** The mares for a crop: the world's dam names and the broodmares retired three years before it. */
export function damPoolFor(world: World, cropYear: number): string[] {
  const names = new Set(world.horses.map((h) => h.dam_text));
  for (const h of retiredTo(world, "paddocks", cropYear - FIRST_CROP_AFTER)) names.add(studName(h));
  return [...names].sort();
}
