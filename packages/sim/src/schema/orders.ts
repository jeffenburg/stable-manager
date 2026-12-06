import { z } from "zod";

/**
 * Riding orders (DESIGN.md §7 "Headgear and tactics" and "More instructions"): on an entry, on
 * the engine's runner and as a horse's usual instructions. In a file of their own so the horse
 * and the race schemas can both use them.
 */

export const RunningInstructionSchema = z.enum([
  "front_run",
  "prominent",
  "mid_division",
  "hold_up",
  "make_all",
  "ride_for_luck",
]);
export type RunningInstruction = z.infer<typeof RunningInstructionSchema>;

/** How hard the jockey is to ride: looked after (less fatigue, costs a few lb), normal, or all out. */
export const EffortSchema = z.enum(["look_after", "normal", "all_out"]);
export type Effort = z.infer<typeof EffortSchema>;

/** Where the jockey is told to race laterally; null means wherever the draw puts him. */
export const RidePositionSchema = z.enum(["inside", "middle", "wide"]);
export type RidePosition = z.infer<typeof RidePositionSchema>;

/**
 * More instructions (brief 6.8, 5 Dec 2026), each mapped to something the engine models and
 * carried out more faithfully by a better rider: when to ask; what to do with no pace; cover;
 * which ground; holding a horse that idles; an education ride for a green one; and if boxed in.
 */
export const MoreInstructionsSchema = z.strictObject({
  move: z.enum(["early", "normal", "late", "gap"]).default("normal"),
  no_pace: z.enum(["sit", "make"]).default("sit"),
  cover: z.enum(["any", "get", "clear"]).default("any"),
  ground: z.enum(["any", "rail", "wide"]).default("any"),
  /** Don't hit the front too soon: the challenge held to the last half-furlong. */
  hold_front: z.boolean().default(false),
  /** Hands and heels, no hard race: a green horse taught, not asked. */
  education: z.boolean().default(false),
  boxed: z.enum(["wait", "switch"]).default("wait"),
});
export type MoreInstructions = z.infer<typeof MoreInstructionsSchema>;

/** The orders a jockey gets when nothing more is said. */
export const PLAIN_ORDERS: MoreInstructions = {
  move: "normal",
  no_pace: "sit",
  cover: "any",
  ground: "any",
  hold_front: false,
  education: false,
  boxed: "wait",
};
