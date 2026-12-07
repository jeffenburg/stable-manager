import { TURF_WEEKS, type World, weekMonday } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { turfCountdown, turfCountdownLine } from "./format";

const at = (date: string) => ({ current_date: date }) as World;

describe("the winter's countdown to the turf (5 Dec 2026)", () => {
  it("counts down in the winter to the next turf start, and is quiet while the turf is on", () => {
    expect(turfCountdown(at("2026-07-01"))).toBeNull();
    const dec = turfCountdown(at("2026-12-01"));
    expect(dec?.start).toBe(weekMonday(2027, TURF_WEEKS.first));
    // About four months to the end of March (the turf start since 7 Dec 2026).
    expect(dec?.days).toBeGreaterThan(100);
    const feb = turfCountdown(at("2027-02-01"));
    expect(feb?.start).toBe(weekMonday(2027, TURF_WEEKS.first));
    expect(turfCountdownLine({ days: 126 })).toBe("Turf season · 18 weeks");
    expect(turfCountdownLine({ days: 8 })).toBe("Turf season · next week");
    expect(turfCountdownLine({ days: 3 })).toBe("Turf season · 3 days");
  });
});
