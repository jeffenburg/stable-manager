import { describe, expect, it } from "vitest";
import type { Horse, World } from "../schema";
import { choosePlayerStable, PLAYER_START, startPlayerStable } from "./player";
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

describe("startPlayerStable", () => {
  const world = generateWorld("42");
  const started = startPlayerStable(world);
  const count = (w: World, id: string) => w.horses.filter((h) => h.stable_id === id).length;

  it("empties the yard into twelve boxes and moves the horses on, keeping every horse", () => {
    const id = started.player_stable_id;
    if (!id) throw new Error("no player");
    expect(count(started, id)).toBe(PLAYER_START.horses);
    expect(started.stables.find((s) => s.id === id)?.box_count).toBe(PLAYER_START.boxes);
    expect(started.horses).toHaveLength(world.horses.length);
    expect(started.horses.every((h) => h.stable_id !== null)).toBe(true);
    const before = count(world, id);
    const moved = started.horses.filter(
      (h) => world.horses.find((x) => x.id === h.id)?.stable_id === id && h.stable_id !== id,
    );
    expect(moved).toHaveLength(before - PLAYER_START.horses);
    expect(new Set(moved.map((h) => h.stable_id)).size).toBe(1);
  });

  it("keeps the cheapest horses when asked to keep some, and is deterministic", () => {
    const two = startPlayerStable(world, 2);
    const id = two.player_stable_id ?? "";
    const kept = two.horses.filter((h) => h.stable_id === id).map((h) => h.value);
    const all = world.horses
      .filter((h) => h.stable_id === id)
      .map((h) => h.value)
      .sort((a, b) => a - b);
    expect([...kept].sort((a, b) => a - b)).toEqual(all.slice(0, 2));
    expect(startPlayerStable(generateWorld("42"))).toEqual(started);
  });
});
