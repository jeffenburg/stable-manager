import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { Race, Run, World } from "../schema";
import { tickDay } from "../tick/day";
import {
  applyResultReputation,
  REPUTATION,
  reputationWeek,
  valueGrowth,
  winReputation,
} from "./reputation";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };

const g1 = start.races.find((r) => r.pattern_level === "group1") as Race;
const plain = start.races.find((r) => r.race_type === "handicap" && r.class === 5) as Race;
const horses = start.horses.slice(0, 3);
const run = (race: Race, i: number, position: number): Run => ({
  id: `run_00000${i + 1}`,
  race_id: race.id,
  horse_id: horses[i]?.id ?? "x",
  stable_id: horses[i]?.stable_id ?? "x",
  jockey_person: "person_000001",
  date: start.current_date,
  track_id: race.track_id,
  course_id: race.course_id,
  distance_f: race.distance_f,
  going: 4,
  surface: "turf",
  class: race.class,
  race_type: race.race_type,
  pattern_level: race.pattern_level,
  position,
  runners: 10,
  lengths_behind: position === 1 ? 0 : position,
  weight_lb: 126,
  phrase: "",
  fatigue_added: 20,
  fitness_change: 0,
  staff_note: null,
  stewards_flag: false,
});

describe("reputation and value from results", () => {
  it("values a win by the level of the race", () => {
    expect(winReputation(g1)).toBe(REPUTATION.win.group1);
    expect(winReputation(plain)).toBe(REPUTATION.otherWin);
    expect(valueGrowth(g1, 1)).toBe(REPUTATION.value.pattern.group1);
    expect(valueGrowth(g1, 3)).toBe(REPUTATION.value.patternPlace);
    expect(valueGrowth(g1, 6)).toBe(0);
    expect(valueGrowth(plain, 1)).toBe(REPUTATION.value.otherWin);
    expect(valueGrowth(plain, 2)).toBe(0);
  });

  it("a Group 1 win lifts the yard's reputation and the horse's value; a place lifts a share; nothing for the rest", () => {
    const runs = [run(g1, 0, 1), run(g1, 1, 2), run(g1, 2, 7)];
    const w = applyResultReputation(start, g1, runs);
    const rep = (world: World, stableId: string) =>
      world.stables.find((s) => s.id === stableId)?.reputation ?? 0;
    const value = (world: World, horseId: string) =>
      world.horses.find((h) => h.id === horseId)?.value ?? 0;
    const winnerStable = horses[0]?.stable_id as string;
    const secondStable = horses[1]?.stable_id as string;
    const expectedWinner =
      REPUTATION.win.group1 +
      (secondStable === winnerStable ? REPUTATION.win.group1 * REPUTATION.placeShare : 0);
    expect(rep(w, winnerStable) - rep(start, winnerStable)).toBeCloseTo(
      Math.min(expectedWinner, 100 - rep(start, winnerStable)),
      1,
    );
    expect(value(w, horses[0]?.id as string)).toBeCloseTo(
      Math.round((value(start, horses[0]?.id as string) * 1.6) / 100) * 100,
      0,
    );
    expect(value(w, horses[1]?.id as string)).toBeGreaterThan(
      value(start, horses[1]?.id as string),
    );
    expect(value(w, horses[2]?.id as string)).toBe(value(start, horses[2]?.id as string));
    expect(applyResultReputation(start, g1, runs)).toEqual(w);
    // A class 5 handicap win: a tenth of a point and five per cent.
    const w2 = applyResultReputation(start, plain, [run(plain, 0, 1)]);
    expect(rep(w2, winnerStable) - rep(start, winnerStable)).toBeCloseTo(REPUTATION.otherWin, 5);
    expect(applyResultReputation(start, plain, [run(plain, 0, 5)])).toEqual(start);
  });

  it("reputation drifts toward the middle a little each week, and the tick applies it on Mondays", () => {
    const high: World = {
      ...start,
      stables: start.stables.map((s, i) =>
        i === 0 ? { ...s, reputation: 90 } : i === 1 ? { ...s, reputation: 10 } : s,
      ),
    };
    const w = reputationWeek(high);
    expect(w.stables[0]?.reputation).toBeCloseTo(90 - 40 * REPUTATION.weeklyDrift, 1);
    expect(w.stables[1]?.reputation).toBeCloseTo(10 + 40 * REPUTATION.weeklyDrift, 1);
    let x = start;
    let seen = false;
    for (let i = 0; i < 8; i++) {
      const t = tickDay(x);
      if (t.events.some((e) => e.type === "development")) seen = true;
      x = t.world;
    }
    expect(seen).toBe(true);
    for (const s of x.stables) {
      expect(s.reputation).toBeGreaterThanOrEqual(1);
      expect(s.reputation).toBeLessThanOrEqual(100);
    }
  });
});
