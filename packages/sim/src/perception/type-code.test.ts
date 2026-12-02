import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { PerceivedAttributes } from "../schema";
import { describeGoing, describeTrip, horseTypeCode, TYPE_UNKNOWN_TRIP_SD } from "./type-code";

const world = generateWorld("42");
const base: PerceivedAttributes = (() => {
  const p = world.horses[0]?.perceived_attributes;
  if (!p) throw new Error("fixture");
  return p;
})();

function withTrip(mean: number, sd = 0.8): PerceivedAttributes {
  return {
    ...base,
    optimal_trip: { mean, sd },
    surface_pref: {
      turf: { mean: 0.8, sd: 0.1 },
      aw: { mean: 0.5, sd: 0.1 },
      dirt: { mean: 0.3, sd: 0.1 },
    },
  };
}

describe("horseTypeCode", () => {
  it("maps the perceived trip to the code bands", () => {
    expect(horseTypeCode(withTrip(5.5))).toBe("SP");
    expect(horseTypeCode(withTrip(7))).toBe("SM");
    expect(horseTypeCode(withTrip(8))).toBe("M");
    expect(horseTypeCode(withTrip(10.5))).toBe("MD");
    expect(horseTypeCode(withTrip(14))).toBe("ST");
  });

  it("is unknown while the trip estimate is wide", () => {
    expect(horseTypeCode(withTrip(8, TYPE_UNKNOWN_TRIP_SD))).toBe("?");
    expect(horseTypeCode(withTrip(8, TYPE_UNKNOWN_TRIP_SD - 0.01))).toBe("M");
  });

  it("calls a horse all-weather only on a confident perceived edge", () => {
    const aw: PerceivedAttributes = {
      ...withTrip(8),
      surface_pref: {
        turf: { mean: 0.45, sd: 0.1 },
        aw: { mean: 0.88, sd: 0.1 },
        dirt: { mean: 0.5, sd: 0.1 },
      },
    };
    expect(horseTypeCode(aw)).toBe("AW");
    const unsure: PerceivedAttributes = {
      ...aw,
      surface_pref: { ...aw.surface_pref, aw: { mean: 0.88, sd: 0.25 } },
    };
    expect(horseTypeCode(unsure)).toBe("M");
  });

  it("never reads true attributes: two-year-olds in a fresh world are unknown", () => {
    const twoYearOlds = world.horses.filter((h) => h.dob.startsWith("2024"));
    expect(twoYearOlds.length).toBeGreaterThan(100);
    expect(twoYearOlds.every((h) => horseTypeCode(h.perceived_attributes) === "?")).toBe(true);
    const older = world.horses.filter((h) => Number(h.dob.slice(0, 4)) <= 2022);
    expect(older.some((h) => horseTypeCode(h.perceived_attributes) !== "?")).toBe(true);
  });
});

describe("describeTrip / describeGoing", () => {
  it("renders the trip as a furlong range", () => {
    expect(describeTrip(withTrip(6.5, 0.5))).toBe("6f – 7f");
    expect(describeTrip(withTrip(12, 1))).toBe("1m3f – 1m5f");
    expect(describeTrip(withTrip(8, 0.3))).toBe("1m");
    expect(describeTrip(withTrip(8, 2))).toBe("Unknown");
  });

  it("renders going as words", () => {
    const g = (mean: number, sd: number, tolerance: number): PerceivedAttributes => ({
      ...base,
      going_pref: { mean, sd },
      going_tolerance: { mean: tolerance, sd: 5 },
    });
    expect(describeGoing(g(2.5, 0.5, 40))).toBe("Good or faster");
    expect(describeGoing(g(5.5, 0.5, 40))).toBe("Soft or slower");
    expect(describeGoing(g(4, 0.5, 40))).toBe("Good");
    expect(describeGoing(g(4, 0.5, 70))).toBe("Any");
    expect(describeGoing(g(4, 1.5, 40))).toBe("Unknown");
  });
});
