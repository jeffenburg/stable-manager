import { z } from "zod";
import { GoingIndexSchema, IdSchema, LatLngSchema, UnitSchema } from "./common";

/**
 * A jurisdiction is a data record (DESIGN.md §4). Rules such as declaration
 * windows live here as parameters and are never hard-coded in the engine.
 */

export const RatingScaleSchema = z.strictObject({
  min: z.number().int(),
  max: z.number().int(),
});

export const JurisdictionRulesSchema = z.strictObject({
  /** Ordinary races close this many days before the race. */
  entry_close_days: z.number().int().min(0),
  /** Declarations close this many hours before the race (48 for most GB races). */
  declaration_close_hours: z.number().int().min(0),
  /** Entry fee as a fraction of the prize fund (~0.01 in GB). */
  entry_fee_pct_of_prize: UnitSchema,
  /** Supplementary entry (after an early close, pattern and Listed races) as a fraction of the prize fund. */
  supplementary_entry_fee_pct_of_prize: UnitSchema,
  /** Share of the prize fund by finishing position, first to last paid place. */
  prize_distribution: z.array(UnitSchema).min(1),
  /** Trainer's share of an owner's prize money. */
  trainer_pct: UnitSchema,
  /** Jockey's share of win and place prize money. */
  jockey_win_pct: UnitSchema,
  jockey_place_pct: UnitSchema,
  /** Runs needed before the handicapper allots a mark (3 on the flat in GB). */
  min_runs_for_mark: z.number().int().min(1),
  /** Maximum field size before balloting applies. */
  max_field_size: z.number().int().min(2),
});

export type JurisdictionRules = z.infer<typeof JurisdictionRulesSchema>;

export const TravelHubSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  location: LatLngSchema,
});

export const JurisdictionSchema = z.strictObject({
  /** Short code, e.g. "GB", "IRE". */
  code: z.string().min(2).max(3),
  name: z.string().min(1),
  /** ISO 4217 currency code. */
  currency: z.string().length(3),
  racing_authority: z.string().min(1),
  /** Handicap scale per code. Flat 0–140 in GB; jumps 0–175. */
  rating_scale: z.strictObject({
    flat: RatingScaleSchema,
    jumps: RatingScaleSchema,
  }),
  /** Official going descriptions indexed 1..7 (firm..heavy) for turf and for all-weather. */
  going_terms: z.strictObject({
    turf: z.array(z.string().min(1)).length(7),
    aw: z.array(z.string().min(1)).length(7),
  }),
  /** Typical going range for the jurisdiction's climate. */
  typical_going: z.strictObject({ min: GoingIndexSchema, max: GoingIndexSchema }),
  rules: JurisdictionRulesSchema,
  travel_hubs: z.array(TravelHubSchema),
});
export type Jurisdiction = z.infer<typeof JurisdictionSchema>;
