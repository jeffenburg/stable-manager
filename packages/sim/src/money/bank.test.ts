import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { createRng } from "../rng";
import type { World } from "../schema";
import { chooseFirstOwner, startingOwners } from "../start/owners";
import { registerPlayer } from "../start/player";
import { tickDay } from "../tick/day";
import { careerSummary, isGameOver, statementMonth, verdict } from "./bank";
import { MONEY } from "./money";

const silks = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
} as const;

function careerWorld(): World {
  // The vertical-slice world (1,500 horses): these tests tick seventy days, and the economy does not care how many yards there are.
  const base = registerPlayer(
    startPlayerStable(generateWorld("42", { horses: 1500, stables: 40 })),
    {
      name: "Mark Knight",
      stable_name: "Knight Lodge",
      region: "newmarket",
      silks,
    },
  );
  const option = startingOwners(base, createRng("o"))[0];
  if (!option) throw new Error("no owner");
  return chooseFirstOwner(base, option);
}

function tickTo(world: World, days: number): World {
  let w = world;
  for (let i = 0; i < days; i++) w = tickDay(w).world;
  return w;
}

describe("the bank", () => {
  it("writes a statement on the first with the month's lines and a verdict", () => {
    const world = tickTo(careerWorld(), 5); // 27 April → 2 May
    const statement = world.messages.find((m) => m.kind === "statement");
    expect(statement).toBeDefined();
    expect(statement?.subject).toBe("Statement: April 2026");
    expect(statement?.body).toContain("Income");
    expect(statement?.body).toContain("Costs");
    expect(statement?.body).toContain("overdraft limit");
    expect(statement?.body).toContain("— The bank");
    expect(world.player?.months_past_limit).toBe(0);
    expect(isGameOver(world)).toBe(false);
    expect(statementMonth("2026-01-01")).toBe("December 2025");
  });

  it("counts month-ends past the limit and ends the game at the third", () => {
    const start = careerWorld();
    const broke: World = {
      ...start,
      stables: start.stables.map((s) =>
        s.id === start.player_stable_id ? { ...s, balance: -(MONEY.playerOverdraft + 20000) } : s,
      ),
    };
    const afterOne = tickTo(broke, 5);
    expect(afterOne.player?.months_past_limit).toBe(1);
    expect(isGameOver(afterOne)).toBe(false);
    const afterTwo = tickTo(afterOne, 31);
    expect(afterTwo.player?.months_past_limit).toBe(2);
    expect(isGameOver(afterTwo)).toBe(false);
    const afterThree = tickTo(afterTwo, 30);
    expect(afterThree.player?.months_past_limit).toBe(3);
    expect(isGameOver(afterThree)).toBe(true);
    const over = afterThree.messages.find((m) => m.kind === "game_over");
    expect(over?.body).toContain("Three month-ends past the limit");
    expect(over?.body).toContain("the account closes at");
    const summary = careerSummary(afterThree);
    expect(summary.weeks).toBeGreaterThan(8);
    expect(summary.horses).toBe(2);
    // Deterministic: the same five days again land on the same world (the full 66 is too slow for the suite).
    expect(tickTo(broke, 5)).toEqual(afterOne);
    // Seventy-one days of ticking: 14 s alone, 40 s when every package's suite runs beside it.
  }, 120_000);

  it("the verdict reads the month", () => {
    expect(verdict(3000, 20000, 10000, 0)).toContain("good month");
    expect(verdict(-3000, 20000, 10000, 0)).toContain("Losing");
    expect(verdict(-500, -2000, 10000, 0)).toContain("deeper");
    expect(verdict(0, -12000, 10000, 1)).toContain("month 1 of 3");
    expect(verdict(0, -12000, 10000, 3)).toContain("called it");
  });
});
