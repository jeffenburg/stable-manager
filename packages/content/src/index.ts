// @stable/content — JSON data. Real tracks, fictional everything else.
//
// This package exports raw JSON only. It is validated against the Zod schemas
// in @stable/sim (see packages/sim/src/content), which depends on this package;
// depending the other way would be a cycle.

import wfa from "../wfa.json";
import year from "./fixtures/year.json";
import jurisdictions from "./jurisdictions.json";
import firstNames from "./names/first-names.json";
import horseNouns from "./names/horse-nouns.json";
import horsePlayful from "./names/horse-playful.json";
import horsePrefixes from "./names/horse-prefixes.json";
import horseReserved from "./names/horse-reserved.json";
import horseSingle from "./names/horse-single-words.json";
import lastNames from "./names/last-names.json";
import placeNames from "./names/place-names.json";
import tracks from "./tracks.json";

/**
 * Name lists. The people and place lists are placeholders of 20–30 entries (see TODO.md); the
 * horse lists were grown on 4 Dec 2026 for a new crop every year: about 290 first words and
 * 380 second words (over 100,000 two-word names), 1,500 single words and 150 playful ones.
 * Horse names come from weighted patterns over the single, prefix, noun and playful lists
 * (see @stable/sim generate/names.ts); `horseReserved` are famous real horses no name may
 * take, as the registry protects them. Yards are `${place} ${suffix}`.
 */
export const names = {
  first: firstNames as readonly string[],
  last: lastNames as readonly string[],
  horsePrefixes: horsePrefixes as readonly string[],
  horseNouns: horseNouns as readonly string[],
  horseSingle: horseSingle as readonly string[],
  horsePlayful: horsePlayful as readonly string[],
  horseReserved: horseReserved as readonly string[],
  places: placeNames as readonly string[],
} as const;

export type NameLists = {
  readonly first: readonly string[];
  readonly last: readonly string[];
  readonly horsePrefixes: readonly string[];
  readonly horseNouns: readonly string[];
  readonly horseSingle: readonly string[];
  readonly horsePlayful: readonly string[];
  readonly horseReserved: readonly string[];
  readonly places: readonly string[];
};

/** Real GB flat tracks (DESIGN.md §4). Unverified values are listed in TODO.md. */
export const tracksJson: unknown = tracks;

/** Jurisdiction records (DESIGN.md §4 "Jurisdictions"). */
export const jurisdictionsJson: unknown = jurisdictions;

/** The 16-week summer season template for the vertical slice (DESIGN.md §3). */
/** The racing year's fixture template: 52 calendar weeks (brief 6.4, 4 Dec 2026). */
export const yearTemplateJson: unknown = year;

/** Weight-for-age scale, sex allowance and default pattern penalties (approximate; see the file). */
export const wfaJson: unknown = wfa;
