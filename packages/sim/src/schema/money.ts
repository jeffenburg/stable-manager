import { z } from "zod";
import { IdSchema, IsoDateSchema, MoneySchema } from "./common";

/**
 * The ledger (DESIGN.md §10 "v1 money", §16 `transaction`): every pound that
 * moves on the player's account is a row. Positive is money in. AI stables'
 * balances move by the same rules without rows, so the world stays small;
 * conservation is asserted on balances plus the tick's flow, not on rows.
 */

export const TransactionCategorySchema = z.enum([
  /** Owners' training fees, on the first of the month. */
  "training_fee",
  /** Entry, transport and jockey fees recharged to owners with the fees. */
  "recharge",
  /** The stable's share of prize money (10% of an owner's, all of its own). */
  "prize_money",
  "entry_fee",
  "transport",
  "jockey_fee",
  "rent",
  "wages",
  "feed",
  "vet_farrier",
  /** The late-withdrawal penalty. */
  "penalty",
  /** Bloodstock: a horse bought or sold. */
  "bloodstock",
  /** A stewards' fine. */
  "fine",
  /** A jockey's retainer, a twelfth of the season's fee a month (brief 6.8, 5 Dec 2026). */
  "retainer",
]);
export type TransactionCategory = z.infer<typeof TransactionCategorySchema>;

export const TransactionSchema = z.strictObject({
  id: IdSchema,
  stable_id: IdSchema,
  date: IsoDateSchema,
  category: TransactionCategorySchema,
  /** Positive in, negative out. */
  amount: MoneySchema,
  /** The owner, jockey or person on the other side, when there is one. */
  counterparty: IdSchema.nullable(),
  /** The race, horse or fixture the row is about, when there is one. */
  reference: IdSchema.nullable(),
  note: z.string(),
});
export type Transaction = z.infer<typeof TransactionSchema>;
