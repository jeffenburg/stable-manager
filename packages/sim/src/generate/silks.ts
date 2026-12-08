import { createRng, type Rng } from "../rng";
import {
  type BodyDesign,
  type CapDesign,
  type Horse,
  SILKS_COLOURS,
  type SilksColour,
  type SilksSpec,
  type SleeveDesign,
  silksKey,
  silksProblems,
  type World,
} from "../schema";
import { weightedPick } from "./util";

/**
 * Silks generation (DESIGN.md §9 "Silks"): a spec per owner, drawn from the
 * owner's rng and checked for uniqueness within the world through `taken`.
 */

const BODY_WEIGHTS: ReadonlyArray<readonly [BodyDesign, number]> = [
  ["plain", 22],
  ["hoops", 10],
  ["stripes", 8],
  ["sash", 12],
  ["check", 6],
  ["quarters", 8],
  ["star", 6],
  ["chevron", 6],
  ["diamond", 5],
  ["cross_belts", 5],
  ["halved", 5],
  ["spots", 4],
  ["epaulets", 3],
];

const SLEEVE_WEIGHTS: ReadonlyArray<readonly [SleeveDesign, number]> = [
  ["plain", 55],
  ["hooped", 12],
  ["armlets", 10],
  ["striped", 8],
  ["halved", 6],
  ["chevrons", 5],
  ["spots", 4],
];

const CAP_WEIGHTS: ReadonlyArray<readonly [CapDesign, number]> = [
  ["plain", 50],
  ["quartered", 14],
  ["star", 8],
  ["hooped", 10],
  ["striped", 8],
  ["spots", 5],
  ["check", 5],
];

/** Classic colours come up more often than beige and mauve. */
const COLOUR_WEIGHTS: ReadonlyArray<readonly [SilksColour, number]> = SILKS_COLOURS.map((c) => {
  const common: Partial<Record<SilksColour, number>> = {
    "royal blue": 14,
    white: 12,
    red: 10,
    "emerald green": 9,
    yellow: 9,
    black: 8,
    maroon: 8,
    "dark blue": 7,
    purple: 6,
    "light blue": 6,
    "dark green": 5,
    orange: 5,
    pink: 4,
    grey: 4,
  };
  return [c.name, common[c.name] ?? 2] as const;
});

const MAX_TRIES = 64;

/** One attempt, sound by construction. */
export function drawSilks(rng: Rng): SilksSpec {
  const body_colour = weightedPick(rng, COLOUR_WEIGHTS);
  let body_colour_2 = weightedPick(rng, COLOUR_WEIGHTS);
  while (body_colour_2 === body_colour) body_colour_2 = weightedPick(rng, COLOUR_WEIGHTS);
  const body = weightedPick(rng, BODY_WEIGHTS);
  const sleeves = weightedPick(rng, SLEEVE_WEIGHTS);
  // Sleeves: usually the body colour, sometimes the second, now and then a third.
  const roll = rng.next();
  let sleeve_colour: SilksColour =
    roll < 0.6 ? body_colour : roll < 0.85 ? body_colour_2 : weightedPick(rng, COLOUR_WEIGHTS);
  if (sleeves !== "plain" && sleeve_colour === body_colour_2) sleeve_colour = body_colour;
  const cap = weightedPick(rng, CAP_WEIGHTS);
  const capRoll = rng.next();
  let cap_colour: SilksColour =
    capRoll < 0.5 ? body_colour_2 : capRoll < 0.8 ? body_colour : weightedPick(rng, COLOUR_WEIGHTS);
  if (cap !== "plain" && cap_colour === body_colour_2) cap_colour = body_colour;
  return { body, body_colour, body_colour_2, sleeves, sleeve_colour, cap, cap_colour };
}

/**
 * Silks nobody in the world has yet. `taken` is updated with the result, so
 * one set threaded through generation keeps every owner distinct.
 */
export function generateSilks(rng: Rng, taken: Set<string>): SilksSpec {
  let spec = drawSilks(rng);
  for (let i = 0; i < MAX_TRIES && taken.has(silksKey(spec)); i++) spec = drawSilks(rng);
  if (silksProblems(spec).length > 0) throw new Error(`drawSilks produced an unsound spec`);
  taken.add(silksKey(spec));
  return spec;
}

/**
 * The silks a horse carries: the player's registered silks when the player owns
 * it (its owner is the player stable's trainer, DESIGN.md §10), else its
 * owner's. Null only for a horse with no owner in the world.
 */
export function silksFor(world: World, horse: Horse): SilksSpec | null {
  if (world.player && world.player_stable_id) {
    const stable = world.stables.find((s) => s.id === world.player_stable_id);
    if (stable && horse.owner_id === stable.trainer_person) return world.player.silks;
  }
  const owner = world.people.find((p) => p.id === horse.owner_id);
  if (owner?.role === "owner") return owner.silks;
  // A trainer's own horse races in the trainer's colours (7 Dec 2026, the user: "a lot of
  // runners with no silks": a fifth of the horses in yards are their trainer's).
  if (owner?.role === "trainer") return trainerSilks(world.seed, owner.id);
  return null;
}

/**
 * A trainer's own colours: drawn once from the world's seed and the trainer's id, by the same
 * rules as an owner's, so they never change and need nothing stored. Pure.
 */
export function trainerSilks(seed: string, trainerId: string): SilksSpec {
  return drawSilks(createRng(`${seed}/trainer-silks:${trainerId}`));
}
