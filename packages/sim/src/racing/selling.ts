import { emptyFlow, type MoneyFlow } from "../money/money";
import { createRng } from "../rng";
import type { IsoDate, Message, Stable, World } from "../schema";
import { withdrawEntry } from "./entries";
import { transfer } from "./market";
import { nextMessageId } from "./messages";

/**
 * Selling one of ours (DESIGN.md §12 "Selling one of ours"; 5 Dec 2026): a horse owned outright
 * listed with a reserve; each day the AI yards may come in, the chance steep in the reserve
 * against the horse's value, and the first bid at or above the reserve buys it. Pure.
 */
export const SELLING = {
  /** The chance of a buyer a day at a reserve of the horse's value; × (value / reserve) ^ steep. */
  dailyAtValue: 0.2,
  steep: 3,
  minDaily: 0.01,
  maxDaily: 0.6,
  /** A buyer's read of the horse: its value × (1 + this × a normal draw). */
  readSd: 0.15,
  /** A buyer wants this much money over the price. */
  buyerBalance: 1.2,
  /** The reserves the sheet offers, as shares of the horse's value. */
  reserves: [0.7, 0.85, 1, 1.15, 1.3] as const,
} as const;

/** The chance a day that a buyer comes in at this reserve. */
export function saleChance(value: number, reserve: number): number {
  if (reserve <= 0) return SELLING.maxDaily;
  const p = SELLING.dailyAtValue * (Math.max(1, value) / reserve) ** SELLING.steep;
  return Math.min(SELLING.maxDaily, Math.max(SELLING.minDaily, p));
}

/** "Likely within a day or two", for the sheet. */
export function saleWords(value: number, reserve: number): string {
  const days = 1 / saleChance(value, reserve);
  return days <= 2.5
    ? "Likely within a day or two"
    : days <= 7
      ? "Probably within a week"
      : days <= 21
        ? "Could take a few weeks"
        : "Unlikely at that price";
}

export type SellResult = { ok: true; world: World } | { ok: false; reason: string };

/** List one of ours for sale with a reserve: owned outright, its entries out, it cannot run. */
export function listForSale(
  world: World,
  horseId: string,
  reserve: number,
  date: IsoDate,
): SellResult {
  const playerId = world.player_stable_id;
  const stable = world.stables.find((s) => s.id === playerId);
  const horse = world.horses.find((h) => h.id === horseId);
  if (!stable || !horse || horse.stable_id !== playerId)
    return { ok: false, reason: "not one of ours" };
  if (horse.owner_id !== stable.trainer_person)
    return { ok: false, reason: "the owner's horse to sell, not ours" };
  if (horse.status === "retired") return { ok: false, reason: "retired" };
  if (reserve <= 0) return { ok: false, reason: "a reserve is needed" };
  let w = world;
  for (const e of w.entries) {
    if (e.horse_id !== horseId || e.withdrawn_reason !== null) continue;
    const race = w.races.find((r) => r.id === e.race_id);
    if (race?.status === "run") continue;
    const r = withdrawEntry(w, e.id);
    if (r.ok) w = r.world;
  }
  return {
    ok: true,
    world: {
      ...w,
      horses: w.horses.map((h) =>
        h.id === horseId
          ? {
              ...h,
              status: "for_sale" as const,
              state: { ...h.state, listed_at: date, reserve: Math.round(reserve / 100) * 100 },
            }
          : h,
      ),
    },
  };
}

/** Take one of ours off the market: back into training. */
export function withdrawListing(world: World, horseId: string): World {
  return {
    ...world,
    horses: world.horses.map((h) =>
      h.id === horseId && h.status === "for_sale" && h.stable_id === world.player_stable_id
        ? {
            ...h,
            status: "in_training" as const,
            state: { ...h.state, listed_at: undefined, reserve: undefined },
          }
        : h,
    ),
  };
}

/** The office's note on a sale, in one of many wordings. */
const SOLD = [
  "{name} has been sold to {yard} for {price}. The money's in the account.",
  "Done deal: {yard} have bought {name} for {price}.",
  "{yard} came in for {name} and met the reserve: {price}, paid today.",
  "We've sold {name}. {yard} paid {price}, and the box is free.",
  "Sale agreed: {name} to {yard}, {price}. Sorry to see {him} go.",
  "{name} is off to {yard}. {price}, and the cheque's cleared.",
  "{yard} wanted {name}, and {price} was enough. {He} leaves this afternoon.",
  "A buyer for {name}: {yard}, at {price}. The yard's a bit quieter tonight.",
  "{price} from {yard} for {name}. That'll help the bank manager.",
  "{name} has gone to {yard} for {price}. Good luck to {him}.",
] as const;

/**
 * Each day (DESIGN.md §12): for every one of ours listed, maybe a buyer, a yard with a box free and
 * the money, bidding the reserve plus half its own read of the horse above it.
 */
export function playerSales(world: World, date: IsoDate, flow: MoneyFlow = emptyFlow()): World {
  const playerId = world.player_stable_id;
  if (!playerId) return world;
  let w = world;
  const listed = world.horses.filter(
    (h) => h.stable_id === playerId && h.status === "for_sale" && h.state.reserve !== undefined,
  );
  for (const horse of listed) {
    const reserve = horse.state.reserve ?? horse.value;
    const rng = createRng(`${world.seed}/sell:${horse.id}:${date}`);
    if (rng.next() >= saleChance(horse.value, reserve)) continue;
    const boxes = new Map<string, number>();
    for (const h of w.horses)
      if (h.stable_id && h.status !== "retired")
        boxes.set(h.stable_id, (boxes.get(h.stable_id) ?? 0) + 1);
    const buyers = w.stables.filter(
      (s: Stable) =>
        s.id !== playerId &&
        (boxes.get(s.id) ?? 0) < s.box_count &&
        s.balance >= reserve * SELLING.buyerBalance,
    );
    const buyer = buyers[rng.fork("buyer").int(0, Math.max(0, buyers.length - 1))];
    if (!buyer) continue;
    const read = horse.value * (1 + SELLING.readSd * rng.fork("read").normal(0, 1));
    const price = Math.max(
      reserve,
      Math.round((reserve + Math.max(0, read - reserve) / 2) / 100) * 100,
    );
    w = transfer(w, horse, buyer, price, date, flow, `${horse.name}, sold privately`);
    w = {
      ...w,
      horses: w.horses.map((h) =>
        h.id === horse.id
          ? { ...h, state: { ...h.state, reserve: undefined, plan: undefined } }
          : h,
      ),
    };
    const she = horse.sex === "filly" || horse.sex === "mare";
    const line = (SOLD[rng.fork("words").int(0, SOLD.length - 1)] ?? SOLD[0])
      .replace(/\{name\}/g, horse.name)
      .replace(/\{yard\}/g, buyer.name)
      .replace(/\{price\}/g, `£${price.toLocaleString("en-GB")}`)
      .replace(/\{He\}/g, she ? "She" : "He")
      .replace(/\{him\}/g, she ? "her" : "him");
    const message: Message = {
      id: nextMessageId(w),
      stable_id: playerId,
      date,
      kind: "market",
      from_person: null,
      subject: `${horse.name} sold for £${price.toLocaleString("en-GB")}`,
      body: line,
      race_id: null,
      horse_id: horse.id,
      actions: [],
      read_at: null,
    };
    w = { ...w, messages: [...w.messages, message] };
  }
  return w;
}
