import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { conservationGap, emptyFlow } from "../money/money";
import { createRng } from "../rng";
import type { Entry, Horse, Race, RaceLog, RaceOrder, SilksSpec, World } from "../schema";
import {
  claimRisk,
  clearOrders,
  lodgeOrder,
  orderBlocked,
  orderOn,
  SELLER,
  sellerAuction,
  withdrawOrder,
} from "./claims";
import { simulateRace } from "./engine";
import { syntheticField } from "./field";
import { claimAfterRace, MARKET } from "./market";

const generated = generateWorld("42", { horses: 1500, stables: 40 });
const ours = generated.stables[0];
if (!ours) throw new Error("no stables");
const playerId = ours.id;
const base: World = {
  ...generated,
  player_stable_id: playerId,
  // Room in the yard and money in the bank, so an order is the only question.
  stables: generated.stables.map((s) =>
    s.id === playerId ? { ...s, box_count: 200, balance: 500_000 } : s,
  ),
  player: {
    name: "Test",
    stable_name: ours.name,
    region: "newmarket",
    silks: (generated.people.find((p) => p.role === "owner") as { silks: SilksSpec }).silks,
    start: null,
    months_past_limit: 0,
    game_over_on: null,
    following: [],
    offers: [],
    sale_shortlist: [],
    sale_brief: null,
    sale_inspected: [],
    reviews: [],
    tier: "licensed",
    vacancy: null,
    applicants: [],
    poach: null,
    renewal: null,
    race_orders: [],
    following_jockeys: [],
  },
};

function raceOf(type: Race["race_type"]): Race {
  const race = base.races.find(
    (r) =>
      r.race_type === type &&
      (type !== "claimer" || (r.conditions.claiming_price ?? 0) > 0) &&
      r.status !== "run",
  );
  if (!race) throw new Error(`no ${type}`);
  return race;
}

function fieldOf(race: Race, seed: string): RaceLog {
  const setup = syntheticField(base, race, createRng(seed), { size: 10, going: 4 });
  if (!setup) throw new Error("field");
  return simulateRace(setup, seed);
}

/** Live entries for every runner, so orders can be lodged on them. */
function entered(world: World, race: Race, log: RaceLog): World {
  const entries: Entry[] = log.runners.map((horseId, i) => {
    const horse = world.horses.find((h) => h.id === horseId) as Horse;
    return {
      id: `ent_test_${String(i).padStart(3, "0")}`,
      race_id: race.id,
      horse_id: horseId,
      stable_id: horse.stable_id ?? "",
      entered_at: world.current_date,
      declared: false,
      drawn: null,
      weight_lb: null,
      jockey_person: null,
      headgear: [],
      instructions: null,
      effort: "normal",
      position: null,
      withdrawn_reason: null,
      supplementary: false,
      fee: 0,
    };
  });
  return { ...world, entries: [...world.entries, ...entries] };
}

function withOrders(world: World, orders: RaceOrder[]): World {
  return { ...world, player: world.player ? { ...world.player, race_orders: orders } : null };
}

function setHorses(world: World, fn: (h: Horse) => Horse): World {
  return { ...world, horses: world.horses.map(fn) };
}

const balanceOf = (w: World, id: string) => w.stables.find((s) => s.id === id)?.balance ?? 0;

describe("orders on claimers and sellers", () => {
  const claimer = raceOf("claimer");
  const log = fieldOf(claimer, "orders");
  const world = entered(base, claimer, log);
  const theirs = log.runners.find(
    (id) => world.horses.find((h) => h.id === id)?.stable_id !== playerId,
  ) as string;

  it("takes a claim on another yard's runner, replaces it, and gives it back", () => {
    const r = lodgeOrder(world, claimer.id, theirs, "claim");
    if (!r.ok) throw new Error(r.reason);
    expect(orderOn(r.world, claimer.id, theirs)?.kind).toBe("claim");
    expect(r.world.player?.race_orders).toHaveLength(1);
    const again = lodgeOrder(r.world, claimer.id, theirs, "claim");
    expect(again.ok && again.world.player?.race_orders).toHaveLength(1);
    expect(withdrawOrder(r.world, claimer.id, theirs).player?.race_orders).toHaveLength(0);
  });

  it("refuses a claim outside a claimer, on a horse not in it, or without a box or the money", () => {
    const seller = raceOf("seller");
    expect(orderBlocked(world, seller.id, theirs, "claim")).not.toBeNull();
    const outsider = world.horses.find(
      (h) => h.stable_id && h.stable_id !== playerId && !log.runners.includes(h.id),
    ) as Horse;
    expect(orderBlocked(world, claimer.id, outsider.id, "claim")).toBe("not in the race");
    const full: World = {
      ...world,
      stables: world.stables.map((s) => (s.id === playerId ? { ...s, box_count: 0 } : s)),
    };
    expect(orderBlocked(full, claimer.id, theirs, "claim")).toMatch(/^no box free/);
    const broke: World = {
      ...world,
      stables: world.stables.map((s) =>
        s.id === playerId ? { ...s, balance: -s.overdraft_limit } : s,
      ),
    };
    expect(orderBlocked(broke, claimer.id, theirs, "claim")).toBe("the bank won't stand it");
  });

  it("forgets the race's orders once it is run", () => {
    const r = lodgeOrder(world, claimer.id, theirs, "claim");
    if (!r.ok) throw new Error(r.reason);
    expect(clearOrders(r.world, claimer.id).player?.race_orders).toHaveLength(0);
  });

  it("reads a horse's worth against the claiming price", () => {
    const price = claimer.conditions.claiming_price ?? 0;
    const horse = world.horses.find((h) => h.id === theirs) as Horse;
    expect(claimRisk({ ...horse, value: price * 3 }, claimer)).toBe("worth_more");
    expect(claimRisk({ ...horse, value: price * 0.1 }, claimer)).toBeNull();
    expect(claimRisk(horse, raceOf("handicap"))).toBeNull();
  });
});

describe("the player's claim", () => {
  const race = raceOf("claimer");
  const price = race.conditions.claiming_price ?? 0;
  const log = fieldOf(race, "claim");
  const target = log.runners.find(
    (id) => base.horses.find((h) => h.id === id)?.stable_id !== playerId,
  ) as string;
  const from = base.horses.find((h) => h.id === target)?.stable_id as string;
  const claim: RaceOrder = {
    race_id: race.id,
    horse_id: target,
    kind: "claim",
    limit: null,
    lodged: base.current_date,
  };

  it("takes the horse at the price when no AI yard wants it, inside the world's money", () => {
    // Every runner worth too little for the AI, so ours is the only claim.
    const w0 = withOrders(
      setHorses(base, (h) => (log.runners.includes(h.id) ? { ...h, value: price * 0.5 } : h)),
      [claim],
    );
    const flow = emptyFlow();
    const r = claimAfterRace(w0, race, log, base.current_date, createRng("c"), flow);
    const horse = r.world.horses.find((h) => h.id === target) as Horse;
    expect(horse.stable_id).toBe(playerId);
    expect(horse.owner_id).toBe(ours.trainer_person);
    expect(balanceOf(w0, playerId) - balanceOf(r.world, playerId)).toBe(price);
    expect(balanceOf(r.world, from) - balanceOf(w0, from)).toBe(price);
    expect(conservationGap(w0, r.world, flow)).toBe(0);
    expect(r.messages.map((m) => m.subject)).toContain(
      `You claimed ${horse.name} for £${price.toLocaleString("en-GB")}`,
    );
    // The order itself is cleared by the race's result (clearOrders), not by the claim.
    expect(r.world.player?.race_orders).toEqual([claim]);
    expect(claimAfterRace(w0, race, log, base.current_date, createRng("c")).world).toEqual(r.world);
  });

  it("goes to a draw against an AI claim, the same draw every time", () => {
    const w0 = withOrders(
      setHorses(base, (h) => (log.runners.includes(h.id) ? { ...h, value: price * 20 } : h)),
      [claim],
    );
    const outcomes = new Set<string>();
    for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
      const r = claimAfterRace(w0, race, log, base.current_date, createRng(seed));
      const owner = r.world.horses.find((h) => h.id === target)?.stable_id as string;
      outcomes.add(owner === playerId ? "ours" : owner === from ? "stayed" : "theirs");
      const again = claimAfterRace(w0, race, log, base.current_date, createRng(seed));
      expect(again.world).toEqual(r.world);
    }
    // At twenty times the price someone in the room claims it; the draw is not always ours.
    expect(outcomes.has("ours")).toBe(true);
  });

  it("is void without a box, and says so", () => {
    const w0 = withOrders(
      {
        ...setHorses(base, (h) => (log.runners.includes(h.id) ? { ...h, value: price * 0.5 } : h)),
        stables: base.stables.map((s) => (s.id === playerId ? { ...s, box_count: 0 } : s)),
      },
      [claim],
    );
    const r = claimAfterRace(w0, race, log, base.current_date, createRng("c"));
    expect(r.world.horses.find((h) => h.id === target)?.stable_id).toBe(from);
    expect(r.messages.some((m) => m.subject.endsWith("was void"))).toBe(true);
  });

  it("leaves a race the player did not claim in exactly as before", () => {
    const w0 = setHorses(base, (h) =>
      log.runners.includes(h.id) ? { ...h, value: price * MARKET.claimValueFactor * 2 } : h,
    );
    const a = claimAfterRace(w0, race, log, base.current_date, createRng("c"));
    const b = claimAfterRace(withOrders(w0, []), race, log, base.current_date, createRng("c"));
    expect(b.world.horses).toEqual(a.world.horses);
    expect(b.claimed).toBe(a.claimed);
  });
});

describe("the seller's auction", () => {
  const race = raceOf("seller");
  const log = fieldOf(race, "seller");
  const winner = log.runners[log.result.order[0] ?? 0] as string;
  const from = base.horses.find((h) => h.id === winner)?.stable_id as string;
  const poorRoom = (w: World) => ({
    ...w,
    stables: w.stables.map((s) => (s.id === playerId ? s : { ...s, balance: 0 })),
  });
  const richRoom = (w: World) => ({
    ...w,
    stables: w.stables.map((s) => (s.id === playerId ? s : { ...s, balance: 10_000_000 })),
  });

  it("does nothing after a race that is not a seller", () => {
    const r = sellerAuction(base, raceOf("handicap"), log, base.current_date, createRng("s"));
    expect(r.outcome).toBeNull();
    expect(r.world).toBe(base);
  });

  it("sells the winner to the player's bid, under the limit, inside the world's money", () => {
    const limit = 40_000;
    const bid: RaceOrder = {
      race_id: race.id,
      horse_id: winner,
      kind: "bid",
      limit,
      lodged: base.current_date,
    };
    // A winner worth little to its yard and nobody else with money: the player's bid wins.
    const w0 = withOrders(
      poorRoom(setHorses(base, (h) => (h.id === winner ? { ...h, value: 5_000 } : h))),
      [bid],
    );
    const flow = emptyFlow();
    const r = sellerAuction(w0, race, log, base.current_date, createRng("s"), flow);
    if (from === playerId) return;
    expect(r.outcome).toBe("sold");
    expect(r.price).toBeGreaterThanOrEqual(SELLER.openingBid);
    expect(r.price).toBeLessThanOrEqual(limit);
    expect(r.world.horses.find((h) => h.id === winner)?.stable_id).toBe(playerId);
    expect(balanceOf(w0, playerId) - balanceOf(r.world, playerId)).toBe(r.price);
    expect(conservationGap(w0, r.world, flow)).toBe(0);
    expect(sellerAuction(w0, race, log, base.current_date, createRng("s")).world).toEqual(r.world);
  });

  it("lets the player's own winner go when told to, and keeps an owner's winner always", () => {
    // Put the winner in the player's yard, owned outright, worth plenty to a rich room.
    const mine = richRoom(
      setHorses(base, (h) =>
        h.id === winner
          ? { ...h, stable_id: playerId, owner_id: ours.trainer_person, value: 60_000 }
          : h,
      ),
    );
    const letGo = withOrders(mine, [
      {
        race_id: race.id,
        horse_id: winner,
        kind: "let_go",
        limit: null,
        lodged: base.current_date,
      },
    ]);
    const flow = emptyFlow();
    const sold = sellerAuction(letGo, race, log, base.current_date, createRng("s"), flow);
    expect(sold.outcome).toBe("sold");
    expect(balanceOf(sold.world, playerId) - balanceOf(letGo, playerId)).toBe(sold.price);
    expect(conservationGap(letGo, sold.world, flow)).toBe(0);
    expect(sold.messages[0]?.subject).toMatch(/ sold for £/);

    const owners = setHorses(mine, (h) =>
      h.id === winner ? { ...h, owner_id: "someone_else" } : h,
    );
    const kept = sellerAuction(owners, race, log, base.current_date, createRng("s"));
    expect(kept.outcome).toBe("bought_in");
    expect(kept.world.horses.find((h) => h.id === winner)?.stable_id).toBe(playerId);
  });
});
