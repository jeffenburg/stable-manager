import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Race } from "../schema";
import { FIELDS, typicalFieldSize } from "./field";

const world = generateWorld("42");
const find = (pred: (r: Race) => boolean): Race => {
  const r = world.races.find(pred);
  if (!r) throw new Error("no such race");
  return r;
};
const draws = (race: Race, date?: string, n = 2000) =>
  Array.from({ length: n }, (_, i) => typicalFieldSize(race, createRng(`f${i}`), date));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("field sizes", () => {
  it("draws GB-like fields: small conditions races, big valuable handicaps, a share of low-grade races at six or fewer", () => {
    const low = find(
      (r) =>
        r.race_type === "handicap" &&
        r.class >= 4 &&
        r.prize_fund < FIELDS.bigHandicapPrize &&
        r.distance_f > 6,
    );
    const big = { ...low, prize_fund: 50_000 };
    const conditions = { ...low, race_type: "conditions" as const, class: 2 };
    const wednesday = "2026-06-10";
    const saturday = "2026-06-13";
    const weekday = draws(low, wednesday);
    expect(mean(weekday)).toBeGreaterThan(6.5);
    expect(mean(weekday)).toBeLessThan(9);
    expect(weekday.filter((n) => n <= 6).length / weekday.length).toBeGreaterThan(0.12);
    expect(mean(draws(low, saturday))).toBeGreaterThan(mean(weekday) + 0.5);
    expect(mean(draws(big, saturday))).toBeGreaterThan(15);
    const cond = draws(conditions, wednesday);
    expect(mean(cond)).toBeLessThan(6);
    expect(Math.min(...cond)).toBeGreaterThanOrEqual(FIELDS.conditions[0]);
    // Every draw stays inside its range, and the same seed gives the same size.
    for (const n of weekday) {
      expect(n).toBeGreaterThanOrEqual(FIELDS.handicap[0]);
      expect(n).toBeLessThanOrEqual(FIELDS.handicap[2]);
    }
    expect(typicalFieldSize(low, createRng("same"), wednesday)).toBe(
      typicalFieldSize(low, createRng("same"), wednesday),
    );
  });

  it("pattern races ignore the day of the week", () => {
    const g1 = find((r) => r.pattern_level === "group1");
    expect(draws(g1, "2026-06-10", 200)).toEqual(draws(g1, "2026-06-13", 200));
  });
});
