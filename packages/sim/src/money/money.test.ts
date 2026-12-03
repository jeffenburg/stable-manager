import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { enterHorse, withdrawEntry } from "../racing/entries";
import { createRng } from "../rng";
import { chooseFirstOwner, startingOwners } from "../start/owners";
import { registerPlayer } from "../start/player";
import { tickDay } from "../tick/day";
import { addDays } from "../time/date";
import {
  conservationGap,
  emptyFlow,
  MONEY,
  monthEnd,
  overdraftFor,
  totalBalances,
  transportCost,
} from "./money";

const silks = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
} as const;

function careerWorld() {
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
  return { world: chooseFirstOwner(base, option), option };
}

describe("money", () => {
  it("the player starts with the §10 overdraft and one lad", () => {
    const { world } = careerWorld();
    const stable = world.stables.find((s) => s.id === world.player_stable_id);
    expect(stable?.overdraft_limit).toBe(MONEY.playerOverdraft);
    const staff = world.people.filter((p) => p.role === "staff" && p.stable_id === stable?.id);
    const roles = staff.map((p) => (p.role === "staff" ? p.attributes.staff_role : "")).sort();
    expect(roles).toEqual(["farrier", "head_lad", "vet"]);
    expect(overdraftFor(50)).toBe(40000);
  });

  it("month-end bills the yard and invoices the owner for the days since the start", () => {
    const { world: fresh, option } = careerWorld();
    // A rich, content owner never pays late; lateness has its own tests.
    const world = {
      ...fresh,
      people: fresh.people.map((p) =>
        p.role === "owner" && p.id === option.owner.id
          ? { ...p, relationship_to_player: 50, attributes: { ...p.attributes, wealth: 90 } }
          : p,
      ),
    };
    // The world starts on 27 April; the first month-end is 1 May: four days.
    const first = `${world.current_date.slice(0, 5)}05-01`;
    const flow = emptyFlow();
    const { world: after, lines } = monthEnd(world, first, flow);
    if (!lines) throw new Error("no lines");
    const stable = world.stables.find((s) => s.id === world.player_stable_id);
    if (!stable) throw new Error("no stable");
    const days = 4;
    expect(lines.fees_in).toBe(2 * days * option.fee_per_day);
    expect(lines.rent).toBe(stable.box_count * MONEY.rentPerBoxPerMonth);
    expect(lines.feed).toBe(2 * days * MONEY.feedPerHorsePerDay);
    expect(lines.routine).toBe(2 * MONEY.routinePerHorsePerMonth);
    expect(lines.wages).toBeGreaterThan(0);
    const rows = after.transactions.filter((t) => t.stable_id === stable.id);
    expect(rows.map((t) => t.category).sort()).toEqual(
      ["feed", "rent", "training_fee", "vet_farrier", "wages"].sort(),
    );
    const playerAfter = after.stables.find((s) => s.id === stable.id)?.balance ?? 0;
    expect(playerAfter).toBeCloseTo(
      stable.balance + lines.fees_in - lines.rent - lines.wages - lines.feed - lines.routine,
      2,
    );
    expect(conservationGap(world, after, flow)).toBe(0);
    // AI stables move too, without rows.
    expect(after.transactions.every((t) => t.stable_id === stable.id)).toBe(true);
    expect(totalBalances(after)).not.toBe(totalBalances(world));
  });

  it("every tick balances: the change in balances is the flow in less the flow out", () => {
    let { world } = careerWorld();
    let sawMonthEnd = false;
    let sawRaceMoney = false;
    // A fortnight covers the first month-end (1 May) and the first race days; the econ harness
    // asserts the same on every tick of whole seasons.
    for (let i = 0; i < 14; i++) {
      const before = world;
      const tick = tickDay(world);
      expect(conservationGap(before, tick.world, tick.flow)).toBe(0);
      const money = tick.events.find((e) => e.type === "money");
      if (money?.type === "money" && money.month_end) sawMonthEnd = true;
      // Race days move money in from prize funds even when none of ours run.
      if (tick.events.some((e) => e.type === "race_run") && tick.flow.in > 0) sawRaceMoney = true;
      world = tick.world;
    }
    expect(sawMonthEnd).toBe(true);
    expect(sawRaceMoney).toBe(true);
    const prizeRows = world.transactions.filter((t) => t.category === "prize_money");
    for (const row of prizeRows) expect(row.amount).toBeGreaterThan(0);
    expect(tickDay(careerWorld().world)).toEqual(tickDay(careerWorld().world));
  });

  it("withdrawing a declared runner costs the penalty; before declaration it is free", () => {
    const { world } = careerWorld();
    const mine = world.horses.filter((h) => h.stable_id === world.player_stable_id);
    let entered: ReturnType<typeof enterHorse> | null = null;
    for (const horse of mine) {
      for (const race of world.races) {
        const r = enterHorse(world, horse.id, race.id);
        if (r.ok) {
          entered = r;
          break;
        }
      }
      if (entered) break;
    }
    if (!entered?.ok) throw new Error("nothing to enter");
    const free = withdrawEntry(entered.world, entered.entry.id);
    if (!free.ok) throw new Error(free.reason);
    expect(free.world.transactions.some((t) => t.category === "penalty")).toBe(false);
    const declared = {
      ...entered.world,
      entries: entered.world.entries.map((e) =>
        e.id === entered?.entry.id ? { ...e, declared: true } : e,
      ),
    };
    const late = withdrawEntry(declared, entered.entry.id);
    if (!late.ok) throw new Error(late.reason);
    const penalty = late.world.transactions.find((t) => t.category === "penalty");
    expect(penalty?.amount).toBe(-MONEY.lateWithdrawalPenalty);
  });

  it("transport follows the road to the track", () => {
    const { world } = careerWorld();
    const stable = world.stables.find((s) => s.id === world.player_stable_id);
    if (!stable) throw new Error("no stable");
    const costs = world.tracks.map((t) => transportCost(stable, t));
    expect(Math.min(...costs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...costs)).toBeGreaterThan(Math.min(...costs));
    const date = addDays(world.current_date, 1);
    expect(date.length).toBe(10);
  });
});
