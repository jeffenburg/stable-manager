import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { conservationGap, emptyFlow, totalBalances } from "../money/money";
import { createRng } from "../rng";
import type { Horse, Stable, World } from "../schema";
import { tickDay } from "../tick/day";
import { addDays } from "../time/date";
import { simulateRace } from "./engine";
import { syntheticField } from "./field";
import { claimAfterRace, MARKET, marketWeek, trainersTable, yardMedianMark } from "./market";

const generated = generateWorld("42", { horses: 1500, stables: 40 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };

describe("the weekly market", () => {
  it("lists horses that no longer suit a yard, sells some to yards with room, and keeps the money inside the world", () => {
    const flow = emptyFlow();
    const before = totalBalances(start);
    const { world: w, event } = marketWeek(start, start.current_date, createRng("m"), flow);
    expect(event.listed).toBeGreaterThan(0);
    expect(event.sold).toBeGreaterThanOrEqual(0);
    expect(event.sold).toBeLessThanOrEqual(
      event.listed + start.horses.filter((h) => h.status === "for_sale").length,
    );
    // Internal money: balances net to nothing and nothing crossed the world's edge.
    expect(flow.in).toBe(0);
    expect(flow.out).toBe(0);
    expect(conservationGap(start, w, flow)).toBe(0);
    expect(totalBalances(w)).toBeCloseTo(before, 2);
    // Listed horses are for sale with a listing date; sold ones changed yard and owner.
    const listed = w.horses.filter(
      (h) => h.status === "for_sale" && h.state.listed_at === start.current_date,
    );
    expect(listed.length).toBe(event.listed - event.sold + listed.filter((_h) => false).length);
    const moved = w.horses.filter((h, i) => h.stable_id !== start.horses[i]?.stable_id);
    expect(moved.length).toBe(event.sold);
    for (const h of moved) {
      const to = w.stables.find((s) => s.id === h.stable_id) as Stable;
      expect(h.owner_id).toBe(to.trainer_person);
      expect(h.status).toBe("in_training");
    }
    // Never the player's horses, and never over a yard's boxes.
    for (const h of w.horses.filter((x) => x.stable_id === playerId)) {
      expect(h.status).toBe(start.horses.find((x) => x.id === h.id)?.status);
    }
    for (const s of w.stables) {
      const n = w.horses.filter((h) => h.stable_id === s.id && h.status !== "retired").length;
      const was = start.horses.filter((h) => h.stable_id === s.id && h.status !== "retired").length;
      if (n > was) expect(n).toBeLessThanOrEqual(s.box_count);
    }
    expect(marketWeek(start, start.current_date, createRng("m")).world).toEqual(w);
  });

  it("puts a stale listing back into training after eight weeks", () => {
    const horse = start.horses.find(
      (h) => h.stable_id !== playerId && h.status === "in_training",
    ) as Horse;
    const listedAt = addDays(start.current_date, -MARKET.delistAfterDays);
    const w0: World = {
      ...start,
      horses: start.horses.map((h) =>
        h.id === horse.id
          ? {
              ...h,
              status: "for_sale",
              value: 10_000_000,
              state: { ...h.state, listed_at: listedAt },
            }
          : h,
      ),
    };
    const { world: w } = marketWeek(w0, start.current_date, createRng("m"));
    const after = w.horses.find((h) => h.id === horse.id) as Horse;
    expect(after.status).toBe("in_training");
    expect(after.state.listed_at).toBeUndefined();
  });

  it("the median of a yard's marks", () => {
    const mine = start.horses.filter((h) => h.stable_id === playerId);
    const m = yardMedianMark(mine);
    expect(m).toBeGreaterThan(30);
    expect(m).toBeLessThan(120);
    expect(yardMedianMark([])).toBe(60);
  });
});

describe("claiming", () => {
  const race = start.races.find(
    (r) => r.race_type === "claimer" && (r.conditions.claiming_price ?? 0) > 0,
  );
  if (!race) throw new Error("no claimer");
  const setup = syntheticField(start, race, createRng("claim"), { size: 10, going: 4 });
  if (!setup) throw new Error("field");
  const log = simulateRace(setup, "claim");

  it("moves a worthwhile runner to an interested yard at the claiming price, deterministically", () => {
    // Make every runner clearly worth the price, so some yard wants one.
    const w0: World = {
      ...start,
      horses: start.horses.map((h) =>
        log.runners.includes(h.id) ? { ...h, value: (race.conditions.claiming_price ?? 0) * 3 } : h,
      ),
    };
    const flow = emptyFlow();
    const {
      world: w,
      claimed,
      messages,
    } = claimAfterRace(w0, race, log, start.current_date, createRng("c"), flow);
    expect(claimed).toBeGreaterThan(0);
    expect(conservationGap(w0, w, flow)).toBe(0);
    const moved = w.horses.filter((h, i) => h.stable_id !== w0.horses[i]?.stable_id);
    expect(moved.length).toBe(claimed);
    // One runner alone: the claimant pays the price and the horse's yard receives it.
    const first = log.runners[0] as string;
    const solo = { ...log, runners: [first] };
    const one = claimAfterRace(w0, race, solo, start.current_date, createRng("c"));
    if (one.claimed === 1) {
      const horse = one.world.horses.find((h) => h.id === first) as Horse;
      const seller = w0.horses.find((h) => h.id === first)?.stable_id as string;
      const to = one.world.stables.find((s) => s.id === horse.stable_id) as Stable;
      const toBefore = w0.stables.find((s) => s.id === horse.stable_id) as Stable;
      const fromAfter = one.world.stables.find((s) => s.id === seller) as Stable;
      const fromBefore = w0.stables.find((s) => s.id === seller) as Stable;
      expect(toBefore.balance - to.balance).toBe(race.conditions.claiming_price);
      expect(fromAfter.balance - fromBefore.balance).toBe(race.conditions.claiming_price);
    }
    // The player hears only about their own.
    const ours = moved.filter((h) => w0.horses.find((x) => x.id === h.id)?.stable_id === playerId);
    expect(messages.length).toBe(ours.length);
    expect(claimAfterRace(w0, race, log, start.current_date, createRng("c")).world).toEqual(w);
  });

  it("claims nothing from a race that is not a claimer, or a horse not worth the price", () => {
    const plain = start.races.find((r) => r.race_type === "handicap") as typeof race;
    expect(claimAfterRace(start, plain, log, start.current_date, createRng("c")).claimed).toBe(0);
    const cheap: World = {
      ...start,
      horses: start.horses.map((h) => (log.runners.includes(h.id) ? { ...h, value: 1 } : h)),
    };
    expect(claimAfterRace(cheap, race, log, start.current_date, createRng("c")).claimed).toBe(0);
  });
});

describe("the trainers' championship", () => {
  it("ranks yards by prize money won this season, with the player's row in the table", () => {
    let w = start;
    for (let i = 0; i < 9; i++) w = tickDay(w).world;
    const season = w.current_date.slice(0, 4);
    const table = trainersTable(w, season);
    expect(table).toHaveLength(w.stables.length);
    for (let i = 1; i < table.length; i++) {
      expect((table[i - 1] as { prize: number }).prize).toBeGreaterThanOrEqual(
        (table[i] as { prize: number }).prize,
      );
    }
    const top = table[0];
    if (!top) throw new Error("table");
    expect(top.prize).toBeGreaterThan(0);
    expect(top.runs).toBeGreaterThanOrEqual(top.wins);
    expect(table.some((r) => r.is_player)).toBe(true);
    expect(trainersTable(w, "1999")).toEqual(
      w.stables
        .map((s) => ({
          stable_id: s.id,
          name: s.name,
          runs: 0,
          wins: 0,
          places: 0,
          prize: 0,
          is_player: s.id === playerId,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
  });
});
