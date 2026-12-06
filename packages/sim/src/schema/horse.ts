import { z } from "zod";
import {
  AttributeSchema,
  EstimateSchema,
  FurlongsSchema,
  GoingIndexSchema,
  IdSchema,
  IsoDateSchema,
  MoneySchema,
  PercentSchema,
  RaceCodeSchema,
  UnitSchema,
} from "./common";
import {
  EffortSchema,
  MoreInstructionsSchema,
  RidePositionSchema,
  RunningInstructionSchema,
} from "./orders";

/**
 * A horse is three layers (DESIGN.md §5): true attributes the engine reads,
 * perceived attributes the player's staff believe, and public record. The
 * perceived block here is the view of the horse's *current* stable; it resets
 * when the horse changes hands.
 */

export const ArchetypeSchema = z.enum([
  "speedy_2yo",
  "sprinter",
  "miler",
  "middle_distance",
  "stayer",
  "mudlark",
  "fast_ground",
  "all_weather_specialist",
  "quirky_talent",
  "iron_horse",
  "generic",
]);
export type Archetype = z.infer<typeof ArchetypeSchema>;

export const SexSchema = z.enum(["colt", "filly", "gelding", "horse", "mare"]);
export type Sex = z.infer<typeof SexSchema>;

export const DevelopmentCurveSchema = z.enum(["early", "normal", "late"]);
export type DevelopmentCurve = z.infer<typeof DevelopmentCurveSchema>;

export const RunningStyleSchema = z.enum([
  "front_runner",
  "prominent",
  "mid_division",
  "hold_up",
  "unknown",
]);
export type RunningStyle = z.infer<typeof RunningStyleSchema>;

export const HeadgearSchema = z.enum(["blinkers", "visor", "cheekpieces", "hood", "tongue_tie"]);
export type Headgear = z.infer<typeof HeadgearSchema>;

/** `yearling`: of the new crop, unbroken, cannot be entered (DESIGN.md §11 "The new crop"). */
export const HorseStatusSchema = z.enum([
  "in_training",
  "injured",
  "retired",
  "for_sale",
  "yearling",
]);

/** How a horse of the new crop came to its owner: kept, sold privately, or for the sale. */
export const CropRouteSchema = z.enum(["homebred", "private", "sale"]);
export type CropRoute = z.infer<typeof CropRouteSchema>;

/** Training regimes (DESIGN.md §6). National Hunt schooling and the holiday wait for Phase 2. */
export const RegimeKindSchema = z.enum([
  "box_rest",
  "easy",
  "routine",
  "work",
  "strong_work",
  "swimming",
  "away_day",
  /** The winter holiday (DESIGN.md §6 "Turned out"; 5 Dec 2026). */
  "turned_out",
]);
export type RegimeKind = z.infer<typeof RegimeKindSchema>;

export const WorkGallopSchema = z.enum(["sprint", "sustained", "uphill"]);
export type WorkGallop = z.infer<typeof WorkGallopSchema>;

export const RegimeSchema = z.strictObject({
  kind: RegimeKindSchema,
  /** Work regimes only: which attribute the gallop leans on. */
  gallop: WorkGallopSchema.nullable(),
});
export type Regime = z.infer<typeof RegimeSchema>;

/** Who picks the horse's regime (DESIGN.md §6): the assistant trainer, or the player by hand. */
export const PlanModeSchema = z.enum(["assistant", "manual"]);
export type PlanMode = z.infer<typeof PlanModeSchema>;
export const PlanSchema = z.strictObject({
  mode: PlanModeSchema,
  /** The race the horse is being aimed at, when there is one. */
  target_race_id: IdSchema.nullable(),
});
export type Plan = z.infer<typeof PlanSchema>;
export type HorseStatus = z.infer<typeof HorseStatusSchema>;

/**
 * True attributes that are plain numbers and therefore carry a perceived
 * (mean, sd) estimate. Kept as a list so perception code can iterate.
 */
export const SCALAR_ATTRIBUTE_KEYS = [
  "speed",
  "stamina",
  "acceleration",
  "cruising",
  "gate",
  "balance",
  "temperament",
  "courage",
  "soundness",
  "constitution",
  "trainability",
  "optimal_trip",
  "trip_tolerance",
  "going_pref",
  "going_tolerance",
  "handedness_pref",
  "potential",
] as const;
export const ScalarAttributeKeySchema = z.enum(SCALAR_ATTRIBUTE_KEYS);
export type ScalarAttributeKey = z.infer<typeof ScalarAttributeKeySchema>;

/** A horse's quirks (DESIGN.md §7 "More instructions"; brief 6.8, 5 Dec 2026). */
export const QuirkSchema = z.enum([
  "keen",
  "idles",
  "hates_kickback",
  "needs_pace",
  "dominates",
  "lazy",
  "hangs_left",
  "hangs_right",
  "slow_to_stride",
]);
export type Quirk = z.infer<typeof QuirkSchema>;

export const SurfacePrefSchema = z.strictObject({
  turf: UnitSchema,
  aw: UnitSchema,
  dirt: UnitSchema,
});

export const TrueAttributesSchema = z.strictObject({
  speed: AttributeSchema,
  stamina: AttributeSchema,
  acceleration: AttributeSchema,
  cruising: AttributeSchema,
  gate: AttributeSchema,
  /** National Hunt only. Present in the model, unused by v1 logic. */
  jumping: z.strictObject({ hurdle: AttributeSchema, chase: AttributeSchema }).optional(),
  balance: AttributeSchema,
  temperament: AttributeSchema,
  courage: AttributeSchema,
  soundness: AttributeSchema,
  constitution: AttributeSchema,
  trainability: AttributeSchema,
  /** Distance in furlongs at which the horse is best. */
  optimal_trip: FurlongsSchema,
  /** Width of the trip curve: a versatile horse vs a specialist. */
  trip_tolerance: AttributeSchema,
  /** Centre of the going curve on the 1 (firm) to 7 (heavy) index. */
  going_pref: GoingIndexSchema,
  going_tolerance: AttributeSchema,
  surface_pref: SurfacePrefSchema,
  /** −1 (left-handed) to +1 (right-handed); 0 = no preference. */
  handedness_pref: z.number().min(-1).max(1),
  /** Ceiling the horse can develop toward; revealed slowly. */
  potential: AttributeSchema,
  development_curve: DevelopmentCurveSchema,
  /** None, one or two; hidden like the rest (DESIGN.md §7; 5 Dec 2026). */
  quirks: z.array(QuirkSchema).default([]),
});
export type TrueAttributes = z.infer<typeof TrueAttributesSchema>;

export const PerceivedAttributesSchema = z.strictObject({
  speed: EstimateSchema,
  stamina: EstimateSchema,
  acceleration: EstimateSchema,
  cruising: EstimateSchema,
  gate: EstimateSchema,
  balance: EstimateSchema,
  temperament: EstimateSchema,
  courage: EstimateSchema,
  soundness: EstimateSchema,
  constitution: EstimateSchema,
  trainability: EstimateSchema,
  optimal_trip: EstimateSchema,
  trip_tolerance: EstimateSchema,
  going_pref: EstimateSchema,
  going_tolerance: EstimateSchema,
  handedness_pref: EstimateSchema,
  potential: EstimateSchema,
  surface_pref: z.strictObject({
    turf: EstimateSchema,
    aw: EstimateSchema,
    dirt: EstimateSchema,
  }),
  /** Belief over the maturity type, as weights that sum to about 1. */
  development_curve: z.strictObject({
    early: UnitSchema,
    normal: UnitSchema,
    late: UnitSchema,
  }),
  /** The quirks the yard has learned from races (DESIGN.md §7; 5 Dec 2026). */
  quirks: z.array(QuirkSchema).default([]),
});
export type PerceivedAttributes = z.infer<typeof PerceivedAttributesSchema>;

export const InjuryTypeSchema = z.enum([
  "tendon",
  "ligament",
  "fracture",
  "muscle",
  "joint",
  "foot",
  "respiratory",
  "illness",
  "knock",
  "other",
]);
export type InjuryType = z.infer<typeof InjuryTypeSchema>;

export const InjurySchema = z.strictObject({
  type: InjuryTypeSchema,
  /** The diagnosis in the yard's words, "a stone bruise" (4 Dec 2026); absent in older saves. */
  name: z.string().min(1).optional(),
  /** 1 (minor) to 5 (career-threatening). */
  severity: z.number().int().min(1).max(5),
  started: IsoDateSchema,
  days_out: z.number().int().min(0),
  recurrence_risk: UnitSchema,
  /** Permanent attribute damage, as deltas on the 1–100 scale. */
  permanent_effects: z.partialRecord(ScalarAttributeKeySchema, z.number()),
});
export type Injury = z.infer<typeof InjurySchema>;

/** Official rating per jurisdiction and code (DESIGN.md §16 horse_rating). */
/** One move of a mark (DESIGN.md §7 "Handicapper"): when, from what, to what, after which race, and why. */
export const MarkChangeSchema = z.strictObject({
  date: IsoDateSchema,
  from: z.number().int().nullable(),
  to: z.number().int(),
  race_id: IdSchema.nullable(),
  reason: z.enum(["won", "placed", "beaten", "first_mark", "provisional"]),
});
export type MarkChange = z.infer<typeof MarkChangeSchema>;

export const HandicapMarkSchema = z.strictObject({
  jurisdiction: z.string().min(2).max(3),
  code: RaceCodeSchema,
  /** Null until the horse has qualified for a mark. */
  mark: z.number().int().nullable(),
  runs_count: z.number().int().min(0),
  /** Wins under this jurisdiction and code; maiden and novice eligibility read it. */
  wins: z.number().int().min(0),
  /** Wins at each pattern level; penalties in conditions and pattern races read it. */
  pattern_wins: z.strictObject({
    group1: z.number().int().min(0),
    group2: z.number().int().min(0),
    group3: z.number().int().min(0),
    listed: z.number().int().min(0),
  }),
  last_assessed: IsoDateSchema.nullable(),
  /** Every move of the mark, oldest first; empty for a horse the handicapper has never touched. */
  history: z.array(MarkChangeSchema).default([]),
});
export type HandicapMark = z.infer<typeof HandicapMarkSchema>;

export const HorseStateSchema = z.strictObject({
  fitness: PercentSchema,
  fatigue: PercentSchema,
  freshness: PercentSchema,
  condition: PercentSchema,
  injuries: z.array(InjurySchema),
  /** Slow random walk, −5 to +5, modelling a horse "coming to itself". */
  form_cycle: z.number().min(-5).max(5),
  handicap_marks: z.array(HandicapMarkSchema),
  /** The regime the yard has the horse on; routine canters when unset. */
  regime: RegimeSchema.optional(),
  /** Who sets the regime; unset means the assistant, unless a regime was set by hand before plans existed. */
  plan: PlanSchema.optional(),
  /** A stewards' ban runs to this date inclusive (DESIGN.md §9); unset or null when free to run. */
  banned_until: IsoDateSchema.nullable().optional(),
  /** When an AI yard put the horse up for sale (DESIGN.md §12); unset when not listed. */
  listed_at: IsoDateSchema.optional(),
  /** The reserve on one of ours listed for sale (DESIGN.md §12 "Selling one of ours"; 5 Dec 2026). */
  reserve: z.number().min(0).optional(),
  /** The horse's last change of hands (a private sale or a claim), for the paper and the record. */
  last_sale: z
    .strictObject({
      date: IsoDateSchema,
      price: z.number().min(0),
      from_stable_id: IdSchema.nullable(),
      to_stable_id: IdSchema,
      kind: z.enum(["private", "claim"]),
    })
    .optional(),
  /** Injuries healed, newest last, each with the day the horse came back; the recurrence risk reads it. */
  injury_history: z.array(InjurySchema.extend({ healed: IsoDateSchema })).optional(),
  /** When the work rider last reported, and when the vet last warned. */
  last_work_report: IsoDateSchema.optional(),
  /** When the horse last went up the gallops under the trainer's eye (DESIGN.md §6; 5 Dec 2026). */
  last_gallop: IsoDateSchema.optional(),
  /** The trainer's usual instructions for the horse, applied at declaration (DESIGN.md §7; 5 Dec 2026). */
  usual: z
    .strictObject({
      instructions: RunningInstructionSchema.nullable(),
      effort: EffortSchema,
      position: RidePositionSchema.nullable(),
      more: MoreInstructionsSchema.nullable(),
    })
    .optional(),
  /** What one of ours did this morning, when it was work: the gallops are viewed from it (5 Dec 2026). */
  worked: z
    .strictObject({
      date: IsoDateSchema,
      kind: RegimeKindSchema,
      gallop: WorkGallopSchema.nullable(),
    })
    .optional(),
  last_vet_warning: IsoDateSchema.optional(),
  /** The four dynamic states as they stood when the day began, for day-on-day arrows. */
  yesterday: z
    .strictObject({
      fitness: PercentSchema,
      fatigue: PercentSchema,
      freshness: PercentSchema,
      condition: PercentSchema,
    })
    .optional(),
});
export type HorseState = z.infer<typeof HorseStateSchema>;

export const HorseSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  /**
   * True while the horse has no registered name (a yearling, DESIGN.md §11 "Naming"): `name`
   * then holds its pedigree title ("Golden Harbour – Quiet Whisper colt"). It cannot be entered
   * until named. Absent means named.
   */
  unnamed: z.boolean().optional(),
  /** Of the new crop: how it came to its owner (DESIGN.md §11 "The new crop"). Absent otherwise. */
  crop_route: CropRouteSchema.optional(),
  /** Its retirement (DESIGN.md §11 "Retirement"): absent while it races. */
  retirement: z
    .strictObject({
      date: IsoDateSchema,
      reason: z.enum(["age", "form", "injury", "owner", "player"]),
      destination: z.enum([
        "stud",
        "paddocks",
        "hunting",
        "pointing",
        "eventing",
        "showjumping",
        "polo",
        "riding",
        "home",
      ]),
      /** "retired to stud at Hartley Park Stud" */
      note: z.string().min(1),
      /** The yard it left. */
      from_stable: IdSchema.nullable(),
    })
    .optional(),
  /** A sale lot's result (DESIGN.md §11 "The yearling sale"): absent until it has been sold. */
  sale: z
    .strictObject({
      year: z.number().int(),
      lot: z.number().int().min(1),
      /** The hammer price; null when it was bought back. */
      price: MoneySchema.min(0).nullable(),
      /** Who bought it, as the room knew them, or "bought back". */
      buyer: z.string().min(1),
      vendor: z.string().min(1),
      /** What the player bid in the ring, when they did. */
      player_bid: MoneySchema.min(0).optional(),
    })
    .optional(),
  sex: SexSchema,
  dob: IsoDateSchema,
  /** Cosmetic pedigree text in v1 (DESIGN.md §5 "Archetypes"). */
  sire_text: z.string().min(1),
  dam_text: z.string().min(1),
  archetype: ArchetypeSchema,
  /** Null when the horse is between yards (at a sale, retired). */
  stable_id: IdSchema.nullable(),
  owner_id: IdSchema,
  true_attributes: TrueAttributesSchema,
  /**
   * The current holder's view of the horse, and nothing more. It belongs to
   * `stable_id`, so whenever the horse changes stable it must be re-initialised
   * from the public record (form, mark, pedigree text) with a wide sd; the new
   * yard inherits none of the old yard's knowledge.
   *
   * TODO(perception): replace with a per-perceiver table (horse, stable, attr,
   * mean, sd, updated_at) per DESIGN.md §16 `horse_perception`, so AI stables
   * and the player can hold different beliefs about the same horse at a sale.
   */
  perceived_attributes: PerceivedAttributesSchema,
  state: HorseStateSchema,
  running_style: RunningStyleSchema,
  headgear: z.array(HeadgearSchema),
  status: HorseStatusSchema,
  /** Market value from public information (DESIGN.md §10 "Horse valuation"). */
  value: MoneySchema.min(0),
});
export type Horse = z.infer<typeof HorseSchema>;
