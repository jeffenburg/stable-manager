import type { NameLists } from "@stable/content";
import type { Rng } from "../rng";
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
    if (isValidHorseName(candidate)) return candidate;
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
