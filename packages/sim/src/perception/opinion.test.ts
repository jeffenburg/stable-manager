import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { PerceivedAttributes } from "../schema";
import { confidenceDots, staffOpinion } from "./opinion";

const world = generateWorld("42");
const twoYearOld = world.horses.find((h) => h.dob.startsWith("2024"));
const older = world.horses.find((h) => Number(h.dob.slice(0, 4)) <= 2021);
if (!twoYearOld || !older) throw new Error("fixture");

function estimate(mean: number, sd: number) {
  return { mean, sd };
}

describe("staffOpinion", () => {
  it("is deterministic and reads only perceived attributes", () => {
    const a = staffOpinion(older.perceived_attributes, older.sex);
    const b = staffOpinion(
      JSON.parse(JSON.stringify(older.perceived_attributes)) as PerceivedAttributes,
      older.sex,
    );
    expect(a).toEqual(b);
    expect(a.assistant.endsWith(".")).toBe(true);
    expect(a.headLad.endsWith(".")).toBe(true);
  });

  it("hedges about an unknown two-year-old", () => {
    const o = staffOpinion(twoYearOld.perceived_attributes, twoYearOld.sex);
    expect(o.assistant).toMatch(/Hard to say what trip suits yet/);
    expect(o.assistant).toMatch(/stamina unproven/);
    expect(o.headLad).toMatch(/too early to say more/);
  });

  it("commits once the estimates are tight", () => {
    const p: PerceivedAttributes = {
      ...older.perceived_attributes,
      optimal_trip: estimate(5.5, 0.5),
      going_pref: estimate(2.5, 0.4),
      going_tolerance: estimate(40, 5),
      stamina: estimate(35, 4),
      speed: estimate(78, 4),
      soundness: estimate(85, 4),
      temperament: estimate(30, 4),
      constitution: estimate(50, 4),
    };
    const o = staffOpinion(p, "filly");
    expect(o.assistant).toBe(
      "Looks a sprinter; probably best on fast ground; does not get far; plenty of toe.",
    );
    expect(o.headLad).toBe("Sound as a bell; a bit of a character in the box.");
  });

  it("uses the right pronoun", () => {
    const p: PerceivedAttributes = {
      ...older.perceived_attributes,
      soundness: estimate(30, 4),
      temperament: estimate(50, 4),
      constitution: estimate(50, 4),
    };
    expect(staffOpinion(p, "gelding").headLad).toMatch(/^He needs minding/);
    expect(staffOpinion(p, "mare").headLad).toMatch(/^She needs minding/);
  });
});

describe("confidenceDots", () => {
  it("is 1 for a fresh two-year-old and rises as sd falls", () => {
    expect(confidenceDots(twoYearOld.perceived_attributes)).toBe(1);
    const tight = { ...twoYearOld.perceived_attributes };
    for (const k of [
      "speed",
      "stamina",
      "acceleration",
      "cruising",
      "gate",
      "balance",
      "temperament",
      "courage",
      "soundness",
      "constitution",
      "trainability",
    ] as const) {
      tight[k] = { mean: tight[k].mean, sd: 3 };
    }
    expect(confidenceDots(tight)).toBe(5);
  });
});
