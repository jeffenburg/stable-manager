import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { feeBand } from "../money/fees";
import { conservationGap } from "../money/money";
import { pendingRaces } from "../racing/instructions";
import { createRng } from "../rng";
import type { World } from "../schema";
import { dayOne } from "../start/dayone";
import { chooseFirstOwner, startingOwners } from "../start/owners";
import { registerPlayer } from "../start/player";
import { tickDay } from "../tick/day";
import { naive, runPending, sensible } from "./policies";

const silks = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
} as const;

function careerWorld(seed = "42"): World {
  const base = registerPlayer(startPlayerStable(generateWorld(seed)), {
    name: "Harness Trainer",
    stable_name: "Harness Lodge",
    region: "newmarket",
    silks,
  });
  const option = startingOwners(base, createRng(`${seed}/start`).fork("owners"))[0];
  if (!option) throw new Error("no owner");
  return dayOne(chooseFirstOwner(base, option), option.origin);
}

function ourEntries(world: World): number {
  return world.entries.filter(
    (e) => e.stable_id === world.player_stable_id && e.withdrawn_reason === null,
  ).length;
}

describe("policies", () => {
  it("naive enters every horse it can, and the days still balance", () => {
    let world = careerWorld();
    const rng = createRng("policy");
    for (let i = 0; i < 10; i++) {
      const acted = naive.act(world, rng.fork(`d${i}`));
      const before = acted;
      const tick = tickDay(acted);
      expect(conservationGap(before, tick.world, tick.flow)).toBe(0);
      world = runPending(tick.world);
      expect(pendingRaces(world)).toEqual([]);
    }
    expect(
      ourEntries(world) + world.runs.filter((r) => r.stable_id === world.player_stable_id).length,
    ).toBeGreaterThan(0);
    expect(naive.act(careerWorld(), createRng("policy").fork("d0"))).toEqual(
      naive.act(careerWorld(), createRng("policy").fork("d0")),
    );
  });

  it("sensible sets the fee to the going rate and a regime per horse, and enters only fit horses", () => {
    const world = careerWorld();
    const acted = sensible.act(world, createRng("s"));
    const stable = acted.stables.find((s) => s.id === acted.player_stable_id);
    if (!stable) throw new Error("no stable");
    const band = feeBand(stable.reputation);
    const going = Math.min(band.max, Math.max(band.min, Math.round(band.typical / 5) * 5));
    expect(stable.fee_per_day).toBe(going);
    for (const h of acted.horses.filter((x) => x.stable_id === acted.player_stable_id)) {
      const kind = h.state.regime?.kind ?? "routine";
      expect(h.state.fitness < 70 ? kind === "work" : kind === "routine").toBe(true);
      const entered = acted.entries.some((e) => e.horse_id === h.id && e.withdrawn_reason === null);
      if (entered) {
        expect(h.state.fitness).toBeGreaterThanOrEqual(65);
        expect(h.state.fatigue).toBeLessThanOrEqual(45);
      }
    }
    expect(sensible.act(world, createRng("s"))).toEqual(acted);
  });
});
