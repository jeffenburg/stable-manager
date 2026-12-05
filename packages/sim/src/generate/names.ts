import { names as defaultNames, type NameLists } from "@stable/content";
import { createRng, type Rng } from "../rng";
import type { Horse, World } from "../schema";
import { weightedPick } from "./util";

/**
 * Horse names from weighted patterns, in the proportions real racecards show:
 * one word (35%), two words (45%), a three-word phrase (15%) and the odd
 * playful one (5%). Every name obeys the Weatherbys limit of 18 characters
 * including spaces. Uniqueness within a world is the world generator's job.
 */

export const MAX_HORSE_NAME_LENGTH = 18;

export type HorseNamePattern = "single" | "two_words" | "three_words" | "playful";

export const HORSE_NAME_PATTERN_WEIGHTS: ReadonlyArray<readonly [HorseNamePattern, number]> = [
  ["single", 35],
  ["two_words", 45],
  ["three_words", 15],
  ["playful", 5],
];

const MAX_ATTEMPTS = 24;

export function generateHorseName(
  rng: Rng,
  names: NameLists,
  fixedPattern?: HorseNamePattern,
): string {
  const pattern = fixedPattern ?? weightedPick(rng, HORSE_NAME_PATTERN_WEIGHTS);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = draw(rng, pattern, names);
    if (isValidHorseName(candidate) && !isReservedHorseName(candidate, names)) return candidate;
  }
  // Three-word phrases from long parts can keep overflowing; a single word never does.
  return rng.pick(names.horseSingle);
}

function draw(rng: Rng, pattern: HorseNamePattern, names: NameLists): string {
  switch (pattern) {
    case "single":
      return rng.pick(names.horseSingle);
    case "two_words":
      return `${rng.pick(names.horsePrefixes)} ${rng.pick(names.horseNouns)}`;
    case "three_words": {
      const shape = rng.int(0, 2);
      if (shape === 0) return `${rng.pick(names.horsePrefixes)} The ${rng.pick(names.horseNouns)}`;
      if (shape === 1) return `${rng.pick(names.horseNouns)} Of ${rng.pick(names.horseSingle)}`;
      return `The ${rng.pick(names.horsePrefixes)} ${rng.pick(names.horseNouns)}`;
    }
    case "playful":
      return rng.pick(names.horsePlayful);
  }
}

/** Weatherbys: at most 18 characters including spaces; letters and spaces only here. */
export function isValidHorseName(name: string): boolean {
  return (
    name.length > 0 && name.length <= MAX_HORSE_NAME_LENGTH && /^[A-Za-z]+( [A-Za-z]+)*$/.test(name)
  );
}

/** Best guess at the pattern a name came from, so a collision can be redrawn in kind. */
export function classifyHorseName(name: string, names: NameLists): HorseNamePattern {
  if (names.horsePlayful.includes(name)) return "playful";
  const words = name.split(" ").length;
  return words === 1 ? "single" : words >= 3 ? "three_words" : "two_words";
}

/** A famous real horse's name, which the registry protects (`horse-reserved.json`). */
export function isReservedHorseName(name: string, names: NameLists = defaultNames): boolean {
  const key = name.trim().toLowerCase();
  return names.horseReserved.some((r) => r.toLowerCase() === key);
}

/** Names are compared as the registry does: case and spacing ignored. */
function nameKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Every real name in the world, retired horses included: a name is never reused. */
export function takenHorseNames(world: World, exceptId?: string): Set<string> {
  const taken = new Set<string>();
  for (const h of world.horses) {
    if (h.id !== exceptId && !h.unnamed) taken.add(nameKey(h.name));
  }
  return taken;
}

/**
 * Why a name cannot be given to a horse (DESIGN.md §11 "Naming"), or null when it can:
 * letters and single spaces, at most 18 characters, not a protected name, not already taken.
 */
export function horseNameProblem(world: World, name: string, horseId?: string): string | null {
  const tidy = name.replace(/\s+/g, " ").trim();
  if (tidy.length === 0) return "Give the horse a name";
  if (tidy.length > MAX_HORSE_NAME_LENGTH)
    return `${MAX_HORSE_NAME_LENGTH} characters at most, spaces included`;
  if (!isValidHorseName(tidy)) return "Letters and spaces only";
  if (isReservedHorseName(tidy)) return "A protected name: a famous horse had it";
  if (takenHorseNames(world, horseId).has(nameKey(tidy))) return "Another horse already has it";
  return null;
}

/** The registry's capitals: each word capitalised, the rest as typed. */
export function tidyHorseName(name: string): string {
  return name
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((w) => (w.length === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

/** The pedigree name without its country suffix: "Golden Harbour (IRE)" → "Golden Harbour". */
export function pedigreeName(text: string): string {
  return text.replace(/\s*\([A-Z]+\)\s*$/, "").trim();
}

/**
 * Names to offer for a horse (DESIGN.md §11 "Naming"): one or two from its sire's and dam's
 * names, as owners like to, then the usual patterns; none taken, none protected. `round` asks
 * for a fresh set; the same world, horse and round always give the same names.
 */
export function suggestHorseNames(world: World, horse: Horse, round = 0, count = 5): string[] {
  const taken = takenHorseNames(world, horse.id);
  const rng = createRng(`${world.seed}/names:${horse.id}:${round}`);
  const out: string[] = [];
  const offer = (name: string) => {
    const tidy = tidyHorseName(name);
    if (out.length >= count) return;
    if (!isValidHorseName(tidy) || isReservedHorseName(tidy)) return;
    if (taken.has(nameKey(tidy)) || out.some((o) => nameKey(o) === nameKey(tidy))) return;
    out.push(tidy);
  };
  // From the pedigree: a word of the sire's with a word of the dam's.
  const sire = pedigreeName(horse.sire_text).split(" ");
  const dam = pedigreeName(horse.dam_text).split(" ");
  const pr = rng.fork("pedigree");
  for (let i = 0; i < 4 && out.length < 2; i++) {
    const a = pr.pick(sire);
    const b = pr.pick(dam);
    if (a && b && a !== b) offer(pr.next() < 0.5 ? `${a} ${b}` : `${b} ${a}`);
  }
  for (let i = 0; out.length < count && i < 60; i++) {
    offer(generateHorseName(rng.fork(`draw:${i}`), defaultNames));
  }
  return out;
}

/**
 * Give a horse its name (DESIGN.md §11 "Naming"): the player's from the horse's page, the AI
 * owners' when their yearlings are broken. Returns the world unchanged and the reason when the
 * name cannot be given.
 */
export function nameHorse(
  world: World,
  horseId: string,
  name: string,
): { world: World; problem: string | null } {
  const horse = world.horses.find((h) => h.id === horseId);
  if (!horse) return { world, problem: "No such horse" };
  if (!horse.unnamed) return { world, problem: "Already named" };
  const tidy = tidyHorseName(name);
  const problem = horseNameProblem(world, tidy, horseId);
  if (problem) return { world, problem };
  return {
    world: {
      ...world,
      horses: world.horses.map((h) => {
        if (h.id !== horseId) return h;
        const { unnamed: _, ...rest } = h;
        return { ...rest, name: tidy };
      }),
    },
    problem: null,
  };
}

/** What an unnamed horse is called meanwhile: "Golden Harbour – Quiet Whisper colt". */
export function unnamedTitle(sireText: string, damText: string, sex: Horse["sex"]): string {
  const word = sex === "filly" || sex === "mare" ? "filly" : "colt";
  return `${pedigreeName(sireText)} – ${pedigreeName(damText)} ${word}`;
}
