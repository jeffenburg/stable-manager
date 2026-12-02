import { describe, expect, it } from "vitest";
import type { Horse, World } from "../schema";
import { choosePlayerStable } from "./player";
import { generateWorld } from "./world";

describe("choosePlayerStable", () => {
  const world = generateWorld("42");
  const count = (w: World, id: string) => w.horses.filter((h) => h.stable_id === id).length;

  it("picks the smallest yard with at least three horses, deterministically", () => {
    const a = choosePlayerStable(world);
    const b = choosePlayerStable(generateWorld("42"));
    expect(a.id).toBe(b.id);
    expect(count(world, a.id)).toBeGreaterThanOrEqual(3);
    for (const s of world.stables) {
      const n = count(world, s.id);
      if (n >= 3) expect(n).toBeGreaterThanOrEqual(count(world, a.id));
    }
  });

  it("breaks ties by id", () => {
    const [s0, s1] = world.stables;
    const template = world.horses[0];
    if (!s0 || !s1 || !template) throw new Error("fixture needs two stables and a horse");
    const three = (stableId: string): Horse[] =>
      [0, 1, 2].map((i) => ({ ...template, id: `${stableId}_h${i}`, stable_id: stableId }));
    // Both have exactly three; the higher id is listed first to show order does not matter.
    const tie: World = { ...world, stables: [s1, s0], horses: [...three(s1.id), ...three(s0.id)] };
    expect(choosePlayerStable(tie).id).toBe(s0.id);
  });

  it("throws when no yard is big enough", () => {
    expect(() => choosePlayerStable({ ...world, horses: [] })).toThrow(/at least 3/);
  });
});
