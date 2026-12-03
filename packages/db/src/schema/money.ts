import type { TransactionCategory } from "@stable/sim";
import {
  date,
  doublePrecision,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { worldId } from "./common";
import { stable } from "./stable";

/** DESIGN.md §16 `transaction`: the player's ledger, one row per movement on the account. */
export const transaction = pgTable(
  "transaction",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    stable_id: text("stable_id").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    category: text("category").$type<TransactionCategory>().notNull(),
    amount: doublePrecision("amount").notNull(),
    counterparty: text("counterparty"),
    reference: text("reference"),
    note: text("note").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.stable_id],
      foreignColumns: [stable.world_id, stable.id],
      name: "transaction_stable_fk",
    }).onDelete("cascade"),
    index("transaction_world_stable_idx").on(t.world_id, t.stable_id, t.date),
  ],
);
