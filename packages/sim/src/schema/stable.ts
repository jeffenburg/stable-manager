import { z } from "zod";
import { IdSchema, LatLngSchema, MoneySchema, PercentSchema } from "./common";

/**
 * A stable is a small business (DESIGN.md §10) run by one trainer. The
 * player's stable and the AI stables share this shape; `is_player` is the
 * only difference.
 */

export const GallopTypeSchema = z.enum(["grass", "all_weather", "woodchip", "uphill"]);
export type GallopType = z.infer<typeof GallopTypeSchema>;

/** Yard-level investments (DESIGN.md §6 "Facilities"). */
export const FacilitiesSchema = z.strictObject({
  gallops: z.array(GallopTypeSchema),
  schooling_ground: z.boolean(),
  walker: z.boolean(),
  pool: z.boolean(),
  spa: z.boolean(),
  stalls: z.boolean(),
});
export type Facilities = z.infer<typeof FacilitiesSchema>;

export const StableSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  trainer_person: IdSchema,
  is_player: z.boolean(),
  yard: z.strictObject({
    name: z.string().min(1),
    location: LatLngSchema,
    /** Nearest travel hub, for transport cost and time. */
    nearest_hub: IdSchema,
  }),
  reputation: PercentSchema,
  integrity: PercentSchema,
  balance: MoneySchema,
  overdraft_limit: MoneySchema.min(0),
  box_count: z.number().int().min(1),
  facilities: FacilitiesSchema,
  /** Training fee charged to owners, per horse per day. */
  fee_per_day: MoneySchema.min(0),
});
export type Stable = z.infer<typeof StableSchema>;
