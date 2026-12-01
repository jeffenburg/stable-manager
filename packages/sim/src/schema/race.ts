import { z } from "zod";
import {
  FurlongsSchema,
  GoingIndexSchema,
  IdSchema,
  IsoDateSchema,
  MoneySchema,
  RaceCodeSchema,
} from "./common";
import { HeadgearSchema } from "./horse";

/**
 * Fixtures, races and entries (DESIGN.md §4 "Calendar", §7, §16). A fixture
 * is a meeting at a track on a date; a race belongs to a fixture; an entry
 * is one horse in one race.
 */

export const MeetingTypeSchema = z.enum(["afternoon", "evening", "twilight"]);
export type MeetingType = z.infer<typeof MeetingTypeSchema>;

export const FixtureSchema = z.strictObject({
  id: IdSchema,
  date: IsoDateSchema,
  track_id: IdSchema,
  meeting_type: MeetingTypeSchema,
  /** Official going. Null until announced at declaration time. */
  going: GoingIndexSchema.nullable(),
  weather: z.strictObject({
    rainfall_mm: z.number().min(0),
    temperature_c: z.number(),
  }),
  abandoned: z.boolean(),
});
export type Fixture = z.infer<typeof FixtureSchema>;

export const RaceTypeSchema = z.enum([
  "maiden",
  "novice",
  "handicap",
  "conditions",
  "listed",
  "group",
  "claimer",
  "seller",
  "auction",
  "median_auction",
]);
export type RaceType = z.infer<typeof RaceTypeSchema>;

export const PatternLevelSchema = z.enum(["group1", "group2", "group3", "listed"]);
export type PatternLevel = z.infer<typeof PatternLevelSchema>;

export const AgeConditionSchema = z.enum(["2yo", "3yo", "3yo+", "4yo+"]);
export type AgeCondition = z.infer<typeof AgeConditionSchema>;

export const SexConditionSchema = z.enum([
  "any",
  "fillies",
  "fillies_and_mares",
  "colts_and_geldings",
]);
export type SexCondition = z.infer<typeof SexConditionSchema>;

export const RaceConditionsSchema = z.strictObject({
  age: AgeConditionSchema,
  sex: SexConditionSchema,
  /** Handicap rating band, e.g. 0–55 up to 0–105. Null for non-handicaps. */
  rating_band: z.strictObject({ min: z.number().int(), max: z.number().int() }).nullable(),
  /** Novice races: maximum previous wins allowed. Null when not applicable. */
  novice_max_wins: z.number().int().min(0).nullable(),
  /** Claiming and selling races: the fixed claim price. */
  claiming_price: MoneySchema.min(0).nullable(),
});
export type RaceConditions = z.infer<typeof RaceConditionsSchema>;

export const RaceStatusSchema = z.enum([
  "scheduled",
  "entries_open",
  "entries_closed",
  "declared",
  "run",
  "abandoned",
]);
export type RaceStatus = z.infer<typeof RaceStatusSchema>;

export const RaceSchema = z.strictObject({
  id: IdSchema,
  fixture_id: IdSchema,
  /** Template slot this race was instantiated from. Null for ad hoc races. */
  race_template_id: IdSchema.nullable(),
  /** Generic for ordinary races; a fictional fixed name for pattern races. */
  name: z.string().min(1),
  code: RaceCodeSchema,
  race_type: RaceTypeSchema,
  /** GB Class 1–7. Pattern and Listed races are Class 1. */
  class: z.number().int().min(1).max(7),
  pattern_level: PatternLevelSchema.nullable(),
  track_id: IdSchema,
  course_id: IdSchema,
  distance_f: FurlongsSchema,
  prize_fund: MoneySchema.min(0),
  conditions: RaceConditionsSchema,
  /** Local off time as "HH:MM". */
  off_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  entries_close_at: IsoDateSchema,
  decs_close_at: IsoDateSchema,
  status: RaceStatusSchema,
});
export type Race = z.infer<typeof RaceSchema>;

export const RunningInstructionSchema = z.enum([
  "front_run",
  "prominent",
  "mid_division",
  "hold_up",
  "make_all",
  "ride_for_luck",
]);
export type RunningInstruction = z.infer<typeof RunningInstructionSchema>;

export const EntrySchema = z.strictObject({
  id: IdSchema,
  race_id: IdSchema,
  horse_id: IdSchema,
  stable_id: IdSchema,
  entered_at: IsoDateSchema,
  declared: z.boolean(),
  /** Stall number. Null until the draw is made. */
  drawn: z.number().int().min(1).nullable(),
  /** Allotted weight in lb. Null until weights are published. */
  weight_lb: z.number().min(0).nullable(),
  jockey_person: IdSchema.nullable(),
  headgear: z.array(HeadgearSchema),
  instructions: RunningInstructionSchema.nullable(),
  withdrawn_reason: z.string().nullable(),
});
export type Entry = z.infer<typeof EntrySchema>;
