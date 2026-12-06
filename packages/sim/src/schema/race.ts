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
import {
  EffortSchema,
  MoreInstructionsSchema,
  RidePositionSchema,
  RunningInstructionSchema,
} from "./orders";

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
  /** The named meeting this fixture is a day of (DESIGN.md §4; 4 Dec 2026); unset on an ordinary card. */
  meeting_name: z.string().min(1).optional(),
  meeting_character: z.string().min(1).optional(),
  meeting_day: z.number().int().min(1).optional(),
  meeting_days: z.number().int().min(1).optional(),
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

/**
 * Penalties in lb for previous pattern wins, carried by conditions, Listed,
 * Group 3 and Group 2 races (Group 1s carry none). A horse takes the single
 * penalty for the highest level it has won at above this race's own level.
 */
export const PatternPenaltiesSchema = z.strictObject({
  group1_win: z.number().int().min(0),
  group2_win: z.number().int().min(0),
  group3_or_listed_win: z.number().int().min(0),
});
export type PatternPenalties = z.infer<typeof PatternPenaltiesSchema>;

export const RaceConditionsSchema = z.strictObject({
  age: AgeConditionSchema,
  sex: SexConditionSchema,
  /** Handicap rating band, e.g. 0–55 up to 0–105. Null for non-handicaps. */
  rating_band: z.strictObject({ min: z.number().int(), max: z.number().int() }).nullable(),
  /** Novice races: maximum previous wins allowed. Null when not applicable. */
  novice_max_wins: z.number().int().min(0).nullable(),
  /** Claiming and selling races: the fixed claim price. */
  claiming_price: MoneySchema.min(0).nullable(),
  /** Level-weight races: the weight every horse starts from before allowances. Null = the default for the age condition. */
  base_weight_lb: z.number().int().min(100).max(160).nullable(),
  /** Handicaps: the top weight (9-7 = 133 by default). Null = default. */
  top_weight_lb: z.number().int().min(100).max(160).nullable(),
  /** Penalty table for previous pattern wins. Null = no penalties in this race. */
  penalties: PatternPenaltiesSchema.nullable(),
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

export {
  type Effort,
  EffortSchema,
  type MoreInstructions,
  MoreInstructionsSchema,
  PLAIN_ORDERS,
  type RidePosition,
  RidePositionSchema,
  type RunningInstruction,
  RunningInstructionSchema,
} from "./orders";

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
  effort: EffortSchema,
  position: RidePositionSchema.nullable(),
  /** More instructions (DESIGN.md §7; 5 Dec 2026); absent means none. */
  more: MoreInstructionsSchema.optional(),
  /** A rider asked for this entry, the agent's answer due overnight (DESIGN.md §7 "Booking a jockey"). */
  booking: z.strictObject({ jockey_id: IdSchema, asked_on: IsoDateSchema }).optional(),
  /** Riders whose agents said no for this entry. */
  declined_by: z.array(IdSchema).optional(),
  withdrawn_reason: z.string().nullable(),
  /** Entered after the early closing date at the supplementary fee (pattern and Listed races). */
  supplementary: z.boolean(),
  /** Fee charged to the stable when the entry was made; refunded if balloted out. */
  fee: MoneySchema.min(0),
});
export type Entry = z.infer<typeof EntrySchema>;

/**
 * One horse's run in one race: the public form line (DESIGN.md §16
 * `runner_result`) plus what the race did to the horse. Written by the day
 * tick when the race is run; the form book, the handicapper, the press
 * estimate and the horse profile all read it.
 */
/** The moment's weight of a run of ours (DESIGN.md §12; built 4 Dec 2026), kept so the screens can show it after the day. */
export const MomentSchema = z.strictObject({
  tier: z.enum(["routine", "pleased", "big_day", "career_day"]),
  weight: z.number(),
  stakes: z.number(),
  surprise: z.number(),
  story: z.number(),
  blow: z.number(),
  reasons: z.array(z.string()),
  previous_best_prize: z.number().min(0),
  prize: z.number().min(0),
});
export type MomentRecord = z.infer<typeof MomentSchema>;

export const RunSchema = z.strictObject({
  id: IdSchema,
  race_id: IdSchema,
  horse_id: IdSchema,
  stable_id: IdSchema,
  jockey_person: IdSchema,
  date: IsoDateSchema,
  track_id: IdSchema,
  course_id: IdSchema,
  distance_f: FurlongsSchema,
  going: GoingIndexSchema,
  surface: z.enum(["turf", "aw", "dirt"]),
  class: z.number().int().min(1).max(7),
  race_type: RaceTypeSchema,
  pattern_level: PatternLevelSchema.nullable(),
  /** Finishing position, 1-based. */
  position: z.number().int().min(1),
  runners: z.number().int().min(2),
  lengths_behind: z.number().min(0),
  weight_lb: z.number().min(0),
  /** The form book's in-running comment. */
  phrase: z.string(),
  fatigue_added: z.number().min(0),
  /** Fitness after the race minus before: a race sharpens a horse. */
  fitness_change: z.number(),
  /** The holding yard's note after the race (what they learned). Null when nothing changed. */
  staff_note: z.string().nullable(),
  /** The stewards noted the running (DESIGN.md §9): below the yard's own estimate while fit and well placed. */
  stewards_flag: z.boolean().default(false),
  /** The moment's weight, for runs of ours; absent for the AI yards' runs and older saves. */
  moment: MomentSchema.optional(),
  /** Starting price as a decimal (7/2 is 4.5): the market at the off (DESIGN.md §7; 4 Dec 2026). Absent for older saves. */
  sp: z.number().positive().optional(),
});
export type Run = z.infer<typeof RunSchema>;
