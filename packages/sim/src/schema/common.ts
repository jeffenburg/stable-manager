import { z } from "zod";

/**
 * Shared primitives. Entity field names are snake_case to match DESIGN.md §5,
 * §9 and the table definitions in §16, so the DB schema can be derived 1:1.
 */

/** Entity identifier. Generated deterministically, e.g. "horse_0017". */
export const IdSchema = z.string().min(1);
export type Id = z.infer<typeof IdSchema>;

/** Calendar date as "YYYY-MM-DD". The sim never handles Date objects. */
export const IsoDateSchema = z.iso.date();
export type IsoDate = z.infer<typeof IsoDateSchema>;

/** Game attribute on the 1–100 scale (DESIGN.md §5). Fractional during development. */
export const AttributeSchema = z.number().min(1).max(100);
export type Attribute = z.infer<typeof AttributeSchema>;

/** 0–100 dynamic state value (fitness, fatigue, freshness, condition, reputation...). */
export const PercentSchema = z.number().min(0).max(100);

/** 0–1 affinity, probability or rate. */
export const UnitSchema = z.number().min(0).max(1);

/** Money in the jurisdiction's currency units. May be negative for balances. */
export const MoneySchema = z.number();

/** Distance in furlongs. Flat racing runs from 5f to about 22f. */
export const FurlongsSchema = z.number().min(4).max(40);

/** Going index: 1 = firm, 4 = good, 7 = heavy (DESIGN.md §20). */
export const GoingIndexSchema = z.number().min(1).max(7);
export type GoingIndex = z.infer<typeof GoingIndexSchema>;

/**
 * Race code. Only "flat" is simulated in v1; the others exist so the data
 * model stays open to the jumping module (CLAUDE.md non-negotiables).
 */
export const RaceCodeSchema = z.enum(["flat", "hurdle", "chase"]);
export type RaceCode = z.infer<typeof RaceCodeSchema>;

export const SurfaceSchema = z.enum(["turf", "polytrack", "tapeta", "fibresand", "dirt"]);
export type Surface = z.infer<typeof SurfaceSchema>;

/** Surface family used by horse preferences: all-weather groups the synthetic surfaces. */
export const SurfaceFamilySchema = z.enum(["turf", "aw", "dirt"]);
export type SurfaceFamily = z.infer<typeof SurfaceFamilySchema>;

export const HandednessSchema = z.enum(["left", "right", "straight"]);
export type Handedness = z.infer<typeof HandednessSchema>;

export const LatLngSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type LatLng = z.infer<typeof LatLngSchema>;

/** A perceived estimate of a hidden value: mean plus confidence as a standard deviation. */
export const EstimateSchema = z.strictObject({
  mean: z.number(),
  sd: z.number().min(0),
});
export type Estimate = z.infer<typeof EstimateSchema>;
