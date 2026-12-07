import { choosePlayerStable, generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  activeFilterCount,
  conditionsLine,
  DEFAULT_FILTERS,
  distancesIn,
  filterRaces,
  groupByDate,
  monthsIn,
  prizeBreakdown,
  raceTitle,
  shortTrackName,
  shownMonth,
  tracksIn,
  upcomingRaces,
} from "./races";

const world = generateWorld("42");
const player = choosePlayerStable(world);
const horses = world.horses.filter((h) => h.stable_id === player.id);
const all = upcomingRaces(world, world.current_date, horses);

describe("upcomingRaces", () => {
  it("includes every race from the current date, sorted by date then off time", () => {
    expect(all).toHaveLength(world.races.length);
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1];
      const b = all[i];
      if (!a || !b) throw new Error("index");
      expect(a.date <= b.date).toBe(true);
      if (a.date === b.date) expect(a.race.off_time <= b.race.off_time).toBe(true);
    }
  });

  it("drops races before the date and counts eligible horses", () => {
    const later = upcomingRaces(world, "2026-07-01", horses);
    expect(later.length).toBeLessThan(all.length);
    expect(later.every((r) => r.date >= "2026-07-01")).toBe(true);
    expect(all.some((r) => r.eligible > 0)).toBe(true);
    expect(all.every((r) => r.eligible <= horses.length)).toBe(true);
  });
});

describe("filters and grouping", () => {
  it("filters by distance band, class band and track", () => {
    const sprints = filterRaces(all, { ...DEFAULT_FILTERS, distance: "sprint" });
    expect(sprints.length).toBeGreaterThan(0);
    expect(sprints.every((r) => r.race.distance_f >= 5 && r.race.distance_f < 7)).toBe(true);
    const top = filterRaces(all, { ...DEFAULT_FILTERS, classBand: "top" });
    expect(top.every((r) => r.race.class <= 2)).toBe(true);
    const track = tracksIn(all)[0];
    if (!track) throw new Error("fixture");
    const one = filterRaces(all, { ...DEFAULT_FILTERS, trackId: track.id });
    expect(one.length).toBeGreaterThan(0);
    expect(one.every((r) => r.track.id === track.id)).toBe(true);
    expect(filterRaces(all, DEFAULT_FILTERS)).toHaveLength(all.length);
  });

  it("groups races by date, then by meeting, without losing any", () => {
    const groups = groupByDate(all, world);
    const total = groups.reduce(
      (n, g) => n + g.meetings.reduce((m, mt) => m + mt.races.length, 0),
      0,
    );
    expect(total).toBe(all.length);
    expect(new Set(groups.map((g) => g.date)).size).toBe(groups.length);
    for (const g of groups) {
      expect(new Set(g.meetings.map((m) => m.track.id)).size).toBe(g.meetings.length);
      for (const m of g.meetings)
        expect(m.races.every((r) => r.track.id === m.track.id)).toBe(true);
    }
    expect(groups.some((g) => g.meetings.length > 1)).toBe(true);
  });

  it("can narrow to the races one horse could run in", () => {
    const withOne = all.find((r) => r.eligibleIds.length > 0);
    if (!withOne) throw new Error("no eligible race");
    const horseId = withOne.eligibleIds[0] as string;
    const mine = filterRaces(all, { ...DEFAULT_FILTERS, horseId });
    expect(mine.length).toBe(all.filter((r) => r.eligibleIds.includes(horseId)).length);
    expect(mine.every((r) => r.eligibleIds.includes(horseId))).toBe(true);
    expect(mine.length).toBeLessThanOrEqual(all.length);
    expect(filterRaces(all, { ...DEFAULT_FILTERS, horseId: "horse_none" })).toHaveLength(0);
  });

  it("knows which races still take an entry and can filter to them", () => {
    expect(all.some((r) => r.open)).toBe(true);
    expect(all.some((r) => !r.open)).toBe(true);
    const open = filterRaces(all, { ...DEFAULT_FILTERS, openOnly: true });
    expect(open.every((r) => r.open)).toBe(true);
    expect(open.length).toBeLessThan(all.length);
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, openOnly: true, distance: "mile" })).toBe(2);
  });

  it("lists the 28 tracks", () => {
    expect(tracksIn(all)).toHaveLength(28);
  });
});

describe("labels", () => {
  it("shortens track names and titles", () => {
    expect(shortTrackName("Newmarket (Rowley Mile)")).toBe("Newmarket (Rowley)");
    expect(shortTrackName("Kempton Park (AW)")).toBe("Kempton (AW)");
    expect(shortTrackName("Chester")).toBe("Chester");
    const hcp = all.find((r) => r.race.race_type === "handicap" && !r.race.pattern_level);
    const pattern = all.find((r) => r.race.pattern_level !== null);
    if (!hcp || !pattern) throw new Error("fixture");
    expect(raceTitle(hcp.race)).toMatch(/^Class \d (Fillies' )?(Nursery )?Handicap$/);
    expect(raceTitle(pattern.race)).toBe(pattern.race.name);
    expect(conditionsLine(hcp.race)).toMatch(/^\d+–\d+ · /);
  });

  it("splits the prize fund by the distribution", () => {
    const b = prizeBreakdown(12500, [0.6, 0.2, 0.1, 0.05, 0.03, 0.02]);
    expect(b[0]).toEqual({ place: "1st", amount: 7500 });
    expect(b[5]).toEqual({ place: "6th", amount: 250 });
  });
});

describe("exact filters", () => {
  it("narrows to one distance, one race type group, one age and one meeting", () => {
    const distances = distancesIn(all);
    expect(distances.length).toBeGreaterThan(3);
    const d = distances[1] ?? 6;
    const exact = filterRaces(all, { ...DEFAULT_FILTERS, exactDistance: d });
    expect(exact.length).toBeGreaterThan(0);
    expect(exact.every((r) => r.race.distance_f === d)).toBe(true);
    const handicaps = filterRaces(all, { ...DEFAULT_FILTERS, raceType: "handicap" });
    expect(handicaps.every((r) => r.race.race_type === "handicap")).toBe(true);
    const pattern = filterRaces(all, { ...DEFAULT_FILTERS, raceType: "pattern" });
    expect(
      pattern.every((r) => r.race.race_type === "listed" || r.race.race_type === "group"),
    ).toBe(true);
    const twos = filterRaces(all, { ...DEFAULT_FILTERS, age: "2yo" });
    expect(twos.every((r) => r.race.conditions.age === "2yo")).toBe(true);
    const fixture = all[0]?.race.fixture_id ?? "";
    const meeting = filterRaces(all, { ...DEFAULT_FILTERS, fixtureId: fixture });
    expect(meeting.length).toBeGreaterThan(0);
    expect(meeting.every((r) => r.race.fixture_id === fixture)).toBe(true);
    expect(
      activeFilterCount({
        ...DEFAULT_FILTERS,
        exactDistance: d,
        raceType: "handicap",
        age: "2yo",
        fixtureId: fixture,
      }),
    ).toBe(4);
  });
});

describe("the finder's months", () => {
  const groups = groupByDate(all, world);
  const months = monthsIn(groups);

  it("lists each month the races cover once, in order", () => {
    expect(months.length).toBeGreaterThan(1);
    expect(months).toEqual([...new Set(groups.map((g) => g.date.slice(0, 7)))].sort());
    expect(months[0]).toBe(groups[0]?.date.slice(0, 7));
  });

  it("shows the chosen month while it has races, else the first", () => {
    const second = months[1] ?? null;
    expect(shownMonth(months, second)).toBe(second);
    expect(shownMonth(months, null)).toBe(months[0]);
    expect(shownMonth(months, "1999-01")).toBe(months[0]);
    expect(shownMonth([], "2026-11")).toBeNull();
  });
});

describe("an injured horse in the race finder (7 Dec 2026)", () => {
  it("lists the same races as when it is sound", () => {
    const h = horses[0];
    if (!h) throw new Error("no horse");
    const knock = {
      type: "knock" as const,
      name: "a kick in the paddock",
      severity: 1,
      started: world.current_date,
      days_out: 20,
      recurrence_risk: 0.1,
      permanent_effects: {},
    };
    const hurt = { ...h, status: "injured" as const, state: { ...h.state, injuries: [knock] } };
    const ids = (hs: typeof horses) =>
      upcomingRaces(world, world.current_date, hs)
        .filter((x) => x.eligibleIds.includes(h.id))
        .map((x) => x.race.id);
    expect(ids([hurt]).length).toBeGreaterThan(0);
    expect(ids([hurt])).toEqual(ids([h]));
  });
});
