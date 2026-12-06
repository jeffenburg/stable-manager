import { z } from "zod";
import {
  AttributeSchema,
  IdSchema,
  IsoDateSchema,
  MoneySchema,
  PercentSchema,
  RaceCodeSchema,
} from "./common";
import { SilksSpecSchema } from "./silks";
import { StaffReadSchema } from "./staff";

/**
 * All people are generated and persistent (DESIGN.md §9). Every person has a
 * small set of hidden attributes, a visible reputation and a relationship
 * score with the player. The attribute block is role-specific.
 */

export const RoleSchema = z.enum(["trainer", "jockey", "owner", "staff"]);
export type Role = z.infer<typeof RoleSchema>;

export const ContractSchema = z.strictObject({
  wage_per_month: MoneySchema.min(0),
  ends: IsoDateSchema,
});
export type Contract = z.infer<typeof ContractSchema>;

const PersonBaseSchema = z.strictObject({
  id: IdSchema,
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  /** ISO 3166 alpha-2 or a racing code such as "IRE". */
  nationality: z.string().min(2).max(3),
  dob: IsoDateSchema,
  reputation: PercentSchema,
  /** Stable the person works for or owns horses with. Null for free agents. */
  stable_id: IdSchema.nullable(),
  /** −100 (hostile) to +100 (devoted). */
  relationship_to_player: z.number().min(-100).max(100),
  contract: ContractSchema.nullable(),
});

/** Trainer personalities drive AI stable behaviour (DESIGN.md §12). */
export const TrainerPersonalitySchema = z.enum([
  "plotter",
  "classic_yard",
  "all_weather_specialist",
  "festival_targeter",
  "balanced",
  "trader",
]);
export type TrainerPersonality = z.infer<typeof TrainerPersonalitySchema>;

export const TrainerAttributesSchema = z.strictObject({
  judgement: AttributeSchema,
  management: AttributeSchema,
  /** Biases what they tell you in a private approach (DESIGN.md §11). */
  honesty: AttributeSchema,
  /** Noisy signal at the sales; grows with experience (DESIGN.md §11). */
  eye_for_a_horse: AttributeSchema,
  personality: TrainerPersonalitySchema,
});

export const TrainerSchema = PersonBaseSchema.extend({
  role: z.literal("trainer"),
  attributes: TrainerAttributesSchema,
});
export type Trainer = z.infer<typeof TrainerSchema>;

export const JockeyAttributesSchema = z.strictObject({
  pace_judgement: AttributeSchema,
  strength: AttributeSchema,
  tactics: AttributeSchema,
  big_race_temperament: AttributeSchema,
  /** When to ask (brief 6.8, 5 Dec 2026; 50 on saves from before). */
  timing: AttributeSchema.default(50),
  /** From the stalls. */
  starts: AttributeSchema.default(50),
  /** Settling a keen horse. */
  horse_handling: AttributeSchema.default(50),
  /** Educating unraced and lightly raced horses. */
  green_horses: AttributeSchema.default(50),
  /** National Hunt only. */
  jumping: AttributeSchema.optional(),
  /** Lightest weight they can do, in lb. */
  riding_weight: z.number().int().min(100).max(150),
  /** Apprentice allowance in lb. */
  claim: z.union([z.literal(7), z.literal(5), z.literal(3), z.literal(0)]),
  form: PercentSchema,
  confidence: PercentSchema,
});

export type JockeyAttributes = z.infer<typeof JockeyAttributesSchema>;

/** A jockey's retainer with a yard (DESIGN.md §7 "Booking a jockey", retainers; 5 Dec 2026). */
export const RetainerSchema = z.strictObject({
  stable_id: IdSchema,
  call: z.enum(["first", "second"]),
  /** The season's fee: charged a twelfth a month while it runs. */
  fee: MoneySchema.min(0),
  from: IsoDateSchema,
  ends: IsoDateSchema,
  /** Times the yard booked someone else when this rider was free to ride. */
  passed_over: z.number().int().min(0).default(0),
});
export type Retainer = z.infer<typeof RetainerSchema>;

export const JockeySchema = PersonBaseSchema.extend({
  role: z.literal("jockey"),
  attributes: JockeyAttributesSchema,
  /** An apprentice claims by winners: 7 lb under 20, 5 under 50, 3 under 95 (DESIGN.md §9; 5 Dec 2026). */
  apprentice: z.boolean().default(false),
  /** Winners in a career, before and in this world. */
  career_wins: z.number().int().min(0).default(0),
  /** Retired at the turn of a year; never booked again. */
  retired_on: IsoDateSchema.nullable().default(null),
  /** Retainers held: first call to one yard, perhaps second call to another (DESIGN.md §7; 5 Dec 2026). */
  retainers: z.array(RetainerSchema).default([]),
  /** Out until this day: a stewards' ban, or hurt in a race (DESIGN.md §9 "The jockeys"; 5 Dec 2026). */
  banned_until: IsoDateSchema.nullable().default(null),
  injured_until: IsoDateSchema.nullable().default(null),
});
export type Jockey = z.infer<typeof JockeySchema>;

export const OwnerTypeSchema = z.enum([
  "hobby",
  "syndicate",
  "businessman",
  "farmer_breeder",
  "patron",
  "overseas",
]);
export type OwnerType = z.infer<typeof OwnerTypeSchema>;

export const OwnerHorseTypePrefSchema = z.enum([
  "two_year_old",
  "sprinter",
  "miler",
  "middle_distance",
  "stayer",
  "handicapper",
  "any",
]);

export const OwnerAttributesSchema = z.strictObject({
  wealth: AttributeSchema,
  patience: AttributeSchema,
  ambition: AttributeSchema,
  loyalty: AttributeSchema,
  interference: AttributeSchema,
  owner_type: OwnerTypeSchema,
  preferences: z.strictObject({
    code: RaceCodeSchema,
    horse_type: OwnerHorseTypePrefSchema,
  }),
});

export const OwnerSchema = PersonBaseSchema.extend({
  role: z.literal("owner"),
  attributes: OwnerAttributesSchema,
  /** Registered colours, unique within the world (DESIGN.md §9 "Silks"). */
  silks: SilksSpecSchema,
  /** Months in a row the owner has paid the player late (DESIGN.md §10 "Owners' payment behaviour"). */
  late_months: z.number().int().min(0).default(0),
  /** What they owe the player's yard, and when it is due. */
  arrears: MoneySchema.min(0).default(0),
  arrears_due: IsoDateSchema.nullable().default(null),
});
export type Owner = z.infer<typeof OwnerSchema>;

/** Stable staff roles and their key attributes (DESIGN.md §9 table). */
export const StaffAttributesSchema = z.discriminatedUnion("staff_role", [
  z.strictObject({
    staff_role: z.literal("assistant_trainer"),
    judgement: AttributeSchema,
    management: AttributeSchema,
    /** Catching trouble early: warnings sooner, a few injuries headed off (brief 6.8 part B). */
    horsemanship: AttributeSchema.default(50),
    /** The style of their messages. */
    voice: AttributeSchema.default(50),
    /** Their blind spot: points they over- (or under-) rate speed and stamina by, found by experience. */
    bias: z.strictObject({ speed: z.number(), stamina: z.number() }).optional(),
  }),
  z.strictObject({
    staff_role: z.literal("head_lad"),
    horsemanship: AttributeSchema,
    attention: AttributeSchema,
  }),
  z.strictObject({
    staff_role: z.literal("work_rider"),
    feel: AttributeSchema,
    communication: AttributeSchema,
  }),
  z.strictObject({
    staff_role: z.literal("travelling_head"),
    organisation: AttributeSchema,
  }),
  z.strictObject({
    staff_role: z.literal("stable_hand"),
    diligence: AttributeSchema,
  }),
  z.strictObject({
    staff_role: z.literal("vet"),
    diagnostics: AttributeSchema,
  }),
  z.strictObject({
    staff_role: z.literal("farrier"),
    craft: AttributeSchema,
  }),
  z.strictObject({
    staff_role: z.literal("physio"),
    craft: AttributeSchema,
  }),
  z.strictObject({
    staff_role: z.literal("secretary"),
    efficiency: AttributeSchema,
  }),
]);
export type StaffAttributes = z.infer<typeof StaffAttributesSchema>;
export type StaffRole = StaffAttributes["staff_role"];

export const StaffSchema = PersonBaseSchema.extend({
  role: z.literal("staff"),
  /** The player's yard's read of them (5 Dec 2026); absent for everyone else and older saves. */
  read: StaffReadSchema.optional(),
  morale: PercentSchema,
  ambition: AttributeSchema,
  attributes: StaffAttributesSchema,
});
export type Staff = z.infer<typeof StaffSchema>;

export const PersonSchema = z.discriminatedUnion("role", [
  TrainerSchema,
  JockeySchema,
  OwnerSchema,
  StaffSchema,
]);
export type Person = z.infer<typeof PersonSchema>;
