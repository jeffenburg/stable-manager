import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { Staff, World } from "../schema";
import {
  horsemanshipFactor,
  managementShift,
  perceptionScale,
  yardAssistant,
} from "./assistant-effects";

const base = startPlayerStable(generateWorld("42"));
const playerId = base.player_stable_id as string;

function withAssistant(level: number, bias = { speed: 2, stamina: -2 }): World {
  const a: Staff = {
    id: "person_99999",
    role: "staff",
    first_name: "Tom",
    last_name: "Test",
    nationality: "GB",
    dob: "1985-01-01",
    reputation: 40,
    stable_id: playerId,
    relationship_to_player: 0,
    contract: { wage_per_month: 3200, ends: "2030-12-31" },
    morale: 70,
    ambition: 40,
    attributes: {
      staff_role: "assistant_trainer",
      judgement: level,
      management: level,
      horsemanship: level,
      voice: 50,
      bias,
    },
  };
  return { ...base, people: [...base.people, a] };
}

describe("what the assistant does (DESIGN.md §9, brief 6.8 part B, 5 Dec 2026)", () => {
  it("the head lad stands in without an assistant trainer, a weaker hand", () => {
    const a = yardAssistant(base);
    expect(a?.standIn).toBe(true);
    expect(a?.judgement).toBeLessThanOrEqual(35);
    expect(yardAssistant(withAssistant(70))?.standIn).toBe(false);
  });

  it("a better assistant reads tighter, manages better, warns sooner; each has a blind spot", () => {
    const poor = yardAssistant(withAssistant(30));
    const good = yardAssistant(withAssistant(80));
    expect(perceptionScale(good)).toBeLessThan(perceptionScale(poor));
    expect(managementShift(good).fatigue).toBeLessThan(0);
    expect(managementShift(poor).fatigue).toBeGreaterThan(0);
    expect(managementShift(good).freshness).toBeGreaterThan(managementShift(poor).freshness);
    expect(horsemanshipFactor(good)).toBeLessThan(horsemanshipFactor(poor));
    expect(good?.bias).toEqual({ speed: 2, stamina: -2 });
  });
});
