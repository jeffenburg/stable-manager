import { z } from "zod";
import { FurlongsSchema, IdSchema, MoneySchema, RaceCodeSchema } from "./common";
import {
  AgeConditionSchema,
  MeetingTypeSchema,
  PatternLevelSchema,
  RaceTypeSchema,
  SexConditionSchema,
} from "./race";

/**
 * Fixture templates (DESIGN.md §4 "Calendar", §16 reference tables). The
 * calendar is instantiated from these each season; pattern races keep their
 * fixed slots and fictional names, ordinary races get generic names.
 */

export const RaceTemplateSchema = z.strictObject({
  id: IdSchema,
  code: RaceCodeSchema,
  race_type: RaceTypeSchema,
  class: z.number().int().min(1).max(7),
  pattern_level: PatternLevelSchema.nullable(),
  distance_f: FurlongsSchema,
  age: AgeConditionSchema,
  sex: SexConditionSchema,
  rating_band: z.strictObject({ min: z.number().int(), max: z.number().int() }).nullable(),
  novice_max_wins: z.number().int().min(0).nullable(),
  claiming_price: MoneySchema.min(0).nullable(),
  base_prize: MoneySchema.min(0),
  /** Pattern races only: the fictional name that recurs every season. */
  fixed_name: z.string().min(1).nullable(),
});
export type RaceTemplate = z.infer<typeof RaceTemplateSchema>;

export const FixtureTemplateSchema = z.strictObject({
  id: IdSchema,
  /** Weeks of the season (1-based) on which this fixture is held. */
  weeks: z.array(z.number().int().min(1).max(52)).min(1),
  /** ISO weekday: 1 = Monday ... 7 = Sunday. */
  weekday: z.number().int().min(1).max(7),
  track_id: IdSchema,
  meeting_type: MeetingTypeSchema,
  races: z.array(RaceTemplateSchema).min(1),
});
export type FixtureTemplate = z.infer<typeof FixtureTemplateSchema>;

/** A season template: a name, a length in weeks and its fixtures. */
export const SeasonTemplateSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  weeks: z.number().int().min(1).max(52),
  fixtures: z.array(FixtureTemplateSchema).min(1),
});
export type SeasonTemplate = z.infer<typeof SeasonTemplateSchema>;
