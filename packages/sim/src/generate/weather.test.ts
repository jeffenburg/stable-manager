import { describe, expect, it } from "vitest";
import { forecastGoing } from "../racing/going";
import { generateWorld } from "./world";

/**
 * The season's weather comes in spells (DESIGN.md §4 "going", 4 Dec 2026): soft ground
 * happens a few times a season, mostly in wet weeks and the autumn, never most of the time.
 */
describe("weather in spells", () => {
  const world = generateWorld("42");
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const turf = world.fixtures.filter((f) => tracks.get(f.track_id)?.courses[0]?.surface === "turf");
  const goings = turf.map((f) => forecastGoing(tracks.get(f.track_id) as never, f));

  it("gives soft or heavy ground to a few per cent of turf fixtures, not none and not most", () => {
    const soft = goings.filter((g) => g >= 6).length / goings.length;
    const easy = goings.filter((g) => g >= 5).length / goings.length;
    expect(soft).toBeGreaterThan(0.01);
    expect(soft).toBeLessThan(0.25);
    expect(easy).toBeGreaterThan(0.05);
    expect(easy).toBeLessThan(0.45);
    // Fast ground still exists too.
    expect(goings.filter((g) => g <= 2).length).toBeGreaterThan(0);
  });

  it("comes in spells: wet fixtures cluster by week rather than falling evenly", () => {
    const byWeek = new Map<string, number[]>();
    for (const f of turf) {
      const key = f.date.slice(0, 10);
      const week = String(Math.floor(new Date(key).getTime() / (7 * 86400000)));
      byWeek.set(week, [...(byWeek.get(week) ?? []), f.weather.rainfall_mm]);
    }
    const weekMeans = [...byWeek.values()].map((xs) => xs.reduce((a, b) => a + b, 0) / xs.length);
    const wetWeeks = weekMeans.filter((m) => m >= 6).length;
    const dryWeeks = weekMeans.filter((m) => m < 1).length;
    expect(wetWeeks).toBeGreaterThanOrEqual(2);
    expect(dryWeeks).toBeGreaterThanOrEqual(2);
  });

  it("is deterministic from the seed", () => {
    const again = generateWorld("42");
    expect(again.fixtures.map((f) => f.weather)).toEqual(world.fixtures.map((f) => f.weather));
  });
});
