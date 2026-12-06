import { generateWorld, startPlayerStable } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { yardHand, yardHandLine } from "./staff";

describe("who does the assistant's job", () => {
  it("is the head lad, standing in, in a new yard", () => {
    const g = generateWorld("42");
    const w = startPlayerStable(g);
    const hand = yardHand(w);
    expect(hand?.standingIn).toBe(true);
    expect(hand?.role).toBe("head lad");
    expect(yardHandLine(hand as NonNullable<typeof hand>)).toMatch(/head lad, standing in/);
  });
});

describe("the staff page's rows (5 Dec 2026)", () => {
  it("lists the yard's people with role, age, wage and morale", async () => {
    const { staffRows, offerWages, formatMonthYear } = await import("./staff");
    const w = startPlayerStable(generateWorld("42"));
    const rows = staffRows(w);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]?.subtitle).toMatch(/a month/);
    expect(rows[0]?.morale).toMatch(/d/);
    expect(offerWages(3200)).toEqual([2900, 3200, 3500, 3850]);
    expect(formatMonthYear("2027-12-31")).toBe("Dec 2027");
  });
});
