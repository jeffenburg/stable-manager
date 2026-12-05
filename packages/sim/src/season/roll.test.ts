import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate";
import { firstMonday, racingYearOf } from "../generate/calendar";
import { WorldSchema, worldOrderingViolations } from "../schema";
import { tickDay } from "../tick/day";
import { isoWeekday } from "../time/date";
import {
  archivedRaceIds,
  archiveIfDue,
  lastFixtureDate,
  latestCalendarYear,
  rollIfDue,
  rollSeason,
} from "./roll";

describe("the racing year turns", () => {
  const world = generateWorld("42");

  it("week 1 is the week of the first Monday in January", () => {
    expect(firstMonday(2026)).toBe("2026-01-05");
    expect(firstMonday(2024)).toBe("2024-01-01");
    expect(firstMonday(2027)).toBe("2027-01-04");
    for (const y of [2025, 2026, 2027, 2028]) expect(isoWeekday(firstMonday(y))).toBe(1);
  });

  it("appends the next calendar year with continuing ids and leaves the rest alone", () => {
    const year = latestCalendarYear(world);
    const next = rollSeason(world);
    expect(latestCalendarYear(next)).toBe(year + 1);
    const added = next.fixtures.slice(world.fixtures.length);
    expect(added.length).toBeGreaterThan(world.fixtures.length);
    for (const f of added) expect(racingYearOf(f.date)).toBe(year + 1);
    expect(new Set(next.fixtures.map((f) => f.id)).size).toBe(next.fixtures.length);
    expect(new Set(next.races.map((r) => r.id)).size).toBe(next.races.length);
    expect(worldOrderingViolations(next)).toEqual([]);
    expect(WorldSchema.safeParse(next).success).toBe(true);
    expect(lastFixtureDate(next) > lastFixtureDate(world)).toBe(true);
    expect(next.horses).toBe(world.horses);
    // A full year: winter all-weather in January and the Derby in June.
    expect(added.some((f) => f.date.slice(5, 7) === "01")).toBe(true);
    expect(added.some((f) => f.meeting_name === "The Derby meeting")).toBe(true);
    expect(rollSeason(world)).toEqual(next);
  });

  it("rolls on 1 October, once, and archives the year before last on 1 January", () => {
    const year = latestCalendarYear(world);
    expect(rollIfDue(world, `${year}-09-30`)).toBe(world);
    const rolled = rollIfDue(world, `${year}-10-01`);
    expect(latestCalendarYear(rolled)).toBe(year + 1);
    expect(rollIfDue(rolled, `${year}-10-01`)).toBe(rolled);
    // Two years on, this year's races are archived: their logs and entries go, the races stay.
    const fake = {
      ...rolled,
      race_logs: [{ id: rolled.races[0]?.id ?? "", log: {} as never }],
      entries: rolled.entries,
    };
    const on = `${year + 2}-01-01`;
    expect(archivedRaceIds(fake, on).has(rolled.races[0]?.id ?? "")).toBe(true);
    const archived = archiveIfDue(fake, on);
    expect(archived.race_logs).toEqual([]);
    expect(archived.races).toBe(fake.races);
    expect(archiveIfDue(fake, `${year + 2}-01-02`)).toBe(fake);
  });

  it("the tick makes next year's calendar on 1 October", () => {
    let w = { ...world, current_date: `${latestCalendarYear(world)}-09-29` };
    w = tickDay(w).world;
    w = tickDay(w).world;
    expect(w.current_date.slice(5)).toBe("10-01");
    expect(latestCalendarYear(w)).toBe(latestCalendarYear(world) + 1);
  }, 120_000);
});
