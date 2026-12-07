import { emptyFlow, type MoneyFlow } from "../money/money";
import type { Rng } from "../rng";
import type { Horse, IsoDate, Message, Race, RaceLog, RaceOrder, Stable, World } from "../schema";
import { buyForPlayer, clearEntries, MARKET, personalities, transfer } from "./market";

/**
 * Claimers and sellers (DESIGN.md §12 "Claimers and sellers"; built 6 Dec 2026).
 *
 * A **claiming race** has a fixed price: any runner can be claimed at it once the race is run.
 * The player lodges a claim before the off; the AI yards decide afterwards, as before. Two
 * claims for one horse go to a draw. A **selling race** sells its winner at auction straight
 * after: the AI yards bid what they think it is worth, the player bids up to the limit they
 * lodged, and the winner's yard buys it back when the bidding stays under its own figure. The
 * player's own winner is bought back up to its market value unless they lodged "let go".
 * Everything is settled inside the race's result, deterministically from its seed.
 */
export const SELLER = {
  /** The auction opens here; below it the winner is retained with no bid. */
  openingBid: 3_000,
  /** Bids go up in this step; the buyer pays one step over the second-best figure. */
  step: 500,
  /** How far an AI yard's figure strays from the horse's worth. */
  valuationSd: 0.15,
  /** A seller's winner draws more interest than a claimer's runner: twice the claim chance. */
  interestFactor: 2,
} as const;

export type OrderResult = { ok: true; world: World } | { ok: false; reason: string };

/** The orders lodged for one race. */
export function ordersFor(world: World, raceId: string): RaceOrder[] {
  return (world.player?.race_orders ?? []).filter((o) => o.race_id === raceId);
}

/** The order on one runner, if any. */
export function orderOn(world: World, raceId: string, horseId: string): RaceOrder | null {
  return ordersFor(world, raceId).find((o) => o.horse_id === horseId) ?? null;
}

/** Whether the race still takes an order: a claimer or seller that has not been run. */
function openForOrders(race: Race): boolean {
  return (
    (race.race_type === "claimer" || race.race_type === "seller") &&
    race.status !== "run" &&
    race.status !== "abandoned"
  );
}

/**
 * Why the player cannot lodge this order now, or null when they can. A claim needs a box and
 * the price within the overdraft; a bid the same at its limit. Checked again on the day.
 */
export function orderBlocked(
  world: World,
  raceId: string,
  horseId: string,
  kind: RaceOrder["kind"],
  limit: number | null = null,
): string | null {
  const race = world.races.find((r) => r.id === raceId);
  const playerId = world.player_stable_id;
  const stable = world.stables.find((s) => s.id === playerId);
  const horse = world.horses.find((h) => h.id === horseId);
  if (!race || !stable || !world.player) return "no race";
  if (!horse) return "no such horse";
  if (!openForOrders(race)) return "the race has been run";
  const inRace = world.entries.some(
    (e) => e.race_id === raceId && e.horse_id === horseId && e.withdrawn_reason === null,
  );
  if (!inRace) return "not in the race";
  const ours = horse.stable_id === playerId;
  if (kind === "let_go") {
    if (race.race_type !== "seller") return "only a seller's winner goes to auction";
    if (!ours || horse.owner_id !== stable.trainer_person) return "only a horse you own outright";
    return null;
  }
  if (ours) return "one of ours";
  const price =
    kind === "claim"
      ? race.race_type === "claimer"
        ? race.conditions.claiming_price
        : null
      : race.race_type === "seller"
        ? limit
        : null;
  if (price === null || !(price > 0)) {
    return kind === "claim" ? "only a claiming race takes claims" : "a bid needs a limit";
  }
  if (kind === "bid" && price < SELLER.openingBid) {
    return `the auction opens at £${SELLER.openingBid.toLocaleString("en-GB")}`;
  }
  const inYard = world.horses.filter(
    (h) => h.stable_id === playerId && h.status !== "retired",
  ).length;
  if (inYard >= stable.box_count) return `no box free (${inYard} of ${stable.box_count})`;
  if (stable.balance - price < -stable.overdraft_limit) return "the bank won't stand it";
  return null;
}

/** Lodge an order, replacing any on the same runner. */
export function lodgeOrder(
  world: World,
  raceId: string,
  horseId: string,
  kind: RaceOrder["kind"],
  limit: number | null = null,
): OrderResult {
  const blocked = orderBlocked(world, raceId, horseId, kind, limit);
  if (blocked || !world.player) return { ok: false, reason: blocked ?? "no player" };
  const order: RaceOrder = {
    race_id: raceId,
    horse_id: horseId,
    kind,
    limit: kind === "bid" ? limit : null,
    lodged: world.current_date,
  };
  const others = world.player.race_orders.filter(
    (o) => !(o.race_id === raceId && o.horse_id === horseId),
  );
  return {
    ok: true,
    world: { ...world, player: { ...world.player, race_orders: [...others, order] } },
  };
}

/** Take an order back. */
export function withdrawOrder(world: World, raceId: string, horseId: string): World {
  if (!world.player) return world;
  return {
    ...world,
    player: {
      ...world.player,
      race_orders: world.player.race_orders.filter(
        (o) => !(o.race_id === raceId && o.horse_id === horseId),
      ),
    },
  };
}

/** A race is run: its orders are settled and go, and so do any left on races already over. */
export function clearOrders(world: World, raceId: string): World {
  if (!world.player || world.player.race_orders.length === 0) return world;
  const over = new Set(
    world.races.filter((r) => r.status === "run" || r.status === "abandoned").map((r) => r.id),
  );
  const kept = world.player.race_orders.filter((o) => o.race_id !== raceId && !over.has(o.race_id));
  if (kept.length === world.player.race_orders.length) return world;
  return { ...world, player: { ...world.player, race_orders: kept } };
}

export interface AuctionResult {
  world: World;
  /** "sold", "bought_in", "no_bid", or null when the race was not a seller. */
  outcome: "sold" | "bought_in" | "no_bid" | null;
  price: number;
  messages: Message[];
}

interface Bidder {
  /** A stable id, or "player". */
  who: string;
  max: number;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/**
 * After a selling race: the winner goes under the hammer. Each AI yard with a box and the money
 * may want it (by its trainer's appetite) and bids to its own figure; the player bids to their
 * limit; the winner's yard buys it back when its figure beats the best bid. The buyer pays one
 * step over the second-best figure, never under the opening bid nor over their own.
 */
export function sellerAuction(
  world: World,
  race: Race,
  log: RaceLog,
  date: IsoDate,
  rng: Rng,
  flow: MoneyFlow = emptyFlow(),
): AuctionResult {
  const none: AuctionResult = { world, outcome: null, price: 0, messages: [] };
  if (race.race_type !== "seller") return none;
  const winnerId = log.runners[log.result.order[0] ?? 0];
  const horse = world.horses.find((h) => h.id === winnerId);
  if (!horse || horse.stable_id === null) return none;
  const connections = horse.stable_id;
  const playerId = world.player_stable_id;
  const kinds = personalities(world);
  const boxes = new Map<string, number>();
  for (const h of world.horses) {
    if (h.stable_id && h.status !== "retired")
      boxes.set(h.stable_id, (boxes.get(h.stable_id) ?? 0) + 1);
  }
  const figure = (r: Rng) =>
    roundTo(horse.value * (1 + SELLER.valuationSd * r.normal(0, 1)), SELLER.step);

  // The room: AI yards in id order, each with its own draw.
  const bidders: Bidder[] = [];
  for (const stable of world.stables) {
    if (stable.id === connections || stable.id === playerId) continue;
    if ((boxes.get(stable.id) ?? 0) >= stable.box_count) continue;
    const r = rng.fork(`bid:${stable.id}`);
    const kind = kinds.get(stable.id) ?? "balanced";
    if (r.next() >= MARKET.claimChance[kind] * SELLER.interestFactor) continue;
    const max = Math.min(
      figure(r),
      roundTo(stable.balance / MARKET.claimBalanceFactor, SELLER.step),
    );
    if (max >= SELLER.openingBid) bidders.push({ who: stable.id, max });
  }
  const order = orderOn(world, race.id, horse.id);
  if (order?.kind === "bid" && order.limit !== null && connections !== playerId) {
    bidders.push({ who: "player", max: roundTo(order.limit, SELLER.step) });
  }

  // What the winner's yard will go to to keep it: the player's own up to its market value
  // unless let go; an owner's horse in the player's yard always (the owner's to sell, not the
  // yard's); an AI yard its own figure.
  const ownerRetains =
    connections === playerId &&
    horse.owner_id !== world.stables.find((s) => s.id === playerId)?.trainer_person;
  const reserve =
    connections === playerId
      ? ownerRetains
        ? Number.POSITIVE_INFINITY
        : order?.kind === "let_go"
          ? 0
          : horse.value
      : figure(rng.fork("connections"));

  const playerInvolved = connections === playerId || bidders.some((b) => b.who === "player");
  const messages: Message[] = [];
  let msgNo = world.messages.length;
  const tell = (subject: string, body: string) => {
    if (!playerInvolved || playerId === null) return;
    messages.push({
      id: `msg_${String(++msgNo).padStart(6, "0")}`,
      stable_id: playerId,
      date,
      kind: "market",
      from_person: null,
      subject,
      body,
      race_id: race.id,
      horse_id: horse.id,
      actions: [],
      read_at: null,
    });
  };
  const money = (n: number) => `£${n.toLocaleString("en-GB")}`;

  // Highest figure first; a tie goes to the earlier bid, the room before the player.
  let room = [...bidders].sort((a, b) => b.max - a.max);
  let w = world;
  for (;;) {
    const top = room[0];
    if (!top) {
      tell(
        `${horse.name}: no bid`,
        `Nobody bid for ${horse.name} after the seller at ${money(SELLER.openingBid)} or more, so the horse stays where it was.`,
      );
      return { world: w, outcome: "no_bid", price: 0, messages };
    }
    const second = Math.max(room[1]?.max ?? 0, reserve);
    if (reserve >= top.max) {
      tell(
        `${horse.name} bought in`,
        ownerRetains
          ? `${horse.name} won the seller and went to auction; the owner bought the horse back, as owners do with a winner.`
          : connections === playerId
            ? `${horse.name} won the seller and went to auction; the bidding stopped at ${money(top.max)} and we bought the horse back. Nothing to pay but the fuss.`
            : `${horse.name} went to auction after the seller and the yard bought it back${top.who === "player" ? `: your ${money(top.max)} was not enough` : ""}.`,
      );
      return { world: w, outcome: "bought_in", price: 0, messages };
    }
    const price = Math.max(SELLER.openingBid, Math.min(top.max, second + SELLER.step));
    const note = `${horse.name}: bought after the seller`;
    if (top.who === "player") {
      const bought = buyForPlayer(w, horse, price, date, flow, note);
      if (bought.ok) {
        tell(
          `You bought ${horse.name} for ${money(price)}`,
          `${horse.name} won the seller and is ours at auction for ${money(price)} (your limit was ${money(top.max)}). Owned outright and in the assistant's hands from tomorrow.`,
        );
        return { world: bought.world, outcome: "sold", price, messages };
      }
      tell(
        `Your bid for ${horse.name} was void`,
        `Your bid for ${horse.name} could not stand: ${bought.reason}.`,
      );
      room = room.slice(1);
      continue;
    }
    const buyer = w.stables.find((s) => s.id === top.who) as Stable;
    w = transfer(clearEntries(w, horse.id), horse, buyer, price, date, flow, note);
    tell(
      connections === playerId ? `${horse.name} sold for ${money(price)}` : `${horse.name}: outbid`,
      connections === playerId
        ? `${horse.name} won the seller and was sold at the auction to ${buyer.name} for ${money(price)}. The money is in the account; the box is empty.`
        : `${buyer.name} bought ${horse.name} after the seller for ${money(price)}, beyond your limit.`,
    );
    return { world: w, outcome: "sold", price, messages };
  }
}

/** For the race card: what a horse is worth against the claiming price, in a line. */
export function claimRisk(horse: Horse, race: Race): "worth_more" | "about" | null {
  const price = race.conditions.claiming_price;
  if (race.race_type !== "claimer" || price === null || price <= 0) return null;
  if (horse.value >= price * MARKET.claimValueFactor) return "worth_more";
  return horse.value >= price * 0.8 ? "about" : null;
}
