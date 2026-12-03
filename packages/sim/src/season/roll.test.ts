import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate";
import { WorldSchema, worldOrderingViolations } from "../schema";
import { addDays } from "../time/date";
import { lastFixtureDate, latestSeasonStart, rollSeason, SEASON_DAYS } from "./roll";

describe("rollSeason", () => {
  const world = generateWorld("42");

  it("appends next year's calendar with continuing ids and leaves the rest alone", () => {
    const next = rollSeason(world);
    expect(next.fixtures.length).toBe(world.fixtures.length * 2);
    expect(next.races.length).toBe(world.races.length * 2);
    expect(new Set(next.fixtures.map((f) => f.id)).size).toBe(next.fixtures.length);
    expect(new Set(next.races.map((r) => r.id)).size).toBe(next.races.length);
    expect(worldOrderingViolations(next)).toEqual([]);
    expect(WorldSchema.safeParse(next).success).toBe(true);
    expect(latestSeasonStart(next)).toBe(addDays(latestSeasonStart(world), SEASON_DAYS));
    expect(lastFixtureDate(next) > lastFixtureDate(world)).toBe(true);
    expect(next.horses).toBe(world.horses);
    expect(next.people).toBe(world.people);
    // Every new fixture is a year after one in the first season, same weekday.
    const firstDates = new Set(world.fixtures.map((f) => f.date));
    for (const f of next.fixtures.slice(world.fixtures.length)) {
      expect(firstDates.has(addDays(f.date, -SEASON_DAYS))).toBe(true);
    }
    expect(rollSeason(world)).toEqual(next);
  });

  it("rolls again onto the season after", () => {
    const third = rollSeason(rollSeason(world));
    expect(third.fixtures.length).toBe(world.fixtures.length * 3);
    expect(latestSeasonStart(third)).toBe(addDays(latestSeasonStart(world), 2 * SEASON_DAYS));
    expect(worldOrderingViolations(third)).toEqual([]);
  });
});
