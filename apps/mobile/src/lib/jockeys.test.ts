import { generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { jockeyRows, starString, stonesPounds } from "./jockeys";

describe("the jockeys on screen", () => {
  it("prints stars, weight and a claim", () => {
    expect(starString(3.5)).toBe("★★★½");
    expect(starString(5)).toBe("★★★★★");
    expect(stonesPounds(118)).toBe("8-6");
    const rows = jockeyRows(generateWorld("42"));
    expect(rows).toHaveLength(90);
    expect(rows.some((r) => r.claim === "(7)")).toBe(true);
    expect(rows[0]?.stars).toBeGreaterThanOrEqual(rows[rows.length - 1]?.stars ?? 0);
  });
});
