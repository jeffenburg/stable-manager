import { describe, expect, it } from "vitest";
import { COAT_COLOURS, coatColour, ownerSilks, SILK_PALETTE } from "./cosmetic";

describe("cosmetic", () => {
  it("coat colour is deterministic per horse and mostly bay", () => {
    expect(coatColour("horse_00001")).toBe(coatColour("horse_00001"));
    const sample = Array.from({ length: 1000 }, (_, i) => coatColour(`horse_${i}`));
    for (const c of sample) expect(COAT_COLOURS).toContain(c);
    const bays = sample.filter((c) => c === "bay").length / sample.length;
    expect(bays).toBeGreaterThan(0.4);
    expect(bays).toBeLessThan(0.6);
  });

  it("silks are deterministic, two-colour, and never the accent", () => {
    const a = ownerSilks("person_00001");
    expect(a).toEqual(ownerSilks("person_00001"));
    expect(a.body).not.toBe(a.trim);
    for (let i = 0; i < 500; i++) {
      const s = ownerSilks(`person_${i}`);
      expect([s.body, s.trim, s.cap]).not.toContain("#f08a24");
      expect(SILK_PALETTE.map((c) => c.hex)).toContain(s.body);
      expect(s.description.length).toBeGreaterThan(5);
    }
  });
});
