import { describe, expect, it } from "vitest";
import { COAT_COLOURS, coatColour } from "./cosmetic";

describe("cosmetic", () => {
  it("coat colour is deterministic per horse and mostly bay", () => {
    expect(coatColour("horse_00001")).toBe(coatColour("horse_00001"));
    const sample = Array.from({ length: 1000 }, (_, i) => coatColour(`horse_${i}`));
    for (const c of sample) expect(COAT_COLOURS).toContain(c);
    const bays = sample.filter((c) => c === "bay").length / sample.length;
    expect(bays).toBeGreaterThan(0.4);
    expect(bays).toBeLessThan(0.6);
  });
});
