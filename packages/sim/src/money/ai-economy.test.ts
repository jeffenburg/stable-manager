import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { World } from "../schema";
import { tickDay } from "../tick/day";
import { MONEY } from "./money";

describe("the AI yards' money", () => {
  it("keeps most AI yards solvent through three months: race costs recharged, fees from costs", () => {
    let w: World = generateWorld("42", { horses: 900, stables: 24 });
    const startFee = new Map(w.stables.map((s) => [s.id, s.fee_per_day]));
    const startBalance = new Map(w.stables.map((s) => [s.id, s.balance]));
    for (let i = 0; i < 92; i++) w = tickDay(w).world;
    const ai = w.stables.filter((s) => s.id !== w.player_stable_id);
    // A yard or two in trouble is racing; most of them are not.
    // Three months in, the fee is still climbing £5 a month, so a share are still short; over a
    // season it settles (2 of 64 in the red in the full world, TUNING.md).
    expect(ai.filter((s) => s.balance < 0).length / ai.length).toBeLessThan(0.45);
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
    // 0.4 since the ride began to matter (5 Dec 2026, brief 6.8): the best riders on the best
    // horses concentrate the wins, and this 24-yard median fell from £27,662 to £14,497 (TUNING.md).
    expect(median(ai.map((s) => s.balance))).toBeGreaterThan(
      median(ai.map((s) => startBalance.get(s.id) ?? 0)) * 0.4,
    );
    // Fees moved toward costs, a few pounds a month, inside the bounds.
    for (const s of ai) {
      expect(s.fee_per_day).toBeGreaterThanOrEqual(MONEY.aiFeeMin);
      expect(s.fee_per_day).toBeLessThanOrEqual(MONEY.aiFeeMax);
      expect(Math.abs(s.fee_per_day - (startFee.get(s.id) ?? 0))).toBeLessThanOrEqual(
        3 * MONEY.aiFeeStep + 1,
      );
    }
  }, 240_000);
});
