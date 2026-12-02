import { z } from "zod";
import {
  FurlongsSchema,
  HandednessSchema,
  IdSchema,
  LatLngSchema,
  RaceCodeSchema,
  SurfaceSchema,
  UnitSchema,
} from "./common";

/**
 * Tracks are real and the only real-world named entities in the game
 * (DESIGN.md §4 "Tracks"). Everything that makes placement a skill lives here.
 */

export const TopographySchema = z.enum([
  "galloping",
  "undulating",
  "tight",
  "stiff_finish",
  "downhill",
  "uphill_finish",
  "flat",
]);
export type Topography = z.infer<typeof TopographySchema>;

/**
 * Draw effect over a band of distances (DESIGN.md §4 "Course character").
 * `pace_side` means the bias is real but follows wherever the early leaders
 * go, so it is not predictable from the stall number alone. `condition`
 * limits the bias to soft ground.
 */
export const DrawBiasSchema = z.strictObject({
  /** Inclusive distance band in furlongs. */
  distance_f: z.tuple([FurlongsSchema, FurlongsSchema]),
  favoured: z.enum(["low", "high", "pace_side"]),
  /** 0 (none) to 3 (decisive). About 1 lb per point between best and worst stall. */
  strength: z.number().min(0).max(3),
  condition: z.enum(["soft"]).optional(),
});
export type DrawBias = z.infer<typeof DrawBiasSchema>;

/** 1–5 course ratings (packages/content/COURSE-NOTES.md "Scales"). */
const RatingSchema = z.number().int().min(1).max(5);

/** A course variant at a track: Round, Straight, Inner, Hurdle, Chase, AW. */
export const CourseSchema = z.strictObject({
  id: IdSchema,
  track_id: IdSchema,
  /** Variant name, e.g. "Round", "Straight", "Inner". */
  name: z.string().min(1),
  code: RaceCodeSchema,
  surface: SurfaceSchema,
  handedness: HandednessSchema,
  /** Race distances offered on this variant, in furlongs. */
  distances_f: z.array(FurlongsSchema).min(1),
  /** Length of the home straight in furlongs (2.5 at Chester, 5+ at Newmarket). */
  straight_length_f: z.number().min(0),
  /** 1 = speed track, flat finish; 5 = stamina-sapping, uphill finish. */
  stiffness: RatingSchema,
  /** Stiffness on soft or heavy ground where it differs (Haydock: 2 on good, 4 on soft). */
  stiffness_soft: RatingSchema.optional(),
  /** 1 = wide, galloping; 5 = sharp, constantly turning. */
  tightness: RatingSchema,
  /** −2 = hold-up horses favoured (long straight); +2 = front-runners favoured. */
  pace_bias: z.number().int().min(-2).max(2),
  /** 1 = hard-luck stories rare; 5 = a clear run is a real variable. */
  traffic_risk: RatingSchema,
  /** How much the course's character changes when the ground goes soft (turf only). */
  ground_sensitivity: RatingSchema,
  draw_bias: z.array(DrawBiasSchema),
});
export type Course = z.infer<typeof CourseSchema>;

export const TrackSchema = z.strictObject({
  id: IdSchema,
  jurisdiction: z.string().min(2).max(3),
  name: z.string().min(1),
  location: LatLngSchema,
  /** Id of the nearest travel hub in the jurisdiction. */
  nearest_hub: IdSchema,
  /** Handedness of the main round course. */
  handedness: HandednessSchema,
  topography: z.array(TopographySchema),
  courses: z.array(CourseSchema).min(1),
  going_model: z.strictObject({
    /** How fast the ground dries after rain: 0 (bog) to 1 (drains overnight). */
    drainage: UnitSchema,
    /** Going index the track sits at in an average week. */
    typical_going: z.number().min(1).max(7),
  }),
  /** 1 (gaff) to 5 (Ascot, Newmarket). Drives prize levels and owner satisfaction. */
  prestige: z.number().int().min(1).max(5),
  facilities: z.strictObject({
    /** 1–5. Affects condition and temperament effects of a trip to the races. */
    stabling_quality: z.number().int().min(1).max(5),
    /** Walk from racecourse stables to the parade ring, in metres. */
    parade_distance_m: z.number().int().min(0),
  }),
});
export type Track = z.infer<typeof TrackSchema>;
