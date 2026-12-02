import { z } from "zod";
import { SilksSpecSchema } from "./silks";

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

export const PlayerSchema = z.strictObject({
  name: z.string().min(1),
  stable_name: z.string().min(1),
  region: RegionSchema,
  silks: SilksSpecSchema,
  start: StartModeSchema.nullable(),
});
export type Player = z.infer<typeof PlayerSchema>;

export const REGION_LABEL: Record<Region, string> = {
  newmarket: "Newmarket",
  north: "North",
  south: "South",
  midlands: "Midlands",
};
