import type {
  DrawBias,
  Handedness,
  LatLng,
  RaceCode,
  Surface,
  Topography,
  Track,
} from "@stable/sim";
import {
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { worldId } from "./common";

/**
 * Tracks and courses are copied into each world rather than shared reference
 * data (a deliberate deviation from DESIGN.md §16, recorded in CLAUDE.md):
 * a later content update must never alter an existing save.
 */
export const track = pgTable(
  "track",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    jurisdiction: text("jurisdiction").notNull(),
    name: text("name").notNull(),
    location: jsonb("location").$type<LatLng>().notNull(),
    nearest_hub: text("nearest_hub").notNull(),
    handedness: text("handedness").$type<Handedness>().notNull(),
    topography: jsonb("topography").$type<Topography[]>().notNull(),
    going_model: jsonb("going_model").$type<Track["going_model"]>().notNull(),
    prestige: integer("prestige").notNull(),
    facilities: jsonb("facilities").$type<Track["facilities"]>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.world_id, t.id] })],
);

export const course = pgTable(
  "course",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    track_id: text("track_id").notNull(),
    name: text("name").notNull(),
    code: text("code").$type<RaceCode>().notNull(),
    surface: text("surface").$type<Surface>().notNull(),
    handedness: text("handedness").$type<Handedness>().notNull(),
    distances_f: jsonb("distances_f").$type<number[]>().notNull(),
    straight_length_f: doublePrecision("straight_length_f").notNull(),
    /** Course character ratings 1–5 (COURSE-NOTES.md); pace_bias is −2..2. */
    stiffness: integer("stiffness").notNull(),
    stiffness_soft: integer("stiffness_soft"),
    tightness: integer("tightness").notNull(),
    pace_bias: integer("pace_bias").notNull(),
    traffic_risk: integer("traffic_risk").notNull(),
    ground_sensitivity: integer("ground_sensitivity").notNull(),
    draw_bias: jsonb("draw_bias").$type<DrawBias[]>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.track_id],
      foreignColumns: [track.world_id, track.id],
      name: "course_track_fk",
    }).onDelete("cascade"),
    index("course_world_track_idx").on(t.world_id, t.track_id),
  ],
);
