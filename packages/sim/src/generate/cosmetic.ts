import { createRng } from "../rng";
import type { Id } from "../schema";
import { weightedPick } from "./util";

/**
 * Cosmetic details derived deterministically from an id, so the schema does
 * not grow fields nothing simulates. Coat colour and owners' silks are
 * presentation; if either ever matters to play, promote it to the schema.
 */

export const COAT_COLOURS = ["bay", "chestnut", "grey", "brown", "black"] as const;
export type CoatColour = (typeof COAT_COLOURS)[number];

export function coatColour(horseId: Id): CoatColour {
  return weightedPick(createRng(`coat/${horseId}`), [
    ["bay", 50],
    ["chestnut", 25],
    ["grey", 12],
    ["brown", 10],
    ["black", 3],
  ] as const);
}

/** Classic racing colours. The app's accent (#f08a24) is deliberately absent. */
export const SILK_PALETTE = [
  { name: "royal blue", hex: "#1e40af" },
  { name: "emerald green", hex: "#0f7a3d" },
  { name: "maroon", hex: "#7a1f2b" },
  { name: "yellow", hex: "#f2cc3c" },
  { name: "white", hex: "#f4f1ea" },
  { name: "black", hex: "#17181a" },
  { name: "purple", hex: "#5b2a86" },
  { name: "red", hex: "#c8242b" },
  { name: "light blue", hex: "#7fb3e0" },
  { name: "pink", hex: "#e58ab3" },
  { name: "dark green", hex: "#1b4d3e" },
  { name: "grey", hex: "#8f949a" },
] as const;

export const SILK_PATTERNS = ["plain", "sash", "hoops", "stripe", "chevron"] as const;
export type SilkPattern = (typeof SILK_PATTERNS)[number];

export interface Silks {
  body: string;
  trim: string;
  cap: string;
  pattern: SilkPattern;
  /** "royal blue, white sash, white cap" for accessibility labels. */
  description: string;
}

export function ownerSilks(ownerId: Id): Silks {
  const rng = createRng(`silks/${ownerId}`);
  const body = rng.pick(SILK_PALETTE);
  const others = SILK_PALETTE.filter((c) => c !== body);
  const trim = rng.pick(others);
  const pattern = weightedPick(rng, [
    ["plain", 30],
    ["sash", 25],
    ["hoops", 15],
    ["stripe", 15],
    ["chevron", 15],
  ] as const);
  const cap = rng.next() < 0.6 ? trim : body;
  const patternText = pattern === "plain" ? "" : `, ${trim.name} ${pattern}`;
  return {
    body: body.hex,
    trim: trim.hex,
    cap: cap.hex,
    pattern,
    description: `${body.name}${patternText}, ${cap.name} cap`,
  };
}
