import type { Difficulty, Jurisdiction, Player } from "@stable/sim";
import { date, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * One row per save (DESIGN.md §16 `world`). `user_id` is the Supabase Auth
 * user (auth.users.id); it is nullable so the harness can write worlds that
 * belong to nobody, and RLS hides such rows from every client.
 *
 * Jurisdictions ride along as jsonb: they are reference data today, but a
 * save must keep the rules it was created under.
 */
export const world = pgTable(
  "world",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id"),
    name: text("name").notNull(),
    seed: text("seed").notNull(),
    current_date: date("current_date", { mode: "string" }).notNull(),
    difficulty: jsonb("difficulty").$type<Difficulty>().notNull(),
    /** The ratings scale the world was built on (DESIGN.md §7, §15); null before the scale existed. */
    rating_scale: integer("rating_scale"),
    /** The AI economy the world was built on (DESIGN.md §10, §15); null before it existed. */
    economy_version: integer("economy_version"),
    player_stable_id: text("player_stable_id"),
    /** The player's registration (DESIGN.md §14 "New career flow"). */
    player: jsonb("player").$type<Player>(),
    jurisdictions: jsonb("jurisdictions").$type<Jurisdiction[]>().notNull(),
    created_at: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("world_user_id_idx").on(t.user_id)],
);
