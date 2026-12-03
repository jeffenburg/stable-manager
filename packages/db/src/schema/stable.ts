import type { Facilities, Stable, TrainingPolicy } from "@stable/sim";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { worldId } from "./common";

/**
 * DESIGN.md §16 `stable`. `trainer_person` is a plain column rather than a
 * foreign key because person.stable_id already points the other way and the
 * two would form a cycle that complicates inserts.
 */
export const stable = pgTable(
  "stable",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    trainer_person: text("trainer_person").notNull(),
    is_player: boolean("is_player").notNull(),
    yard: jsonb("yard").$type<Stable["yard"]>().notNull(),
    reputation: doublePrecision("reputation").notNull(),
    integrity: doublePrecision("integrity").notNull(),
    balance: doublePrecision("balance").notNull(),
    overdraft_limit: doublePrecision("overdraft_limit").notNull(),
    box_count: integer("box_count").notNull(),
    facilities: jsonb("facilities").$type<Facilities>().notNull(),
    fee_per_day: doublePrecision("fee_per_day").notNull(),
    training_policy: jsonb("training_policy").$type<TrainingPolicy | null>(),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    index("stable_world_player_idx").on(t.world_id, t.is_player),
  ],
);
