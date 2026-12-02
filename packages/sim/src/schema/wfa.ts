import { z } from "zod";
import { PatternPenaltiesSchema } from "./race";

/**
 * Weight-for-age scale and the standard allowances (packages/content/wfa.json).
 * The figures are approximate, written from the shape of the BHA scale; the
 * content file says so and asks to be verified against the published scale.
 */
export const WfaSchema = z.strictObject({
  $comment: z.string().optional(),
  unit: z.literal("lb"),
  receives_from_age: z.number().int(),
  recipient_age: z.number().int(),
  /** Month abbreviations the allowance columns are indexed by, e.g. Mar..Nov. */
  months: z.array(z.string().min(3).max(3)).min(1),
  bands: z
    .array(
      z.strictObject({
        distance_f: z.number().positive(),
        allowance: z.array(z.number().int().min(0)),
      }),
    )
    .min(1),
  sex_allowance_lb: z.number().int().min(0),
  sex_allowance_note: z.string().optional(),
  pattern_penalties_lb: PatternPenaltiesSchema.extend({ $comment: z.string().optional() }),
});
export type WfaTable = z.infer<typeof WfaSchema>;
