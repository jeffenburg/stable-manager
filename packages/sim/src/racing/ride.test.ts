import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import { RACE_EVENT, type RaceSetup, type RunnerSetup } from "../schema";
import { errorFactor, rideLb, rollRideErrors, simulateRace } from "./engine";
import { syntheticField } from "./field";

const world = generateWorld("42");
const race =
  world.races.find((r) => r.distance_f === 8 && r.pattern_level === null) ?? world.races[0];
if (!race) throw new Error("no race");
const field = syntheticField(world, race, createRng("ride"), { size: 10 }) as RaceSetup;

/** A rider with every skill at one value. */
function at(r: RunnerSetup, v: number): RunnerSetup {
  const j = r.jockey;
  return {
    ...r,
    jockey: {
      ...j,
      pace_judgement: v,
      strength: v,
      tactics: v,
      timing: v,
      starts: v,
      big_race_temperament: v,
      horse_handling: v,
      green_horses: v,
    },
  };
}

function withRuns(r: RunnerSetup, runs: number): RunnerSetup {
  return {
    ...r,
    state: {
      ...r.state,
      handicap_marks: r.state.handicap_marks.map((m) => ({ ...m, runs_count: runs })),
    },
  };
}

const errorRate = (setup: RaceSetup, r: RunnerSetup, n = 4000) => {
  let errs = 0;
  for (let i = 0; i < n; i++) {
    const e = rollRideErrors(r, setup, createRng(`e:${i}`));
    if (e.pace || e.kick || e.settle || e.wide || e.green > 0) errs++;
  }
  return errs / n;
};

describe("how the ride matters (DESIGN.md §8, brief 6.8, 5 Dec 2026)", () => {
  it("a better rider is worth more and errs less", () => {
    expect(errorFactor(50)).toBe(1);
    expect(errorFactor(85)).toBeLessThan(0.15);
    expect(errorFactor(30)).toBeGreaterThan(1.8);
    const r = withRuns(field.runners[0] as RunnerSetup, 10);
    expect(rideLb(at(r, 88).jockey, 8)).toBeGreaterThan(rideLb(at(r, 73).jockey, 8));
    expect(rideLb(at(r, 50).jockey, 8)).toBe(0);
    expect(rideLb(at(r, 32).jockey, 8)).toBeLessThan(-1);
    expect(errorRate(field, at(r, 88))).toBeLessThan(0.05);
    expect(errorRate(field, at(r, 32))).toBeGreaterThan(0.12);
    // The same roll from the same seed.
    expect(rollRideErrors(r, field, createRng("x"))).toEqual(
      rollRideErrors(r, field, createRng("x")),
    );
  });

  it("nerves: a big race makes a nervy rider err more, a cool one no more", () => {
    const big: RaceSetup = { ...field, race: { ...field.race, pattern_level: "group1" } };
    const r = withRuns(field.runners[0] as RunnerSetup, 10);
    const nervy = { ...at(r, 50), jockey: { ...at(r, 50).jockey, big_race_temperament: 20 } };
    expect(errorRate(big, nervy)).toBeGreaterThan(errorRate(field, nervy) * 1.2);
    const cool = { ...at(r, 50), jockey: { ...at(r, 50).jockey, big_race_temperament: 90 } };
    expect(errorRate(big, cool)).toBeLessThanOrEqual(errorRate(field, cool));
  });

  it("a debutant runs green more than a horse with runs, less with a rider good with green horses", () => {
    const r = field.runners[0] as RunnerSetup;
    const green = (runs: number, skill: number, n = 3000) => {
      let g = 0;
      for (let i = 0; i < n; i++)
        if (rollRideErrors(withRuns(at(r, skill), runs), field, createRng(`g:${i}`)).green > 0) g++;
      return g / n;
    };
    expect(green(0, 50)).toBeGreaterThan(green(2, 50));
    expect(green(3, 50)).toBe(0);
    expect(green(0, 90)).toBeLessThan(green(0, 50));
  });

  it("the log and the form book show the ride's mistakes", () => {
    // A poor rider on every horse: across a few races some mistakes are logged and read.
    const poor: RaceSetup = {
      ...field,
      runners: field.runners.map((r) => at(withRuns(r, 10), 20)),
    };
    const codes = new Set<number>();
    const phrases: string[] = [];
    for (let i = 0; i < 30; i++) {
      const log = simulateRace(poor, `poor:${i}`);
      for (const e of log.event) codes.add(e);
      phrases.push(...log.phrases);
    }
    const mistakes = [
      RACE_EVENT.pace_error,
      RACE_EVENT.kicked_early,
      RACE_EVENT.left_late,
      RACE_EVENT.pulled_hard,
    ];
    expect(mistakes.filter((c) => codes.has(c)).length).toBeGreaterThanOrEqual(3);
    expect(
      phrases.some((p) =>
        /rider went for home too soon|rider left it too late|pulled hard/.test(p),
      ),
    ).toBe(true);
  });
});
