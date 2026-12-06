import type { Contract, Person, Retainer, Role, SilksSpec, StaffRead } from "@stable/sim";
import {
  boolean,
  date,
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
import { stable } from "./stable";

/**
 * DESIGN.md §16 `person`. One table for all four roles; the role-specific
 * attribute block is jsonb (hidden attributes). `morale` and `ambition` are
 * top-level on staff in the sim schema and null for everyone else.
 */
export const person = pgTable(
  "person",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    role: text("role").$type<Role>().notNull(),
    first_name: text("first_name").notNull(),
    last_name: text("last_name").notNull(),
    nationality: text("nationality").notNull(),
    dob: date("dob", { mode: "string" }).notNull(),
    reputation: doublePrecision("reputation").notNull(),
    stable_id: text("stable_id"),
    relationship_to_player: doublePrecision("relationship_to_player").notNull(),
    contract: jsonb("contract").$type<Contract>(),
    attributes: jsonb("attributes").$type<Person["attributes"]>().notNull(),
    morale: doublePrecision("morale"),
    ambition: doublePrecision("ambition"),
    /** Owners only (DESIGN.md §9 "Silks"). */
    silks: jsonb("silks").$type<SilksSpec>(),
    /** Owners only (DESIGN.md §10 "Owners' payment behaviour"). */
    late_months: integer("late_months"),
    arrears: doublePrecision("arrears"),
    arrears_due: date("arrears_due", { mode: "string" }),
    /** Jockeys only (DESIGN.md §9 "The jockeys"; brief 6.8, 5 Dec 2026). */
    apprentice: boolean("apprentice"),
    career_wins: integer("career_wins"),
    retired_on: date("retired_on", { mode: "string" }),
    retainers: jsonb("retainers").$type<Retainer[]>(),
    banned_until: date("banned_until", { mode: "string" }),
    injured_until: date("injured_until", { mode: "string" }),
    /** Staff only: the player's yard's read of them (brief 6.8 part B, 5 Dec 2026). */
    read: jsonb("read").$type<StaffRead>(),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.stable_id],
      foreignColumns: [stable.world_id, stable.id],
      name: "person_stable_fk",
    }).onDelete("set null"),
    index("person_world_stable_idx").on(t.world_id, t.stable_id),
    index("person_world_role_idx").on(t.world_id, t.role),
  ],
);
