import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import { type RaceLog, RaceLogSchema, type RaceSetup, type RunnerSetup } from "../schema";
import { LENGTH_F, simulateRace } from "./engine";
import { syntheticField } from "./field";

const world = generateWorld("42");

function fieldFor(distance_f: number, size: number, seed = "field"): RaceSetup {
  const race = world.races.find((r) => r.distance_f === distance_f && r.race_type !== "handicap");
  if (!race) throw new Error(`no ${distance_f}f race`);
  const setup = syntheticField(world, race, createRng(seed), { size, going: 4, tripWindow: 6 });
  if (!setup) throw new Error("no field");
  return setup;
}

/** Clone a runner with attribute overrides, keeping the rest of the setup. */
function withAttributes(
  r: RunnerSetup,
  over: Partial<RunnerSetup["true_attributes"]>,
  id = r.horse_id,
): RunnerSetup {
  return {
    ...r,
    horse_id: id,
    true_attributes: { ...r.true_attributes, ...over },
    state: { ...r.state, fitness: 80, fatigue: 10, form_cycle: 0 },
  };
}

/** An even field: every runner the same attributes except where overridden. */
function evenField(
  base: RaceSetup,
  n: number,
  overrides: Array<Partial<RunnerSetup["true_attributes"]>>,
): RaceSetup {
  const template = base.runners[0];
  if (!template) throw new Error("template");
  const flat = {
    ...template.true_attributes,
    speed: 55,
    stamina: 55,
    acceleration: 55,
    cruising: 55,
    gate: 55,
    balance: 55,
    temperament: 70,
    courage: 55,
    optimal_trip: base.race.distance_f,
    trip_tolerance: 60,
    going_pref: 4,
    going_tolerance: 60,
    surface_pref: { turf: 0.9, aw: 0.9, dirt: 0.5 },
    handedness_pref: 0,
  };
  const runners: RunnerSetup[] = [];
  for (let i = 0; i < n; i++) {
    runners.push({
      ...withAttributes(template, { ...flat, ...(overrides[i] ?? {}) }, `h${i}`),
      number: i + 1,
      draw: i + 1,
      weight_lb: 126,
      running_style:
        i % 4 === 0
          ? "front_runner"
          : i % 4 === 1
            ? "prominent"
            : i % 4 === 2
              ? "mid_division"
              : "hold_up",
      instructions: null,
      effort: "normal",
      position: null,
      jockey: { ...template.jockey, strength: 55, pace_judgement: 55, tactics: 55, claim: 0 },
    });
  }
  // A neutral course, so the test measures the pace model rather than the venue.
  const course = {
    ...base.course,
    pace_bias: 0,
    traffic_risk: 1,
    tightness: 1,
    stiffness: 3,
    draw_bias: [],
  };
  return { ...base, course, runners };
}

function winShare(setup: RaceSetup, runnerIndex: number, runs: number): number {
  let wins = 0;
  for (let i = 0; i < runs; i++) {
    const log = simulateRace(setup, `run-${i}`);
    if (log.result.order[0] === runnerIndex) wins++;
  }
  return wins / runs;
}

describe("simulateRace", () => {
  const setup = fieldFor(7, 12);

  it("is deterministic: same setup and seed, same log", () => {
    const a = simulateRace(setup, "s1");
    const b = simulateRace(setup, "s1");
    expect(a).toEqual(b);
    const c = simulateRace(setup, "s2");
    expect(c).not.toEqual(a);
  });

  it("produces a valid, compact log with every runner placed", () => {
    const log = simulateRace(setup, "s1");
    expect(() => RaceLogSchema.parse(log)).not.toThrow();
    expect(log.result.order).toHaveLength(12);
    expect(new Set(log.result.order).size).toBe(12);
    expect(log.phrases.every((p) => p.length > 0)).toBe(true);
    expect(JSON.stringify(log).length).toBeLessThan(8 * 1024);
  });

  it("distances and sectionals add up", () => {
    const log = simulateRace(setup, "s3");
    const lengths = log.result.lengths_behind;
    expect(lengths[0]).toBe(0);
    for (let i = 1; i < lengths.length; i++) {
      expect((lengths[i] ?? 0) >= (lengths[i - 1] ?? 0)).toBe(true);
    }
    expect(lengths[lengths.length - 1]).toBeLessThan(60);
    const sum = log.result.sectionals_s.reduce((a, b) => a + b, 0);
    expect(Math.abs(sum - log.result.time_s)).toBeLessThan(0.02);
    // A 7f race on good ground takes about 80–90 seconds.
    expect(log.result.time_s).toBeGreaterThan(75);
    expect(log.result.time_s).toBeLessThan(95);
    // Positions never go backwards and end at the distance for the winner.
    const S = log.segments.length;
    const w = log.result.order[0] ?? 0;
    expect(log.position[w * S + S - 1]).toBe(7);
    for (let r = 0; r < 12; r++) {
      for (let k = 1; k < S; k++) {
        expect((log.position[r * S + k] ?? 0) >= (log.position[r * S + k - 1] ?? 0)).toBe(true);
      }
    }
  });

  it("a horse 20 lb better wins the vast majority of 1,000 runs", () => {
    // 20 lb ≈ 22 ability points at the 0.9 slope.
    const field = evenField(setup, 8, [
      {},
      { speed: 77, stamina: 77, acceleration: 77, cruising: 77 },
    ]);
    expect(winShare(field, 1, 1000)).toBeGreaterThan(0.85);
  });

  it("a 5f specialist does not win a 1m4f race against equal-ability stayers", () => {
    const base = fieldFor(12, 8);
    const field = evenField(base, 8, [{ optimal_trip: 5.5, trip_tolerance: 35 }]);
    expect(winShare(field, 0, 300)).toBeLessThan(0.02);
  });

  it("every running style wins some races in an even field on a neutral course", () => {
    const field = evenField(setup, 8, []);
    const byStyle = new Map<string, number>();
    const runs = 400;
    for (let i = 0; i < runs; i++) {
      const winner = field.runners[simulateRace(field, `run-${i}`).result.order[0] ?? 0];
      const style = winner?.running_style ?? "unknown";
      byStyle.set(style, (byStyle.get(style) ?? 0) + 1);
    }
    // Two horses per style. Prominent racers win most at 7f (~50%), front-runners ~33%,
    // mid-division ~13%, hold-ups ~5%: hold-ups give away ground early and get back about
    // two thirds of it from the energy they save (TUNING.md open item). No style is shut out
    // and none takes the race over.
    for (const style of ["front_runner", "prominent", "mid_division", "hold_up"]) {
      const share = (byStyle.get(style) ?? 0) / runs;
      expect(share, style).toBeGreaterThan(0.03);
      expect(share, style).toBeLessThan(0.6);
    }
  });

  it("a course that favours front-runners favours them, and one that does not, does not", () => {
    const field = evenField(setup, 8, []);
    const frontRunners = field.runners
      .map((r, i) => (r.running_style === "front_runner" ? i : -1))
      .filter((i) => i >= 0);
    const share = (paceBias: number) => {
      const s = { ...field, course: { ...field.course, pace_bias: paceBias } };
      let wins = 0;
      for (let i = 0; i < 300; i++)
        if (frontRunners.includes(simulateRace(s, `pb-${i}`).result.order[0] ?? -1)) wins++;
      return wins / 300;
    };
    expect(share(2)).toBeGreaterThan(share(-2) + 0.3);
  });

  it("the field forms along the rail, never two abreast in one slot", () => {
    const setup = fieldFor(8, 14);
    const log = simulateRace(setup, "rail");
    const S = log.segments.length;
    const n = log.runners.length;
    const at = (arr: readonly number[], i: number, k: number) => arr[i * S + k] ?? 0;
    for (let k = 2; k < S; k++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          // Positions are in furlongs; within a length of each other.
          if (Math.abs(at(log.position, i, k) - at(log.position, j, k)) / LENGTH_F <= 1) {
            expect(at(log.slot, i, k), `segment ${k}: runners ${i} and ${j}`).not.toBe(
              at(log.slot, j, k),
            );
          }
        }
      }
    }
    const lastSlots = Array.from({ length: n }, (_, i) => at(log.slot, i, S - 1));
    const mean = lastSlots.reduce((a, b) => a + b, 0) / n;
    expect(mean).toBeLessThan(6);
    expect(Math.min(...lastSlots)).toBe(0);
    expect(simulateRace(setup, "rail")).toEqual(log);
  });

  it("a horse goes round the one in front, never through it", () => {
    let passes = 0;
    for (const seed of ["pass-1", "pass-2", "pass-3"]) {
      const setup = fieldFor(10, 12, seed);
      const log = simulateRace(setup, seed);
      const S = log.segments.length;
      const n = log.runners.length;
      const at = (arr: readonly number[], i: number, k: number) => arr[i * S + k] ?? 0;
      for (let k = 1; k < S; k++) {
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            if (i === j) continue;
            const wasBehind = at(log.position, i, k - 1) < at(log.position, j, k - 1);
            const nowAhead = at(log.position, i, k) > at(log.position, j, k);
            if (wasBehind && nowAhead) {
              passes++;
              // A pass that began in one lane ends with the passer outside it; one begun from
              // another lane may end in the passed horse's lane once clear (within a length
              // the abreast rule keeps them apart).
              const sameLaneThroughout =
                at(log.slot, i, k - 1) === at(log.slot, j, k - 1) &&
                at(log.slot, i, k) === at(log.slot, j, k);
              expect(sameLaneThroughout, `${seed} segment ${k}: ${i} passed ${j}`).toBe(false);
            }
          }
        }
      }
    }
    expect(passes).toBeGreaterThan(20);
  });

  it("a horse never moves across one alongside it: inside stays inside", () => {
    let pairs = 0;
    let crossings = 0;
    for (const seed of ["wall-1", "wall-2", "wall-3", "wall-4"]) {
      const setup = fieldFor(10, 14, seed);
      const log = simulateRace(setup, seed);
      const S = log.segments.length;
      const n = log.runners.length;
      const at = (arr: readonly number[], i: number, k: number) => arr[i * S + k] ?? 0;
      for (let k = 1; k < S; k++) {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            // Alongside at some point in the furlong (within the engine's length and a half at
            // either boundary, or one passed the other), since the replay draws the straight
            // line between the boundaries.
            const dNow = (at(log.position, i, k) - at(log.position, j, k)) / LENGTH_F;
            const dBefore = (at(log.position, i, k - 1) - at(log.position, j, k - 1)) / LENGTH_F;
            const swapped = Math.sign(dNow) !== Math.sign(dBefore);
            if (!swapped && Math.abs(dNow) > 1.5 && Math.abs(dBefore) > 1.5) continue;
            const before = at(log.slot, i, k - 1) - at(log.slot, j, k - 1);
            const after = at(log.slot, i, k) - at(log.slot, j, k);
            if (before === 0) continue;
            pairs++;
            if (Math.sign(before) !== Math.sign(after) && after !== 0) crossings++;
          }
        }
      }
    }
    expect(pairs).toBeGreaterThan(100);
    // A horse boxed in with its slot taken may squeeze out past the one outside it; nothing else crosses.
    // 1.5% since the jockeys' pyramid (5 Dec 2026): more poor tacticians, more boxed in (18 of 1,600).
    expect(crossings).toBeLessThanOrEqual(Math.ceil(pairs * 0.015));
  });

  it("a wide trip round Chester costs ground and energy; a straight course charges nothing", () => {
    const chester = world.tracks.find((t) => t.name === "Chester")?.courses[0];
    if (!chester) throw new Error("Chester");
    // The same course drawn straight: the start's draw bias stays, the bends go.
    const straight = { ...chester, handedness: "straight" as const };
    const base = fieldFor(7, 12);
    /** Mean finishing place of the runners told to race wide minus those told to hug the rail. */
    const gapOn = (course: typeof chester): number => {
      let wide = 0;
      let inside = 0;
      let n = 0;
      for (let s = 0; s < 40; s++) {
        const field = evenField(base, 12, []);
        const setup = {
          ...field,
          course,
          runners: field.runners.map((r, i) => ({
            ...r,
            // Wide runners get the favoured low draws, so the start works against the test.
            draw: i % 2 === 0 ? i / 2 + 1 : 6 + (i + 1) / 2,
            position: (i % 2 === 0 ? "wide" : "inside") as "wide" | "inside",
          })),
        };
        const log = simulateRace(setup, `wide-${s}`);
        for (const [place, idx] of log.result.order.entries()) {
          if (idx % 2 === 0) wide += place + 1;
          else inside += place + 1;
        }
        n += 6;
      }
      return wide / n - inside / n;
    };
    const onChester = gapOn(chester);
    const onStraight = gapOn(straight);
    // Round Chester the wide half finishes a place and more behind the inside half, for all the
    // better draws; drawn straight the better draws tell and the wide half finishes level or ahead.
    expect(onChester, `Chester gap ${onChester.toFixed(2)}`).toBeGreaterThan(onStraight + 0.8);
    expect(onStraight, `straight gap ${onStraight.toFixed(2)}`).toBeLessThan(0.3);
    const field = evenField(base, 12, []);
    expect(simulateRace({ ...field, course: chester }, "wide-same")).toEqual(
      simulateRace({ ...field, course: chester }, "wide-same"),
    );
  });

  it("runs a 16-runner race in a sane time (the 5 ms gate is `pnpm harness speed`)", () => {
    const field = fieldFor(7, 16, "speed");
    for (let i = 0; i < 20; i++) simulateRace(field, `warm-${i}`); // warm up
    // Date.now() because the sim lib has no performance API; 100 runs make the ms resolution fine.
    // Best of three batches, and a loose bound: this catches an engine that has gone quadratic,
    // not one that has drifted from 4 ms to 6. The real gate runs alone in the harness.
    const runs = 100;
    let perRace = Number.POSITIVE_INFINITY;
    for (let batch = 0; batch < 3; batch++) {
      const t0 = Date.now();
      for (let i = 0; i < runs; i++) simulateRace(field, `perf-${batch}-${i}`);
      perRace = Math.min(perRace, (Date.now() - t0) / runs);
    }
    expect(perRace).toBeLessThan(25);
  });

  it("lengths are consistent with the time gaps", () => {
    const log: RaceLog = simulateRace(setup, "s4");
    const second = log.result.lengths_behind[1] ?? 0;
    // Roughly 0.14 s per length at 7f pace; just check the scale is sane.
    expect(second).toBeLessThan(15);
    expect(LENGTH_F).toBeCloseTo(0.01212, 4);
  });
});
