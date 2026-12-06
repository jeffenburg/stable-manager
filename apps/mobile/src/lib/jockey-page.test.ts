import { generateWorld, type Jockey } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { jockeyHeader, jockeyRecordView, relationshipWords, strengthsWords } from "./jockey-page";

const world = generateWorld("42");
const jockeys = world.people.filter((p): p is Jockey => p.role === "jockey");

describe("the jockey page (5 Dec 2026)", () => {
  it("reads strengths in words, the header and the record", () => {
    for (const j of jockeys.slice(0, 20)) expect(strengthsWords(world, j)).toMatch(/\.$/);
    expect(relationshipWords(50)).toBe("Warm");
    expect(relationshipWords(0)).toBe("Neutral");
    expect(relationshipWords(-60)).toBe("Cold");
    const held = jockeys.find((j) => (j.retainers ?? []).length > 0);
    if (held) expect(jockeyHeader(world, held).firstCall).not.toBeNull();
    const view = jockeyRecordView(world, jockeys[0] as Jockey);
    expect(view.thisSeason.rides).toBe(0);
    expect(view.bigWins).toEqual([]);
  });
});
