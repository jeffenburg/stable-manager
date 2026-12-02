import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { createRng } from "../rng";
import { WorldSchema, worldOrderingViolations } from "../schema";
import { silksKey } from "../schema/silks";
import { chooseFirstOwner, ownerTraitLine, startingOwners } from "./owners";
import {
  type Bidder,
  bidderValuation,
  bidOnLot,
  finishSales,
  hiddenMark,
  lotInRing,
  lotLine,
  maxBid,
  playerView,
  START,
  saleOver,
  settleLot,
  startingSales,
} from "./sales";

const world = startPlayerStable(generateWorld("42"));
const before = JSON.stringify(world);

describe("startingSales", () => {
  const sale = startingSales(world, createRng("sale"));

  it("is deterministic and leaves the world untouched", () => {
    expect(startingSales(world, createRng("sale"))).toEqual(sale);
    expect(JSON.stringify(world)).toBe(before);
  });

  it("has ten lots within reach, mostly unraced, with sound estimates and new ids", () => {
    expect(sale.lots).toHaveLength(START.lots);
    expect(sale.title).toMatch(/sale$/);
    const unraced = sale.lots.filter((l) => l.horse.state.handicap_marks[0]?.runs_count === 0);
    expect(unraced.length).toBeGreaterThanOrEqual(6);
    const ids = new Set(world.horses.map((h) => h.id));
    for (const lot of sale.lots) {
      expect(ids.has(lot.horse.id)).toBe(false);
      expect(lot.horse.stable_id).toBeNull();
      expect(lot.estimate_low).toBeLessThan(lot.estimate_high);
      expect(lot.reserve).toBeLessThanOrEqual(lot.estimate_low);
      expect(lot.estimate_high).toBeLessThanOrEqual(START.salesBudget * 1.2);
      expect(lot.bidders.length).toBeGreaterThanOrEqual(2);
      expect(lot.bidders.length).toBeLessThanOrEqual(3);
      expect(lot.vendor.name.length).toBeGreaterThan(3);
      expect(lotLine(lot, world)).toMatch(/^\d+yo [cfghm] · (unraced|OR \d+) · est \d+k–\d+k$/);
      expect(hiddenMark(lot)).toBeGreaterThan(0);
      const mark = lot.horse.state.handicap_marks[0]?.mark ?? null;
      if (mark !== null) expect(mark).toBeLessThanOrEqual(START.lotMaxMark);
    }
    expect(sale.lots.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(lotInRing(sale)?.number).toBe(1);
  });

  it("the agent reads a horse more sharply than the rest", () => {
    const lot = sale.lots[0];
    if (!lot) throw new Error("no lot");
    const agent = { id: "a", name: "A", short: "A", kind: "agent" as const, eye: START.agentEye };
    const owner = { id: "o", name: "O", short: "O", kind: "owner" as const, eye: START.ownerEye };
    const spread = (b: Bidder) => {
      const vals = Array.from({ length: 400 }, (_, i) =>
        bidderValuation(lot, b, 2, createRng(`v${i}`)),
      );
      const mean = vals.reduce((a, c) => a + c, 0) / vals.length;
      return Math.sqrt(vals.reduce((a, c) => a + (c - mean) ** 2, 0) / vals.length) / mean;
    };
    expect(spread(agent)).toBeLessThan(spread(owner));
  });

  it("a round resolves to the highest bid at or above the reserve", () => {
    const lot = sale.lots[0];
    if (!lot) throw new Error("no lot");
    const rng = () => createRng("round-1");
    const walkover = bidOnLot(lot, START.salesBudget * 10, world, rng());
    expect(walkover.winner).toBe("player");
    expect(walkover.lot.status).toBe("bought");
    expect(walkover.price).toBe(START.salesBudget * 10);

    const nothing = bidOnLot(lot, null, world, rng());
    expect(nothing.lot.status).toBe(nothing.winner === null ? "passed" : "passed");
    expect(nothing.bids).toEqual(walkover.bids); // the room's bids do not depend on the player's

    const low = bidOnLot(lot, lot.reserve - START.bidStep, world, rng());
    expect(low.winner).not.toBe("player");
    expect(["outbid", "unsold"]).toContain(low.lot.status);

    const best = Math.max(...walkover.bids.map((b) => b.bid ?? 0));
    if (best > 0) {
      const tie = bidOnLot(lot, best, world, rng());
      expect(tie.winner).not.toBe("player");
      const over = bidOnLot(lot, best + START.bidStep, world, rng());
      expect(over.winner).toBe("player");
    }
  });

  it("settling moves the ring on, caps the spend, and ends at three horses", () => {
    let cat = sale;
    let bought = 0;
    while (!saleOver(cat)) {
      const lot = lotInRing(cat);
      if (!lot) break;
      const bid = Math.min(maxBid(cat), lot.estimate_high + 2000);
      const round = bidOnLot(lot, bid > 0 ? bid : null, world, createRng(`r${lot.number}`));
      if (round.winner === "player") bought++;
      cat = settleLot(cat, round);
    }
    expect(bought).toBeLessThanOrEqual(START.maxBought);
    expect(cat.lots.filter((l) => l.status === "bought")).toHaveLength(bought);
    const after = finishSales(world, cat);
    expect(after.horses).toHaveLength(world.horses.length + bought);
    expect(worldOrderingViolations(after)).toEqual([]);
    expect(WorldSchema.safeParse(after).success).toBe(true);
    const stable = after.stables.find((s) => s.id === after.player_stable_id);
    const spent = cat.lots.reduce((n, l) => n + (l.status === "bought" ? (l.price ?? 0) : 0), 0);
    expect(stable?.balance).toBe(world.difficulty.starting_cash + START.salesBudget - spent);
    for (const h of after.horses.filter((h) => !world.horses.some((w) => w.id === h.id))) {
      expect(h.owner_id).toBe(stable?.trainer_person);
      expect(h.stable_id).toBe(stable?.id);
      expect(h.status).toBe("in_training");
    }
  });

  it("the yard's view is a ceiling in the trainer's voice", () => {
    const lot = sale.lots[1];
    if (!lot) throw new Error("no lot");
    const view = playerView(lot, world, createRng("view"));
    expect(view.ceiling % START.bidStep).toBe(0);
    expect(view.words).toContain("£");
    expect(playerView(lot, world, createRng("view"))).toEqual(view);
  });
});

describe("startingOwners", () => {
  const options = startingOwners(world, createRng("owners"));

  it("offers three distinct owner types with two new horses each, unique silks, and leaves the world alone", () => {
    expect(startingOwners(world, createRng("owners"))).toEqual(options);
    expect(JSON.stringify(world)).toBe(before);
    expect(options).toHaveLength(3);
    const types = new Set(options.map((o) => o.owner.attributes.owner_type));
    expect(types.size).toBe(3);
    const worldSilks = new Set(
      world.people.flatMap((p) => (p.role === "owner" ? [silksKey(p.silks)] : [])),
    );
    const horseIds = new Set(world.horses.map((h) => h.id));
    const personIds = new Set(world.people.map((p) => p.id));
    const saleIds = new Set(startingSales(world, createRng("x")).lots.map((l) => l.horse.id));
    for (const o of options) {
      expect(personIds.has(o.owner.id)).toBe(false);
      expect(worldSilks.has(silksKey(o.owner.silks))).toBe(false);
      expect(o.owner.stable_id).toBe(world.player_stable_id);
      expect(o.fee_per_day).toBeGreaterThan(35);
      expect(ownerTraitLine(o)).toMatch(/· £\d+\/day$/);
      for (const h of o.horses) {
        expect(horseIds.has(h.id)).toBe(false);
        expect(saleIds.has(h.id)).toBe(false);
        expect(h.owner_id).toBe(o.owner.id);
        expect(h.stable_id).toBe(world.player_stable_id);
      }
      expect(o.horses[1].state.handicap_marks[0]?.mark).not.toBeNull();
    }
  });

  it("choosing one adds the owner and horses and sets the balance", () => {
    const option = options[0];
    if (!option) throw new Error("no option");
    const after = chooseFirstOwner(world, option);
    expect(after.people).toHaveLength(world.people.length + 1);
    expect(after.horses).toHaveLength(world.horses.length + 2);
    expect(worldOrderingViolations(after)).toEqual([]);
    expect(WorldSchema.safeParse(after).success).toBe(true);
    const stable = after.stables.find((s) => s.id === after.player_stable_id);
    expect(stable?.balance).toBe(world.difficulty.starting_cash);
    expect(stable?.fee_per_day).toBe(option.fee_per_day);
    expect(chooseFirstOwner(world, option)).toEqual(after);
  });
});
