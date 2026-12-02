import { createRng } from "../rng";
import type { Id } from "../schema";
import { weightedPick } from "./util";

/**
 * Cosmetic details derived deterministically from an id, so the schema does
 * not grow fields nothing simulates. Coat colour is presentation; if it ever
 * matters to play, promote it to the schema. (Silks did: see schema/silks.ts.)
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
