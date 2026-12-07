import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate";
import { firstMonday, racingYearOf, TURF_WEEKS, weekMonday } from "../generate/calendar";
import { type World, WorldSchema, worldOrderingViolations } from "../schema";
import { tickDay } from "../tick/day";
import { addDays, isoWeekday } from "../time/date";
import {
  addSpringTurf,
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

describe("the spring turf in an older save (7 Dec 2026)", () => {
  const world = rollSeason(generateWorld("42"));
  const year = latestCalendarYear(world);
  const start = weekMonday(year, TURF_WEEKS.first);
  const end = weekMonday(year, 17);
  const turf = new Set(
    world.tracks.filter((t) => t.courses.every((c) => c.surface === "turf")).map((t) => t.id),
  );
  const isSpringTurf = (f: { date: string; track_id: string }) =>
    f.date >= start && f.date < end && turf.has(f.track_id);
  // A save made before the spring existed: next year's calendar without its spring turf.
  const gone = new Set(world.fixtures.filter(isSpringTurf).map((f) => f.id));
  const old: World = {
    ...world,
    current_date: `${year}-01-02`,
    fixtures: world.fixtures.filter((f) => !gone.has(f.id)),
    races: world.races.filter((r) => !gone.has(r.fixture_id)),
  };

  it("a world on the current template already has it, and is left alone", () => {
    expect(gone.size).toBeGreaterThan(30);
    const now = { ...world, current_date: `${year}-01-02` };
    expect(addSpringTurf(now)).toBe(now);
  });

  it("adds the spring meetings to an older save, after its ids, once", () => {
    const up = addSpringTurf(old);
    const added = up.fixtures.filter(isSpringTurf);
    expect(added.length).toBe(gone.size);
    expect(up.races.length - old.races.length).toBe(world.races.length - old.races.length);
    expect(up.races.some((r) => r.name === "Rowley Classic Trial")).toBe(true);
    // Nothing that was there moves; the new ids come after the old.
    expect(up.fixtures.slice(0, old.fixtures.length)).toEqual(old.fixtures);
    expect(up.races.slice(0, old.races.length)).toEqual(old.races);
    expect(worldOrderingViolations(up)).toEqual([]);
    expect(WorldSchema.safeParse(up).success).toBe(true);
    expect(addSpringTurf(up)).toBe(up);
  });

  it("leaves a spring that is under a week away or gone by", () => {
    const late = { ...old, current_date: addDays(end, -3) };
    expect(addSpringTurf(late)).toBe(late);
  });
});
