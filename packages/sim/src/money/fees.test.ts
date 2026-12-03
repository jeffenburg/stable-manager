import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { createRng } from "../rng";
import type { Owner, World } from "../schema";
import { chooseFirstOwner, startingOwners } from "../start/owners";
import { registerPlayer } from "../start/player";
import { FEE, feeBand, feeDrift, feeWords, setFee } from "./fees";
import { emptyFlow, monthEnd } from "./money";
import { monthToDate, overdraftLine, statementsOf } from "./report";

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
  const base = registerPlayer(startPlayerStable(generateWorld("42")), {
    name: "Mark Knight",
    stable_name: "Knight Lodge",
    region: "newmarket",
    silks,
  });
  const option = startingOwners(base, createRng("o"))[0];
  if (!option) throw new Error("no owner");
  return chooseFirstOwner(base, option);
}

describe("the fee", () => {
  it("has a band from reputation and clamps to it in steps", () => {
    const band = feeBand(40);
    expect(band.typical).toBe(55);
    expect(band.min).toBe(45);
    expect(band.max).toBe(75);
    expect(feeBand(0).min).toBe(FEE.floor);
    expect(feeBand(100).max).toBe(105);
    expect(feeBand(200).max).toBe(FEE.ceiling);
    const world = careerWorld();
    const stable = world.stables.find((s) => s.id === world.player_stable_id);
    if (!stable) throw new Error("no stable");
    const b = feeBand(stable.reputation);
    expect(setFee(world, b.max + 50).stables.find((s) => s.id === stable.id)?.fee_per_day).toBe(
      b.max,
    );
    expect(setFee(world, 1).stables.find((s) => s.id === stable.id)?.fee_per_day).toBe(b.min);
    const stepped = Math.min(
      b.max,
      Math.max(b.min, Math.round((b.typical + 2) / FEE.step) * FEE.step),
    );
    expect(setFee(world, b.typical + 2).stables.find((s) => s.id === stable.id)?.fee_per_day).toBe(
      stepped,
    );
    // Setting a fee the yard already has is a no-op (the generated fee may not sit on a £5 step).
    const at = setFee(world, stepped);
    expect(setFee(at, stepped)).toBe(at);
  });

  it("drifts owners' goodwill by where the fee sits, every month-end", () => {
    expect(feeDrift(60, 60)).toBe(0);
    expect(feeDrift(70, 60)).toBe(2 * FEE.driftAbovePer5);
    expect(feeDrift(50, 60)).toBe(2 * FEE.driftBelowPer5);
    expect(feeWords(80, feeBand(40))).toContain("Well above");
    expect(feeWords(55, feeBand(40))).toContain("going rate");
    const world = careerWorld();
    const stable = world.stables.find((s) => s.id === world.player_stable_id);
    if (!stable) throw new Error("no stable");
    const dear = setFee(world, feeBand(stable.reputation).max);
    const first = `${world.current_date.slice(0, 5)}05-01`;
    // The owner of a horse in the yard (the yard's original owners kept its id but lost their horses).
    const owner = (w: World) => {
      const horse = w.horses.find((h) => h.stable_id === w.player_stable_id);
      return w.people.find((p): p is Owner => p.role === "owner" && p.id === horse?.owner_id);
    };
    const before = owner(world)?.relationship_to_player ?? 0;
    const after = owner(monthEnd(dear, first, emptyFlow()).world)?.relationship_to_player ?? 0;
    expect(after).toBeLessThan(before);
  });

  it("the month to date and the overdraft line read the ledger", () => {
    const world = careerWorld();
    const empty = monthToDate(world);
    expect(empty.net).toBe(0);
    expect(empty.income).toEqual([]);
    const first = `${world.current_date.slice(0, 5)}05-01`;
    const closed = monthEnd(world, first, emptyFlow()).world;
    const pnl = monthToDate({ ...closed, current_date: first }, first);
    expect(pnl.month).toBe(first.slice(0, 7));
    expect(pnl.costs.map((l) => l.label)).toContain("Rent");
    expect(pnl.costs_total).toBeGreaterThan(0);
    expect(pnl.net).toBe(pnl.income_total - pnl.costs_total);
    expect(statementsOf(closed)).toEqual([]);
    const line = overdraftLine(world);
    expect(line?.limit).toBe(10000);
    expect(line?.headroom).toBe(Math.round((line?.balance ?? 0) + 10000));
  });
});
