import { z } from "zod";
import { IdSchema, IsoDateSchema } from "./common";
import { SilksSpecSchema } from "./silks";
import { ApplicantSchema, PoachSchema, RenewalSchema, VacancySchema } from "./staff";

/**
 * The player's registration (DESIGN.md §14 "New career flow"): who they are,
 * where the yard is, the silks they registered, and which start they took.
 * Null in harness worlds and before the career flow has finished.
 */

/** Sets the local tracks and travel costs. Nothing else. */
export const RegionSchema = z.enum(["newmarket", "north", "south", "midlands"]);
export type Region = z.infer<typeof RegionSchema>;

/** Go to the sales (harder) or pick a first owner (gentler). Null until chosen. */
export const StartModeSchema = z.enum(["sales", "first_owner"]);
export type StartMode = z.infer<typeof StartModeSchema>;

/** A horse the player follows (DESIGN.md §12 "Following"; 4 Dec 2026), with their own note. */
export const FollowSchema = z.strictObject({
  horse_id: IdSchema,
  since: IsoDateSchema,
  note: z.string().max(200),
  reason: z.string().nullable(),
});

/** An offer the player made for a horse in another yard (DESIGN.md §12 "Offers"; 4 Dec 2026). */
export const OfferSchema = z.strictObject({
  horse_id: IdSchema,
  amount: z.number().positive(),
  made: IsoDateSchema,
  answered: IsoDateSchema.nullable(),
  outcome: z.enum(["pending", "accepted", "countered", "refused", "lapsed"]),
  /** The price the owner would take, when they countered. */
  counter: z.number().positive().nullable(),
});
export type Offer = z.infer<typeof OfferSchema>;

/**
 * An order on a claiming or selling race, lodged before the off and settled when it is run
 * (DESIGN.md §12 "Claimers and sellers"; 6 Dec 2026): claim a runner at the race's price, bid
 * up to a limit for the winner of a seller, or let one of ours go if it wins a seller.
 */
export const RaceOrderSchema = z.strictObject({
  race_id: IdSchema,
  horse_id: IdSchema,
  kind: z.enum(["claim", "bid", "let_go"]),
  /** A bid's limit; null for a claim (the race's price) and for letting go. */
  limit: z.number().positive().nullable(),
  lodged: IsoDateSchema,
});
export type RaceOrder = z.infer<typeof RaceOrderSchema>;

/** What the player is after at a sale (DESIGN.md §11 "Shopping with a brief", part 2). */
/** The yard's licence tier, from its record against the other yards (DESIGN.md §9; 5 Dec 2026). */
export const TierSchema = z.enum(["licensed", "established", "leading", "champion"]);
export type Tier = z.infer<typeof TierSchema>;

/** A yard's tier as the turf review set it: the record points over three seasons and the rank. */
export const TierStandingSchema = z.strictObject({
  tier: TierSchema,
  before: TierSchema,
  points: z.number().min(0),
  rank: z.number().int().min(1),
  of: z.number().int().min(1),
});
export type TierStanding = z.infer<typeof TierStandingSchema>;

/** A yard's year in numbers: runs, winners, places, strike rate (%), prize money won. */
export const YearNumbersSchema = z.strictObject({
  runs: z.number().int().min(0),
  wins: z.number().int().min(0),
  places: z.number().int().min(0),
  strike_rate: z.number().min(0).max(100),
  prize: z.number().min(0),
});
export type YearNumbers = z.infer<typeof YearNumbersSchema>;

/** The turf season's review (DESIGN.md §14 "Brief 6.4 screens"; built 5 Dec 2026). */
export const SeasonReviewSchema = z.strictObject({
  year: z.number().int(),
  date: IsoDateSchema,
  numbers: YearNumbersSchema,
  /** Last year to the same day; null in the first season. */
  last: YearNumbersSchema.nullable(),
  best_horse: z.strictObject({ horse_id: IdSchema, name: z.string(), line: z.string() }).nullable(),
  best_day: z
    .strictObject({
      horse_id: IdSchema,
      race_id: IdSchema,
      words: z.string(),
      tier: z.enum(["routine", "pleased", "big_day", "career_day"]),
    })
    .nullable(),
  table: z.strictObject({
    position: z.number().int().min(1),
    of: z.number().int().min(1),
    leader: z.string(),
    leader_prize: z.number().min(0),
  }),
  reputation: z.number(),
  reputation_before: z.number().nullable(),
  /** The tier the review set (absent on reviews from before tiers). */
  tier: TierStandingSchema.optional(),
  owners: z.array(z.strictObject({ owner_id: IdSchema, name: z.string(), line: z.string() })),
  stories: z.array(z.string()),
  next: z.strictObject({
    turning_three: z.array(IdSchema),
    classic_hopes: z.array(IdSchema),
    yearlings: z.number().int().min(0),
    targets: z.array(IdSchema),
    sale_date: IsoDateSchema,
  }),
});
export type SeasonReview = z.infer<typeof SeasonReviewSchema>;

export const SaleBriefSchema = z.strictObject({
  trip: z.enum(["any", "sprint", "mile", "middle", "staying"]),
  sex: z.enum(["any", "colt", "filly"]),
  maturity: z.enum(["any", "early", "late"]),
  /** Unraced, or with a run behind it (5 Dec 2026; the career-start sale has both). */
  experience: z.enum(["any", "unraced", "raced"]).default("any"),
  /** The most the player would pay; null for no limit. */
  max_price: z.number().min(0).nullable(),
});
export type SaleBrief = z.infer<typeof SaleBriefSchema>;

export const PlayerSchema = z.strictObject({
  name: z.string().min(1),
  stable_name: z.string().min(1),
  region: RegionSchema,
  silks: SilksSpecSchema,
  start: StartModeSchema.nullable(),
  /** Consecutive month-ends past the overdraft limit (DESIGN.md §10 "The bank"); three end the game. */
  months_past_limit: z.number().int().min(0).default(0),
  /** The day the bank called it; the save is then read-only. */
  game_over_on: IsoDateSchema.nullable().default(null),
  /** Horses to follow (DESIGN.md §12; 4 Dec 2026). Absent in older saves, so defaulted. */
  following: z.array(FollowSchema).default([]),
  /** Offers made for other yards' horses, pending and recently answered (4 Dec 2026). */
  offers: z.array(OfferSchema).default([]),
  /** Lots starred in the October sale's catalogue: they come into the ring for the player. */
  sale_shortlist: z.array(IdSchema).default([]),
  /** The brief for the sales, kept until changed (DESIGN.md §11, part 2). */
  sale_brief: SaleBriefSchema.nullable().default(null),
  /** Sale lots the yard has inspected (DESIGN.md §11, part 3): horse ids. */
  sale_inspected: z.array(IdSchema).default([]),
  /** The turf season's reviews, one a year, as worked out on the day (DESIGN.md §14; 5 Dec 2026). */
  reviews: z.array(SeasonReviewSchema).default([]),
  /** Jockeys the player follows (DESIGN.md §9 "The jockeys"; 5 Dec 2026). */
  following_jockeys: z.array(IdSchema).default([]),
  /** The licence tier, set at each turf review; every yard starts Licensed. */
  tier: TierSchema.default("licensed"),
  /** Hiring (DESIGN.md §9 "The staff page, hiring…"; 5 Dec 2026): the open vacancy and its applicants. */
  vacancy: VacancySchema.nullable().default(null),
  applicants: z.array(ApplicantSchema).default([]),
  /** A bigger yard's approach for our assistant, and a contract up for renewal. */
  poach: PoachSchema.nullable().default(null),
  renewal: RenewalSchema.nullable().default(null),
  /** Claims and seller bids lodged for races not yet run (6 Dec 2026). Absent in older saves. */
  race_orders: z.array(RaceOrderSchema).default([]),
});
export type Player = z.infer<typeof PlayerSchema>;

export const REGION_LABEL: Record<Region, string> = {
  newmarket: "Newmarket",
  north: "North",
  south: "South",
  midlands: "Midlands",
};
