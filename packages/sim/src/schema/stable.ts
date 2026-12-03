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

/**
 * The player's standing rules for the assistant trainer (DESIGN.md §6 "The assistant
 * trainer runs the yard"); AI yards use their personality's instead. Null until set.
 */
export const TrainingPolicySchema = z.strictObject({
  /** Drop a horse to easy work after a run, for this many days. */
  ease_after_run: z.boolean(),
  ease_days: z.number().int().min(1).max(14),
  /** Horses get an easy week when freshness falls below this. */
  min_freshness: PercentSchema,
  /** The fitness the yard wants a horse at for a run. */
  target_fitness: PercentSchema,
  /** Strong work allowed to get there. */
  strong_work: z.boolean(),
  /** Idle horses under 55 fitness brought forward rather than left to tick over. */
  forward_idle: z.boolean(),
});
export type TrainingPolicy = z.infer<typeof TrainingPolicySchema>;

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
  training_policy: TrainingPolicySchema.nullable().default(null),
});
export type Stable = z.infer<typeof StableSchema>;
