import { chunk } from "@stable/db";
import { ArchetypeSchema, generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { firstDifference } from "./db-roundtrip";
import { formatWorldStats, table } from "./format";
import { worldStats } from "./stats";

describe("worldStats", () => {
  const stats = worldStats(generateWorld("42"));

  it("reports the headline counts", () => {
    expect(stats.seed).toBe("42");
    expect(stats.counts.tracks).toBe(28);
    expect(stats.counts.stables).toBe(64);
    expect(stats.counts.horses).toBe(3000);
    expect(stats.counts.trainers).toBe(64);
    expect(stats.counts.races).toBeGreaterThan(stats.counts.fixtures);
    expect(stats.counts.pattern_races).toBeGreaterThan(0);
  });

  it("covers every horse in the age and archetype breakdowns", () => {
    expect(stats.by_age.reduce((n, r) => n + r.count, 0)).toBe(3000);
    expect(stats.by_archetype.reduce((n, r) => n + r.count, 0)).toBe(3000);
    expect(stats.by_archetype).toHaveLength(ArchetypeSchema.options.length);
    expect(stats.by_age[0]?.age).toBe(2);
    expect(stats.by_age.every((r) => r.mean_potential >= r.mean_ability - 1)).toBe(true);
  });

  it("orders horses per stable", () => {
    const { min, median, max } = stats.horses_per_stable;
    expect(min).toBeLessThanOrEqual(median);
    expect(median).toBeLessThanOrEqual(max);
  });
});

describe("format", () => {
  it("pads columns and right-aligns numbers", () => {
    const out = table(
      ["Name", "N"],
      [
        ["a", 1],
        ["bbb", 100],
      ],
    );
    expect(out.split("\n")).toEqual(["Name    N", "----  ---", "a       1", "bbb   100"]);
  });

  it("renders the stats without throwing and mentions the seed", () => {
    const out = formatWorldStats(worldStats(generateWorld("7")), 12);
    expect(out).toContain('seed "7"');
    expect(out).toContain("Archetype");
    expect(out).toContain("2yo");
  });
});

describe("db-roundtrip helpers", () => {
  it("chunk splits into fixed-size pieces with a short tail", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 500)).toEqual([]);
    expect(() => chunk([1], 0)).toThrow(RangeError);
  });

  it("firstDifference names the first differing leaf", () => {
    expect(firstDifference({ a: 1, b: { c: [1, 2] } }, { a: 1, b: { c: [1, 3] } })).toBe(
      "world.b.c.1: 2 !== 3",
    );
    expect(firstDifference({ a: 1 }, { a: 1 })).toBe("");
  });
});
