import { describe, expect, it } from "vitest";
import { abilityFromRating } from "../generate/ability";
import { generateWorld } from "../generate/world";
import { conservationGap, emptyFlow } from "../money/money";
import { pressEstimate } from "../perception/press";
import type { Horse, World } from "../schema";
import { planOf } from "../training/regimes";
import { buyHorse } from "./market";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };

/** A horse of another yard put up for sale, at a price the player can stand. */
function forSale(w: World, price = 8000): { world: World; horse: Horse } {
  const horse = w.horses.find(
    (h) => h.stable_id && h.stable_id !== playerId && h.status === "in_training",
  );
  if (!horse) throw new Error("no horse");
  const listed: Horse = {
    ...horse,
    status: "for_sale",
    value: price,
    state: { ...horse.state, listed_at: w.current_date },
  };
  return {
    world: { ...w, horses: w.horses.map((h) => (h.id === horse.id ? listed : h)) },
    horse: listed,
  };
}

describe("buying from the private sales", () => {
  it("moves the horse to our yard as our own, pays the yard through the ledger, and conserves", () => {
    const { world: w0, horse } = forSale(start);
    const seller = w0.stables.find((s) => s.id === horse.stable_id);
    if (!seller) throw new Error("seller");
    const flow = emptyFlow();
    const r = buyHorse(w0, horse.id, w0.current_date, flow);
    if (!r.ok) throw new Error(r.reason);
    const bought = r.world.horses.find((h) => h.id === horse.id) as Horse;
    expect(bought.stable_id).toBe(playerId);
    expect(bought.owner_id).toBe(player.trainer_person);
    expect(bought.status).toBe("in_training");
    expect(planOf(bought).mode).toBe("assistant");
    const us = r.world.stables.find((s) => s.id === playerId);
    const them = r.world.stables.find((s) => s.id === seller.id);
    expect((us?.balance ?? 0) - player.balance).toBe(-8000);
    expect((them?.balance ?? 0) - seller.balance).toBe(8000);
    expect(
      r.world.transactions.some((t) => t.category === "bloodstock" && t.amount === -8000),
    ).toBe(true);
    expect(conservationGap(w0, r.world, flow)).toBe(0);
    expect(buyHorse(w0, horse.id, w0.current_date)).toEqual(r);
  });

  it("refuses without a box, without the money, or when the horse is not for sale", () => {
    const { world: w0, horse } = forSale(start);
    const full: World = {
      ...w0,
      stables: w0.stables.map((s) => (s.id === playerId ? { ...s, box_count: 1 } : s)),
    };
    const noBox = buyHorse(full, horse.id);
    expect(noBox.ok).toBe(false);
    if (!noBox.ok) expect(noBox.reason).toContain("box");
    const dear = forSale(start, 10_000_000);
    const broke = buyHorse(dear.world, dear.horse.id);
    expect(broke.ok).toBe(false);
    if (!broke.ok) expect(broke.reason).toContain("overdraft");
    const notListed = start.horses.find((h) => h.stable_id && h.stable_id !== playerId) as Horse;
    expect(buyHorse(start, notListed.id).ok).toBe(false);
  });

  it("the paper reads a rated horse without recorded runs from its rating, not as an unraced 50", () => {
    const flat = (h: Horse) => h.state.handicap_marks.find((m) => m.code === "flat");
    const rated = start.horses.find(
      (h) => h.stable_id !== playerId && flat(h)?.mark != null && (flat(h)?.runs_count ?? 0) >= 3,
    ) as Horse;
    const est = pressEstimate(rated, []);
    const mark = flat(rated)?.mark ?? 0;
    expect(est.cruising.mean).toBeCloseTo(Math.min(95, Math.max(10, abilityFromRating(mark))), 1);
    expect(est.cruising.sd).toBeLessThan(14);
    const unraced = start.horses.find((h) => (flat(h)?.runs_count ?? 0) === 0) as Horse;
    expect(pressEstimate(unraced, []).speed.sd).toBe(18);
  });
});
