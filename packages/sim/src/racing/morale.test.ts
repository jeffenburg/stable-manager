import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Staff, World } from "../schema";
import { applyResultMorale, MORALE, moodLine, moodOf, moraleWeek, yardMood } from "./morale";

const generated = generateWorld("42", { horses: 300, stables: 10 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };
const ourStaff = (w: World) =>
  w.people.filter((p): p is Staff => p.role === "staff" && p.stable_id === playerId);

describe("staff morale moves with the week's weight", () => {
  it("a career day lifts the yard, a blow flattens it, and the AI yards are untouched", () => {
    const before = ourStaff(start);
    expect(before.length).toBeGreaterThan(0);
    const up = applyResultMorale(start, [{ tier: "career_day", blow: 0 }]);
    for (const [i, p] of ourStaff(up).entries())
      expect(p.morale).toBeCloseTo(
        Math.min(100, (before[i]?.morale ?? 0) + MORALE.byTier.career_day),
        5,
      );
    const down = applyResultMorale(start, [{ tier: "routine", blow: 3 }]);
    for (const [i, p] of ourStaff(down).entries())
      expect(p.morale).toBeCloseTo(
        Math.max(1, (before[i]?.morale ?? 0) + (MORALE.blow[3] ?? 0)),
        5,
      );
    const theirs = (w: World) =>
      w.people
        .filter((p) => p.role === "staff" && p.stable_id !== playerId)
        .map((p) => (p as Staff).morale);
    expect(theirs(up)).toEqual(theirs(start));
    expect(applyResultMorale(start, [{ tier: "routine", blow: 0 }])).toBe(start);
  });

  it("drifts a tenth of the way home each week, and the mood words follow the number", () => {
    const high = applyResultMorale(start, [
      { tier: "career_day", blow: 0 },
      { tier: "career_day", blow: 0 },
    ]);
    const week = moraleWeek(high);
    for (const [i, p] of ourStaff(week).entries()) {
      const was = ourStaff(high)[i]?.morale ?? 0;
      // Morale is kept to one decimal, so the drift lands within a tenth of the exact figure.
      expect(
        Math.abs(p.morale - (was + (MORALE.resting - was) * MORALE.weeklyDrift)),
      ).toBeLessThanOrEqual(0.051);
    }
    expect(moodOf(90)).toBe("buoyant");
    expect(moodOf(70)).toBe("steady");
    expect(moodOf(40)).toBe("flat");
    expect(moodLine(70, createRng("m"))).toBeNull();
    expect(moodLine(95, createRng("m"))).toMatch(/smil|mood|taller|talking|Spirits/);
    expect(moodLine(30, createRng("m"))).toMatch(/Quiet|Nobody|Heads|flat|brightest/);
    expect(yardMood(high).mood).not.toBe("flat");
  });
});
