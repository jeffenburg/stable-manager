import { choosePlayerStable, generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  conditionsLine,
  DEFAULT_FILTERS,
  filterRaces,
  groupByDate,
  prizeBreakdown,
  raceTitle,
  shortTrackName,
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

  it("groups consecutive races by date without losing any", () => {
    const groups = groupByDate(all);
    expect(groups.reduce((n, g) => n + g.races.length, 0)).toBe(all.length);
    expect(new Set(groups.map((g) => g.date)).size).toBe(groups.length);
  });

  it("lists the twelve tracks", () => {
    expect(tracksIn(all)).toHaveLength(12);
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
    expect(raceTitle(hcp.race)).toMatch(/^Class \d Handicap$/);
    expect(raceTitle(pattern.race)).toBe(pattern.race.name);
    expect(conditionsLine(hcp.race)).toMatch(/^\d+–\d+ · /);
  });

  it("splits the prize fund by the distribution", () => {
    const b = prizeBreakdown(12500, [0.6, 0.2, 0.1, 0.05, 0.03, 0.02]);
    expect(b[0]).toEqual({ place: "1st", amount: 7500 });
    expect(b[5]).toEqual({ place: "6th", amount: 250 });
  });
});
