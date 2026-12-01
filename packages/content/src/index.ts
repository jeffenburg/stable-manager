// @stable/content — JSON data. Real tracks, fictional everything else.
import firstNames from "./names/first-names.json";
import horseNouns from "./names/horse-nouns.json";
import horsePrefixes from "./names/horse-prefixes.json";
import lastNames from "./names/last-names.json";
import placeNames from "./names/place-names.json";

/**
 * Placeholder name lists (20–30 entries each). Expanded later; see TODO.md.
 * Horse names are built as `${prefix} ${noun}`; yards as `${place} ${suffix}`.
 */
export const names = {
  first: firstNames as readonly string[],
  last: lastNames as readonly string[],
  horsePrefixes: horsePrefixes as readonly string[],
  horseNouns: horseNouns as readonly string[],
  places: placeNames as readonly string[],
} as const;

export type NameLists = {
  readonly first: readonly string[];
  readonly last: readonly string[];
  readonly horsePrefixes: readonly string[];
  readonly horseNouns: readonly string[];
  readonly places: readonly string[];
};
