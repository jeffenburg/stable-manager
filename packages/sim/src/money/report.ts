import type { IsoDate, Message, Transaction, TransactionCategory, World } from "../schema";
import { monthStart } from "./money";

/**
 * The Office's numbers (DESIGN.md §10 "The Office tab"): this month's profit
 * and loss from the ledger, grouped the way the statement groups it, and the
 * statement history. Pure.
 */

export interface PnlLine {
  label: string;
  amount: number;
}

export interface Pnl {
  /** The month the lines cover, "YYYY-MM". */
  month: string;
  income: PnlLine[];
  costs: PnlLine[];
  income_total: number;
  costs_total: number;
  net: number;
}

const INCOME: ReadonlyArray<[TransactionCategory, string]> = [
  ["training_fee", "Training fees"],
  ["recharge", "Recharges"],
  ["prize_money", "Prize money"],
  ["bloodstock", "Horses sold"],
];
const COSTS: ReadonlyArray<[TransactionCategory, string]> = [
  ["wages", "Wages"],
  ["rent", "Rent"],
  ["feed", "Feed and bedding"],
  ["vet_farrier", "Vet and farrier"],
  ["entry_fee", "Entries"],
  ["transport", "Transport"],
  ["jockey_fee", "Riding fees"],
  ["penalty", "Penalties"],
];

function sumBy(rows: readonly Transaction[], category: TransactionCategory): number {
  return Math.round(rows.filter((t) => t.category === category).reduce((n, t) => n + t.amount, 0));
}

/**
 * The player's month to date from the ledger. Refunded entry fees net off
 * against entries; a horse bought shows under costs as a negative sale.
 */
export function monthToDate(world: World, date: IsoDate = world.current_date): Pnl {
  return pnlBetween(world, monthStart(date), date);
}

/** The player's season to date: the calendar year's ledger, since a season is one year (3 Dec 2026). */
export function seasonToDate(world: World, date: IsoDate = world.current_date): Pnl {
  return pnlBetween(world, `${date.slice(0, 4)}-01-01`, date);
}

export function pnlBetween(world: World, from: IsoDate, date: IsoDate): Pnl {
  const rows = world.transactions.filter(
    (t) => t.stable_id === world.player_stable_id && t.date >= from && t.date <= date,
  );
  const income = INCOME.map(([c, label]) => ({ label, amount: sumBy(rows, c) })).filter(
    (l) => l.amount !== 0,
  );
  const costs = COSTS.map(([c, label]) => ({ label, amount: -sumBy(rows, c) })).filter(
    (l) => l.amount !== 0,
  );
  const bought = -sumBy(rows, "bloodstock");
  if (bought > 0) {
    costs.push({ label: "Horses bought", amount: bought });
    const sold = income.find((l) => l.label === "Horses sold");
    if (sold) sold.amount += bought;
  }
  const income_total = income.reduce((n, l) => n + l.amount, 0);
  const costs_total = costs.reduce((n, l) => n + l.amount, 0);
  return {
    month: date.slice(0, 7),
    income,
    costs,
    income_total,
    costs_total,
    net: income_total - costs_total,
  };
}

/** The statements, newest first. */
export function statementsOf(world: World): Message[] {
  return world.messages
    .filter((m) => m.kind === "statement")
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export interface OverdraftLine {
  balance: number;
  limit: number;
  /** Room left before the limit; negative when past it. */
  headroom: number;
  months_past_limit: number;
}

export function overdraftLine(world: World): OverdraftLine | null {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  if (!stable) return null;
  return {
    balance: stable.balance,
    limit: stable.overdraft_limit,
    headroom: Math.round(stable.balance + stable.overdraft_limit),
    months_past_limit: world.player?.months_past_limit ?? 0,
  };
}
