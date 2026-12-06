import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import { emptyFlow } from "../money/money";
import type { Horse, World } from "../schema";
import { addDays } from "../time/date";
import { listForSale, playerSales, saleChance, saleWords, withdrawListing } from "./selling";

const base = startPlayerStable(generateWorld("42"));
const playerId = base.player_stable_id as string;
const stable = base.stables.find((s) => s.id === playerId);
const src = base.horses.find(
  (h) => h.stable_id !== playerId && h.status === "in_training",
) as Horse;
const ours: Horse = {
  ...src,
  stable_id: playerId,
  owner_id: stable?.trainer_person ?? src.owner_id,
};
const world: World = { ...base, horses: base.horses.map((h) => (h.id === src.id ? ours : h)) };

describe("selling one of ours (DESIGN.md §12, 5 Dec 2026)", () => {
  it("a lower reserve sells sooner; the sheet says so", () => {
    expect(saleChance(10_000, 7_000)).toBeGreaterThan(saleChance(10_000, 10_000));
    expect(saleChance(10_000, 13_000)).toBeLessThan(saleChance(10_000, 10_000));
    expect(saleWords(10_000, 7_000)).toBe("Likely within a day or two");
    expect(saleWords(10_000, 13_000)).toMatch(/few weeks|Unlikely/);
  });

  it("lists with a reserve, sells to a yard at or above it, the money through the ledger", () => {
    const listed = listForSale(world, ours.id, ours.value * 0.7, world.current_date);
    if (!listed.ok) throw new Error(listed.reason);
    const h = listed.world.horses.find((x) => x.id === ours.id);
    expect(h?.status).toBe("for_sale");
    const reserve = h?.state.reserve ?? 0;
    let w = listed.world;
    let sold = false;
    const before = w.stables.find((s) => s.id === playerId)?.balance ?? 0;
    for (let d = 1; d <= 20 && !sold; d++) {
      const flow = emptyFlow();
      w = playerSales(w, addDays(world.current_date, d), flow);
      expect(flow.in + flow.out).toBe(0);
      sold = w.horses.find((x) => x.id === ours.id)?.stable_id !== playerId;
    }
    expect(sold).toBe(true);
    const after = w.stables.find((s) => s.id === playerId)?.balance ?? 0;
    expect(after - before).toBeGreaterThanOrEqual(reserve);
    expect(w.transactions.at(-1)?.category).toBe("bloodstock");
    expect(w.messages.at(-1)?.kind).toBe("market");
    expect(w.messages.at(-1)?.subject).toMatch(/sold for £/);
  });

  it("an owner's horse is not ours to sell; a listing can be withdrawn", () => {
    const owned: Horse = { ...ours, owner_id: "someone_else" };
    const w0 = { ...world, horses: world.horses.map((h) => (h.id === ours.id ? owned : h)) };
    expect(listForSale(w0, ours.id, 5000, world.current_date).ok).toBe(false);
    const listed = listForSale(world, ours.id, ours.value, world.current_date);
    if (!listed.ok) throw new Error(listed.reason);
    const back = withdrawListing(listed.world, ours.id).horses.find((h) => h.id === ours.id);
    expect(back?.status).toBe("in_training");
    expect(back?.state.reserve).toBeUndefined();
  });
});
