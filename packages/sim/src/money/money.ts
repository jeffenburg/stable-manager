import { createRng, type Rng } from "../rng";
import type {
  Entry,
  IsoDate,
  Owner,
  Race,
  RaceLog,
  Stable,
  Transaction,
  TransactionCategory,
  World,
} from "../schema";
import { distanceKm } from "../start/dayone";
import { addDays, daysBetween } from "../time/date";
import { feeBand, feeDrift } from "./fees";
import { goLate, maybeWithdrawHorse, OWNERS, paysLate } from "./owners";

/**
 * Money (DESIGN.md §10 "v1 money implementation"): the stable as a business.
 * Fees in on the first of the month, prize money on the day, costs as they
 * fall. Every change to a balance goes through `move`, which writes a ledger
 * row for the player and tallies the tick's flow for the conservation check.
 */

export const MONEY = {
  /** Yard rent per box per month. */
  rentPerBoxPerMonth: 90,
  /** Feed and bedding per horse per day. */
  feedPerHorsePerDay: 18,
  /** Routine vet and farrier per horse per month. */
  routinePerHorsePerMonth: 150,
  /** Horsebox: pounds per road mile, one box per stable per meeting. */
  horseboxPerMile: 2.2,
  /** Road miles over the straight-line distance. */
  roadFactor: 1.25,
  kmPerMile: 1.609,
  /** Jockey's riding fee per ride, on top of the prize percentage. */
  jockeyFee: 150,
  /** Withdrawing a declared runner. */
  lateWithdrawalPenalty: 150,
  /** The player's starting overdraft limit (DESIGN.md §10 "The bank"). */
  playerOverdraft: 10_000,
  /** Month-ends past the limit before the game ends. */
  monthsPastLimit: 3,
  /**
   * The AI yards price their fee from what the yard costs (4 Dec 2026, when almost every AI
   * yard ran into the red): each month-end the fee moves toward the month's costs per owner's
   * horse per day times this margin, by at most this many pounds, within these bounds.
   */
  aiFeeMargin: 1.1,
  aiFeeStep: 5,
  aiFeeMin: 30,
  aiFeeMax: 150,
} as const;

/** Money crossing the world's edge in one tick: in from owners and prize funds, out to people and suppliers. */
export interface MoneyFlow {
  in: number;
  out: number;
}

export function emptyFlow(): MoneyFlow {
  return { in: 0, out: 0 };
}

export interface MoneyMove {
  stable_id: string;
  date: IsoDate;
  category: TransactionCategory;
  amount: number;
  counterparty?: string | null;
  reference?: string | null;
  note: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function nextTransactionId(world: World): string {
  return `txn_${String(world.transactions.length + 1).padStart(6, "0")}`;
}

/**
 * Move money on one stable: the balance always, a ledger row for the player.
 * Money moving between two stables is two moves with no net flow; a move
 * against the outside world counts toward the tick's flow.
 */
export function move(world: World, m: MoneyMove, flow: MoneyFlow, external = true): World {
  const amount = round2(m.amount);
  if (amount === 0) return world;
  if (external) {
    if (amount > 0) flow.in += amount;
    else flow.out += -amount;
  }
  const isPlayer = m.stable_id === world.player_stable_id;
  const row: Transaction | null = isPlayer
    ? {
        id: nextTransactionId(world),
        stable_id: m.stable_id,
        date: m.date,
        category: m.category,
        amount,
        counterparty: m.counterparty ?? null,
        reference: m.reference ?? null,
        note: m.note,
      }
    : null;
  return {
    ...world,
    stables: world.stables.map((s) =>
      s.id === m.stable_id ? { ...s, balance: round2(s.balance + amount) } : s,
    ),
    transactions: row ? [...world.transactions, row] : world.transactions,
  };
}

/** The sum of every stable's balance. */
export function totalBalances(world: World): number {
  return round2(world.stables.reduce((n, s) => n + s.balance, 0));
}

/**
 * Conservation (DESIGN.md §17): over a tick, the change in balances equals
 * the money that came in from outside less the money that went out.
 * Returns the discrepancy in pounds, 0 when the books balance.
 */
export function conservationGap(before: World, after: World, flow: MoneyFlow): number {
  return round2(totalBalances(after) - totalBalances(before) - (flow.in - flow.out));
}

/** The first of the month that `date` is in. */
export function monthStart(date: IsoDate): IsoDate {
  return `${date.slice(0, 7)}-01`;
}

export function isFirstOfMonth(date: IsoDate): boolean {
  return date.endsWith("-01");
}

/** The season's first day, as the earliest anyone can be billed from. */
function careerStart(world: World): IsoDate {
  return world.fixtures[0]?.date ?? world.current_date;
}

/** Road miles from a stable's yard to a track. */
export function roadMiles(
  stable: Stable,
  track: { location: { lat: number; lng: number } },
): number {
  return (distanceKm(stable.yard.location, track.location) * MONEY.roadFactor) / MONEY.kmPerMile;
}

export function transportCost(
  stable: Stable,
  track: { location: { lat: number; lng: number } },
): number {
  return Math.round(roadMiles(stable, track) * MONEY.horseboxPerMile);
}

/** The overdraft a stable of this reputation is allowed. The player starts at the §10 figure. */
export function overdraftFor(reputation: number): number {
  return Math.round((10000 + reputation * 600) / 500) * 500;
}

export interface MonthEndLines {
  fees_in: number;
  recharges_in: number;
  /** Owners who did not pay this month, by name. */
  late_owners: string[];
  rent: number;
  wages: number;
  feed: number;
  routine: number;
}

export type MoneyEvent = {
  type: "money";
  date: IsoDate;
  /** The player's month-end lines, or null when nothing fell due today. */
  month_end: MonthEndLines | null;
  /** Prize money the player's stable took today. */
  prize_in: number;
  /** Costs the player's stable paid today outside the month-end. */
  race_costs: number;
  /** Late payments that landed today. */
  late_in: number;
  /** The player's balance after the day. */
  balance: number;
};

/**
 * The first of the month: owners pay for the previous month (fees per horse
 * per day plus the entry, transport and jockey fees recharged), then the yard
 * pays rent, wages, feed and bedding, and the routine vet and farrier.
 */
export function monthEnd(
  world: World,
  date: IsoDate,
  flow: MoneyFlow,
  rng: Rng = createRng("owners"),
): { world: World; lines: MonthEndLines | null } {
  const from = maxDate(addDays(monthStart(addDays(date, -1)), 0), careerStart(world));
  const days = Math.max(0, daysBetween(from, date));
  let w = world;
  let lines: MonthEndLines | null = null;
  const owners = new Map(
    w.people.filter((p): p is Owner => p.role === "owner").map((o) => [o.id, o]),
  );
  for (const stable of world.stables) {
    const horses = w.horses.filter((h) => h.stable_id === stable.id);
    const isPlayer = stable.id === w.player_stable_id;
    // The fee against the going rate wears or earns owners' goodwill a little each month.
    if (isPlayer) {
      const drift = feeDrift(stable.fee_per_day, feeBand(stable.reputation).typical);
      if (drift !== 0) {
        const ownerIds = new Set(horses.map((h) => h.owner_id));
        w = {
          ...w,
          people: w.people.map((p) =>
            p.role === "owner" && ownerIds.has(p.id)
              ? {
                  ...p,
                  relationship_to_player: Math.max(
                    -100,
                    Math.min(100, p.relationship_to_player + drift),
                  ),
                }
              : p,
          ),
        };
      }
    }
    const current: MonthEndLines = {
      fees_in: 0,
      recharges_in: 0,
      late_owners: [],
      rent: 0,
      wages: 0,
      feed: 0,
      routine: 0,
    };

    // Owners' invoices: fee days, plus what the yard laid out for their horses last month.
    const byOwner = new Map<string, number>();
    for (const h of horses) {
      if (h.owner_id === stable.trainer_person) continue;
      byOwner.set(h.owner_id, (byOwner.get(h.owner_id) ?? 0) + 1);
    }
    for (const [ownerId, count] of byOwner) {
      const owner = owners.get(ownerId);
      const fee = Math.round(count * days * stable.fee_per_day);
      // What the yard laid out for this owner's horses last month, recharged as every yard does
      // (the AI yards' from the month's runs and entries, having no ledger; 4 Dec 2026).
      const recharge = isPlayer
        ? recharges(w, stable.id, ownerId, from, date)
        : aiRecharges(w, stable, ownerId, from, date);
      // The player's owners can pay late: the invoice goes into arrears instead of the account.
      if (isPlayer && owner && fee + recharge > 0 && paysLate(owner, rng.fork(`late:${ownerId}`))) {
        current.late_owners.push(`${owner.first_name} ${owner.last_name}`);
        w = goLate(w, owner, fee + recharge, date, addDays(date, OWNERS.graceDays));
        const after = w.people.find((p): p is Owner => p.id === ownerId && p.role === "owner");
        if (after) w = maybeWithdrawHorse(w, after, date, rng.fork(`withdraw:${ownerId}`));
        continue;
      }
      if (isPlayer && owner && owner.late_months > 0) {
        w = {
          ...w,
          people: w.people.map((p) =>
            p.id === ownerId && p.role === "owner" ? { ...p, late_months: 0 } : p,
          ),
        };
      }
      if (fee > 0) {
        current.fees_in += fee;
        w = move(
          w,
          {
            stable_id: stable.id,
            date,
            category: "training_fee",
            amount: fee,
            counterparty: ownerId,
            note: `${owner ? `${owner.first_name} ${owner.last_name}` : "Owner"}: ${count} ${count === 1 ? "horse" : "horses"} × ${days} days at £${stable.fee_per_day}`,
          },
          flow,
        );
      }
      if (recharge > 0) {
        current.recharges_in += recharge;
        w = move(
          w,
          {
            stable_id: stable.id,
            date,
            category: "recharge",
            amount: recharge,
            counterparty: ownerId,
            note: "Entries, transport and riding fees recharged",
          },
          flow,
        );
      }
    }

    // The yard's bills.
    const rent = stable.box_count * MONEY.rentPerBoxPerMonth;
    const wages = w.people
      .filter((p) => p.role === "staff" && p.stable_id === stable.id)
      .reduce((n, p) => n + (p.contract?.wage_per_month ?? 0), 0);
    const feed = Math.round(horses.length * days * MONEY.feedPerHorsePerDay);
    const routine = horses.length * MONEY.routinePerHorsePerMonth;
    current.rent = rent;
    current.wages = wages;
    current.feed = feed;
    current.routine = routine;
    const bills: Array<[TransactionCategory, number, string]> = [
      ["rent", rent, `Rent: ${stable.box_count} boxes`],
      ["wages", wages, "Staff wages"],
      ["feed", feed, `Feed and bedding: ${horses.length} horses × ${days} days`],
      ["vet_farrier", routine, "Routine vet and farrier"],
    ];
    for (const [category, amount, note] of bills) {
      if (amount > 0)
        w = move(w, { stable_id: stable.id, date, category, amount: -amount, note }, flow);
    }
    // An AI yard moves its fee toward what the yard costs per owner's horse, plus a margin.
    if (!isPlayer && days > 0) {
      const ownerHorses = horses.filter((h) => h.owner_id !== stable.trainer_person).length;
      if (ownerHorses > 0) {
        const costPerDay = (rent + wages + feed + routine) / (ownerHorses * days);
        const target = costPerDay * MONEY.aiFeeMargin;
        const step = Math.max(
          -MONEY.aiFeeStep,
          Math.min(MONEY.aiFeeStep, Math.round(target - stable.fee_per_day)),
        );
        if (step !== 0) {
          const fee = Math.max(MONEY.aiFeeMin, Math.min(MONEY.aiFeeMax, stable.fee_per_day + step));
          w = {
            ...w,
            stables: w.stables.map((s) => (s.id === stable.id ? { ...s, fee_per_day: fee } : s)),
          };
        }
      }
    }
    if (isPlayer) lines = current;
  }
  return { world: w, lines };
}

function maxDate(a: IsoDate, b: IsoDate): IsoDate {
  return a > b ? a : b;
}

/**
 * What an AI yard laid out for one owner's horses between two dates, recomputed from the
 * record as the yard has no ledger: the entry fees on entries made in the window (less those
 * refunded when balloted out or abandoned), and for each run a riding fee and its share of the
 * horsebox to the meeting.
 */
function aiRecharges(
  world: World,
  stable: Stable,
  ownerId: string,
  from: IsoDate,
  to: IsoDate,
): number {
  const ownerHorses = new Set(
    world.horses
      .filter((h) => h.owner_id === ownerId && h.stable_id === stable.id)
      .map((h) => h.id),
  );
  if (ownerHorses.size === 0) return 0;
  let total = 0;
  for (const e of world.entries) {
    if (e.stable_id !== stable.id || !ownerHorses.has(e.horse_id)) continue;
    if (e.entered_at < from || e.entered_at >= to) continue;
    if (e.withdrawn_reason === "balloted out" || e.withdrawn_reason === "abandoned") continue;
    total += e.fee;
  }
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const runs = world.runs.filter((r) => r.stable_id === stable.id && r.date >= from && r.date < to);
  const perFixture = new Map<string, number>();
  for (const r of runs) {
    const fixture = races.get(r.race_id)?.fixture_id ?? "";
    perFixture.set(fixture, (perFixture.get(fixture) ?? 0) + 1);
  }
  for (const r of runs) {
    if (!ownerHorses.has(r.horse_id)) continue;
    total += MONEY.jockeyFee;
    const track = tracks.get(r.track_id);
    const shared = Math.max(1, perFixture.get(races.get(r.race_id)?.fixture_id ?? "") ?? 1);
    if (track) total += Math.round(transportCost(stable, track) / shared);
  }
  return Math.round(total);
}

/** What the player's yard laid out for one owner's horses between two dates: entries, transport, riding fees. */
function recharges(
  world: World,
  stableId: string,
  ownerId: string,
  from: IsoDate,
  to: IsoDate,
): number {
  const ownerHorses = new Set(world.horses.filter((h) => h.owner_id === ownerId).map((h) => h.id));
  let total = 0;
  for (const t of world.transactions) {
    if (t.stable_id !== stableId || t.date < from || t.date >= to) continue;
    if (t.category !== "entry_fee" && t.category !== "transport" && t.category !== "jockey_fee")
      continue;
    if (t.counterparty !== ownerId && !(t.reference && ownerHorses.has(t.reference))) continue;
    total += -t.amount;
  }
  return Math.round(total);
}

/**
 * Race day money for one race, after the result: prize money per the
 * jurisdiction's table with the jockey's and trainer's cuts at source, the
 * riding fee per ride, and the horsebox to the track shared across the
 * stable's runners at the meeting.
 */
export function raceMoney(
  world: World,
  race: Race,
  log: RaceLog,
  entries: readonly Entry[],
  date: IsoDate,
  flow: MoneyFlow,
): World {
  const rules = world.jurisdictions[0]?.rules;
  if (!rules) return world;
  const track = world.tracks.find((t) => t.id === race.track_id);
  const fixtureRunners = new Map<string, number>();
  const fixtureRaces = new Set<string>();
  for (const r of world.races) if (r.fixture_id === race.fixture_id) fixtureRaces.add(r.id);
  for (const e of world.entries) {
    if (!e.declared || e.withdrawn_reason !== null) continue;
    if (!fixtureRaces.has(e.race_id)) continue;
    fixtureRunners.set(e.stable_id, (fixtureRunners.get(e.stable_id) ?? 0) + 1);
  }
  let w = world;
  for (let place = 0; place < log.result.order.length; place++) {
    const runnerIndex = log.result.order[place] ?? 0;
    const horseId = log.runners[runnerIndex];
    const entry = entries.find((e) => e.horse_id === horseId);
    const horse = w.horses.find((h) => h.id === horseId);
    const stable = w.stables.find((s) => s.id === entry?.stable_id);
    if (!entry || !horse || !stable) continue;
    const own = horse.owner_id === stable.trainer_person;
    const share = rules.prize_distribution[place] ?? 0;
    const gross = Math.round(race.prize_fund * share);
    if (gross > 0) {
      const jockeyPct = place === 0 ? rules.jockey_win_pct : rules.jockey_place_pct;
      const toStable = own
        ? Math.round(gross * (1 - jockeyPct))
        : Math.round(gross * rules.trainer_pct);
      w = move(
        w,
        {
          stable_id: stable.id,
          date,
          category: "prize_money",
          amount: toStable,
          counterparty: own ? null : horse.owner_id,
          reference: race.id,
          note: own
            ? `${horse.name} ${placeWord(place)} of ${log.runners.length}: £${gross.toLocaleString("en-GB")} less the jockey's ${Math.round(jockeyPct * 100)}%`
            : `${horse.name} ${placeWord(place)} of ${log.runners.length}: our ${Math.round(rules.trainer_pct * 100)}% of £${gross.toLocaleString("en-GB")}`,
        },
        flow,
      );
    }
    w = move(
      w,
      {
        stable_id: stable.id,
        date,
        category: "jockey_fee",
        amount: -MONEY.jockeyFee,
        counterparty: own ? null : horse.owner_id,
        reference: horse.id,
        note: `Riding fee, ${horse.name}`,
      },
      flow,
    );
    if (track) {
      const runnersHere = Math.max(1, fixtureRunners.get(stable.id) ?? 1);
      const cost = Math.round(transportCost(stable, track) / runnersHere);
      if (cost > 0) {
        w = move(
          w,
          {
            stable_id: stable.id,
            date,
            category: "transport",
            amount: -cost,
            counterparty: own ? null : horse.owner_id,
            reference: horse.id,
            note: `Horsebox to ${track.name.replace(/\s*\(.*\)$/, "")}${runnersHere > 1 ? `, shared by ${runnersHere}` : ""}`,
          },
          flow,
        );
      }
    }
  }
  return w;
}

function placeWord(place: number): string {
  const n = place + 1;
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  const last = n % 10;
  return `${n}${last === 1 ? "st" : last === 2 ? "nd" : last === 3 ? "rd" : "th"}`;
}

/** The player's prize money and race-day costs on `date`, for the day's log line. */
export function playerDayMoney(
  world: World,
  date: IsoDate,
): { prize_in: number; race_costs: number; late_in: number } {
  let prize_in = 0;
  let race_costs = 0;
  let late_in = 0;
  for (const t of world.transactions) {
    if (t.date !== date || t.stable_id !== world.player_stable_id) continue;
    if (t.category === "training_fee" && t.note.endsWith("late payment received"))
      late_in += t.amount;
    else if (t.category === "prize_money") prize_in += t.amount;
    else if (t.category === "jockey_fee" || t.category === "transport" || t.category === "penalty")
      race_costs += -t.amount;
  }
  return {
    prize_in: Math.round(prize_in),
    race_costs: Math.round(race_costs),
    late_in: Math.round(late_in),
  };
}

/** The player's balance, or 0 with no player. */
export function playerBalance(world: World): number {
  return world.stables.find((s) => s.id === world.player_stable_id)?.balance ?? 0;
}
