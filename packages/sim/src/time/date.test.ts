import { describe, expect, it } from "vitest";
import {
  addDays,
  civilFromDays,
  daysBetween,
  daysFromCivil,
  isoWeekday,
  parseIsoDate,
  racingAge,
} from "./date";

describe("date arithmetic", () => {
  it("round-trips civil dates through day numbers", () => {
    for (const iso of ["1970-01-01", "2000-02-29", "2026-04-27", "2026-12-31", "2100-03-01"]) {
      const d = parseIsoDate(iso);
      expect(civilFromDays(daysFromCivil(d))).toEqual(d);
    }
    expect(daysFromCivil({ year: 1970, month: 1, day: 1 })).toBe(0);
  });

  it("adds days across month and year boundaries and leap days", () => {
    expect(addDays("2026-04-27", 7)).toBe("2026-05-04");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-05-04", -7)).toBe("2026-04-27");
  });

  it("knows weekdays", () => {
    expect(isoWeekday("1970-01-01")).toBe(4); // Thursday
    expect(isoWeekday("2026-01-01")).toBe(4); // Thursday
    expect(isoWeekday("2026-04-27")).toBe(1); // Monday, season start
    expect(isoWeekday("2026-06-20")).toBe(6); // Saturday
    expect(isoWeekday("2026-06-21")).toBe(7); // Sunday
  });

  it("measures distances", () => {
    expect(daysBetween("2026-04-27", "2026-08-16")).toBe(111);
    expect(daysBetween("2026-08-16", "2026-04-27")).toBe(-111);
  });

  it("racing age changes on 1 January", () => {
    expect(racingAge("2023-04-10", "2026-04-27")).toBe(3);
    expect(racingAge("2023-04-10", "2026-12-31")).toBe(3);
    expect(racingAge("2023-04-10", "2027-01-01")).toBe(4);
  });

  it("rejects malformed input", () => {
    expect(() => parseIsoDate("27/04/2026")).toThrow(RangeError);
  });
});
