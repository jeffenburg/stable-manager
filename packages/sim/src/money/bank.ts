import type { IsoDate, Message, Staff, World } from "../schema";
import { daysBetween } from "../time/date";
import { MONEY, type MonthEndLines } from "./money";

/**
 * The bank (DESIGN.md §10 "The bank"): the monthly statement from the
 * secretary, the count of month-ends past the overdraft limit, and the end
 * of the game when it reaches three. Pure; the tick calls it after month-end.
 */

function pounds(n: number): string {
  const sign = n < 0 ? "−" : "";
  return `${sign}£${Math.abs(Math.round(n)).toLocaleString("en-GB")}`;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** The month the statement covers: the one before `date` (which is the first). */
export function statementMonth(date: IsoDate): string {
  const m = Number(date.slice(5, 7));
  const prev = m === 1 ? 12 : m - 1;
  const year = m === 1 ? Number(date.slice(0, 4)) - 1 : Number(date.slice(0, 4));
  return `${MONTHS[prev - 1]} ${year}`;
}

/** The yard's secretary, if it has one; the statement is from the bank otherwise. */
export function secretaryOf(world: World): Staff | null {
  return (
    world.people.find(
      (p): p is Staff =>
        p.role === "staff" &&
        p.stable_id === world.player_stable_id &&
        p.attributes.staff_role === "secretary",
    ) ?? null
  );
}

/** One line on where the month leaves the yard. */
export function verdict(net: number, balance: number, limit: number, monthsPast: number): string {
  if (balance < -limit) {
    const left = MONEY.monthsPastLimit - monthsPast;
    return left <= 0
      ? "Past the limit for the third month. The bank has called it."
      : `Past the overdraft limit: month ${monthsPast} of ${MONEY.monthsPastLimit}. ${left === 1 ? "One more" : `${left} more`} and the bank calls it.`;
  }
  if (balance < 0) {
    return net >= 0
      ? "In the overdraft but climbing out of it."
      : `In the overdraft and ${pounds(-net)} deeper than last month.`;
  }
  if (net < 0) {
    const monthsLeft = -net > 0 ? Math.floor((balance + limit) / -net) : 99;
    return monthsLeft <= 2
      ? `Losing ${pounds(-net)} a month: the overdraft is about ${monthsLeft} ${monthsLeft === 1 ? "month" : "months"} away.`
      : `Losing ${pounds(-net)} a month; the bank will not mind for ${monthsLeft} months yet.`;
  }
  return net > 2000
    ? "A good month. The yard made money."
    : "Broke even. Nothing to worry the bank.";
}

export interface StatementTotals {
  income: number;
  costs: number;
  net: number;
  /** Prize money and race-day costs of the month, from the ledger. */
  prize: number;
  race_costs: number;
  entries: number;
}

/** The month's figures from the ledger: month-end lines plus what the days brought. */
export function statementTotals(
  world: World,
  date: IsoDate,
  lines: MonthEndLines,
): StatementTotals {
  const from = `${statementMonthIso(date)}-01`;
  let prize = 0;
  let race_costs = 0;
  let entries = 0;
  for (const t of world.transactions) {
    if (t.stable_id !== world.player_stable_id || t.date < from || t.date >= date) continue;
    if (t.category === "prize_money") prize += t.amount;
    else if (
      t.category === "jockey_fee" ||
      t.category === "retainer" ||
      t.category === "transport" ||
      t.category === "penalty"
    )
      race_costs += -t.amount;
    else if (t.category === "entry_fee") entries += -t.amount;
  }
  const income = lines.fees_in + lines.recharges_in + prize;
  const costs = lines.rent + lines.wages + lines.feed + lines.routine + race_costs + entries;
  return { income, costs, net: income - costs, prize, race_costs, entries };
}

function statementMonthIso(date: IsoDate): string {
  const m = Number(date.slice(5, 7));
  const prev = m === 1 ? 12 : m - 1;
  const year = m === 1 ? Number(date.slice(0, 4)) - 1 : Number(date.slice(0, 4));
  return `${year}-${String(prev).padStart(2, "0")}`;
}

export interface BankOutcome {
  world: World;
  statement: Message;
  gameOver: Message | null;
}

/**
 * After month-end: the statement, the count of month-ends past the limit,
 * and the end of the game at the third. `lines` are the player's month-end
 * lines from `monthEnd`.
 */
export function bankMonth(world: World, date: IsoDate, lines: MonthEndLines): BankOutcome | null {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const player = world.player;
  if (!stable || !player) return null;
  const totals = statementTotals(world, date, lines);
  const past = stable.balance < -stable.overdraft_limit;
  const monthsPast = past ? player.months_past_limit + 1 : 0;
  const over = past && monthsPast >= MONEY.monthsPastLimit && player.game_over_on === null;
  const secretary = secretaryOf(world);
  const words = verdict(totals.net, stable.balance, stable.overdraft_limit, monthsPast);
  const n = world.messages.length;
  const statement: Message = {
    id: `msg_${String(n + 1).padStart(6, "0")}`,
    stable_id: stable.id,
    date,
    kind: "statement",
    from_person: secretary?.id ?? null,
    subject: `Statement: ${statementMonth(date)}`,
    body: [
      `Income ${pounds(totals.income)} (fees ${pounds(lines.fees_in)}, recharges ${pounds(lines.recharges_in)}, prize money ${pounds(totals.prize)}).`,
      `Costs ${pounds(totals.costs)} (wages ${pounds(lines.wages)}, rent ${pounds(lines.rent)}, feed ${pounds(lines.feed)}, vet and farrier ${pounds(lines.routine)}, entries ${pounds(totals.entries)}, race days ${pounds(totals.race_costs)}).`,
      `Net ${pounds(totals.net)}. Balance ${pounds(stable.balance)} against an overdraft limit of ${pounds(stable.overdraft_limit)}.`,
      words,
      secretary ? `— ${secretary.first_name}` : "— The bank",
    ].join("\n\n"),
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
  const gameOver: Message | null = over
    ? {
        id: `msg_${String(n + 2).padStart(6, "0")}`,
        stable_id: stable.id,
        date,
        kind: "game_over",
        from_person: null,
        subject: "The bank has called in the overdraft",
        body: `Three month-ends past the limit of ${pounds(stable.overdraft_limit)}: the account is closed and the licence lapses. ${careerSummaryWords(world, date)}`,
        race_id: null,
        horse_id: null,
        actions: [],
        read_at: null,
      }
    : null;
  return {
    world: {
      ...world,
      player: {
        ...player,
        months_past_limit: monthsPast,
        game_over_on: over ? date : player.game_over_on,
      },
      messages: [...world.messages, statement, ...(gameOver ? [gameOver] : [])],
    },
    statement,
    gameOver,
  };
}

export function isGameOver(world: World): boolean {
  return world.player?.game_over_on !== null && world.player?.game_over_on !== undefined;
}

export interface CareerSummary {
  weeks: number;
  runs: number;
  wins: number;
  places: number;
  prize_money: number;
  fees_in: number;
  final_balance: number;
  horses: number;
}

/** The numbers a career ends on, from the ledger and the form book. */
export function careerSummary(world: World, date: IsoDate = world.current_date): CareerSummary {
  const start = world.fixtures[0]?.date ?? date;
  const mine = world.runs.filter((r) => r.stable_id === world.player_stable_id);
  let prize_money = 0;
  let fees_in = 0;
  for (const t of world.transactions) {
    if (t.stable_id !== world.player_stable_id) continue;
    if (t.category === "prize_money") prize_money += t.amount;
    if (t.category === "training_fee") fees_in += t.amount;
  }
  return {
    weeks: Math.max(1, Math.round(daysBetween(start, date) / 7)),
    runs: mine.length,
    wins: mine.filter((r) => r.position === 1).length,
    places: mine.filter((r) => r.position > 1 && r.position <= 3).length,
    prize_money: Math.round(prize_money),
    fees_in: Math.round(fees_in),
    final_balance: world.stables.find((s) => s.id === world.player_stable_id)?.balance ?? 0,
    horses: world.horses.filter((h) => h.stable_id === world.player_stable_id).length,
  };
}

export function careerSummaryWords(world: World, date: IsoDate = world.current_date): string {
  const s = careerSummary(world, date);
  return `${s.weeks} ${s.weeks === 1 ? "week" : "weeks"}, ${s.runs} ${s.runs === 1 ? "run" : "runs"}, ${s.wins} ${s.wins === 1 ? "win" : "wins"} and ${s.places} ${s.places === 1 ? "place" : "places"}; ${pounds(s.prize_money)} in prize money, ${pounds(s.fees_in)} in fees; the account closes at ${pounds(s.final_balance)}.`;
}
