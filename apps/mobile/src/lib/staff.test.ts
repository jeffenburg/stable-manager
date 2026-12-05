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
