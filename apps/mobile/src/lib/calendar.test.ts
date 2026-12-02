import { choosePlayerStable, enterHorse, generateWorld, type World } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { calendarData, daysInMonth, entriesOn, monthGrid, monthOf, shiftMonth } from "./calendar";

const generated = generateWorld("42");
const player = choosePlayerStable(generated);
const start: World = { ...generated, player_stable_id: player.id };

describe("month grid", () => {
  it("knows the months and starts weeks on Monday", () => {
    expect(daysInMonth({ year: 2026, month: 4 })).toBe(30);
    expect(daysInMonth({ year: 2026, month: 2 })).toBe(28);
    expect(daysInMonth({ year: 2028, month: 2 })).toBe(29);
    const april = monthGrid({ year: 2026, month: 4 });
    // 1 April 2026 is a Wednesday: two blanks first.
    expect(april[0]?.slice(0, 3)).toEqual([null, null, "2026-04-01"]);
    expect(april.every((w) => w.length === 7)).toBe(true);
    expect(april.flat().filter((d) => d !== null)).toHaveLength(30);
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthOf("2026-04-27")).toEqual({ year: 2026, month: 4 });
  });
});

describe("calendar data", () => {
  it("counts our entries by day and knows the racing days", () => {
    const horse = start.horses.find((h) => h.stable_id === player.id);
    if (!horse) throw new Error("horse");
    const fixtures = new Map(start.fixtures.map((f) => [f.id, f.date]));
    const race = [...start.races]
      .sort((a, b) =>
        (fixtures.get(a.fixture_id) ?? "").localeCompare(fixtures.get(b.fixture_id) ?? ""),
      )
      .find((r) => enterHorse(start, horse.id, r.id).ok);
    if (!race) throw new Error("race");
    const res = enterHorse(start, horse.id, race.id);
    if (!res.ok) throw new Error(res.reason);
    const data = calendarData(res.world);
    const day = fixtures.get(race.fixture_id) ?? "";
    expect(entriesOn(data, day)).toBe(1);
    expect(entriesOn(data, "2026-04-27")).toBe(0);
    expect(data.racingDays.has(day)).toBe(true);
    expect(data.racingDays.size).toBeGreaterThan(50);
  });
});
