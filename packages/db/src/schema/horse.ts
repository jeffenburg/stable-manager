import type {
  Archetype,
  Headgear,
  HorseState,
  HorseStatus,
  PerceivedAttributes,
  RunningStyle,
  Sex,
  TrueAttributes,
} from "@stable/sim";
import {
  date,
  doublePrecision,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { worldId } from "./common";
import { person } from "./person";
import { stable } from "./stable";

/**
 * DESIGN.md §16 `horse`. The three hidden blocks are jsonb so the schema does
 * not churn while attributes are tuned. Handicap marks and injuries live
 * inside `state` for Phase 0; §16's `horse_rating` and `injury` tables come
 * when something needs to query them.
 *
 * `perceived_attributes` is the holding stable's view (see the TODO on the
 * sim schema); the per-perceiver table is a later migration.
 */
export const horse = pgTable(
  "horse",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    sex: text("sex").$type<Sex>().notNull(),
    dob: date("dob", { mode: "string" }).notNull(),
    sire_text: text("sire_text").notNull(),
    dam_text: text("dam_text").notNull(),
    archetype: text("archetype").$type<Archetype>().notNull(),
    stable_id: text("stable_id"),
    owner_id: text("owner_id").notNull(),
    true_attributes: jsonb("true_attributes").$type<TrueAttributes>().notNull(),
    perceived_attributes: jsonb("perceived_attributes").$type<PerceivedAttributes>().notNull(),
    state: jsonb("state").$type<HorseState>().notNull(),
    running_style: text("running_style").$type<RunningStyle>().notNull(),
    headgear: jsonb("headgear").$type<Headgear[]>().notNull(),
    status: text("status").$type<HorseStatus>().notNull(),
    value: doublePrecision("value").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.stable_id],
      foreignColumns: [stable.world_id, stable.id],
      name: "horse_stable_fk",
    }).onDelete("set null"),
    foreignKey({
      columns: [t.world_id, t.owner_id],
      foreignColumns: [person.world_id, person.id],
      name: "horse_owner_fk",
    }),
    index("horse_world_stable_idx").on(t.world_id, t.stable_id),
    index("horse_world_owner_idx").on(t.world_id, t.owner_id),
    index("horse_world_status_idx").on(t.world_id, t.status),
  ],
);
