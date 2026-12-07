import { describe, expect, it } from "vitest";
import { overallAbility } from "../generate/ability";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Horse, Regime, World } from "../schema";
import { tickDay } from "../tick/day";
import { addDays, isoWeekday, racingAge, yearsOld } from "../time/date";
import {
  curveAt,
  DEVELOPMENT,
  developHorse,
  developWorld,
  growthBands,
  isDevelopmentDay,
  newYearAgeing,
  pullOf,
  readDriftAt,
  trainOnOf,
} from "./development";

const generated = generateWorld("42", { horses: 1500, stables: 40 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };
const routine: Regime = { kind: "routine", gallop: null };

function weeks(horse: Horse, age: number, regime: Regime, n: number): Horse {
  let h = horse;
  for (let i = 0; i < n; i++) {
    h = { ...h, true_attributes: developHorse(h, age, regime, createRng(`w${i}`)) };
  }
  return h;
}

describe("development", () => {
  const young = start.horses.find(
    (h) => h.true_attributes.potential - overallAbility(h.true_attributes) > 8,
  );
  if (!young) throw new Error("no young horse with room to grow");

  it("grows a horse toward its potential before the peak, and never past the headroom", () => {
    const before = overallAbility(young.true_attributes);
    const after = weeks(young, 2, routine, 20);
    const ability = overallAbility(after.true_attributes);
    expect(ability).toBeGreaterThan(before + 2);
    expect(ability).toBeLessThanOrEqual(
      young.true_attributes.potential + DEVELOPMENT.pullHeadroom + 1,
    );
    expect(after.true_attributes.potential).toBe(young.true_attributes.potential);
    for (const k of ["speed", "stamina", "acceleration", "cruising"] as const) {
      expect(after.true_attributes[k]).toBeGreaterThanOrEqual(1);
      expect(after.true_attributes[k]).toBeLessThanOrEqual(100);
    }
  });

  it("declines a horse well past its peak, faster when unsound", () => {
    const old = { ...young, true_attributes: { ...young.true_attributes, soundness: 80 } };
    const sound = weeks(old, 8, routine, 20);
    expect(sound.true_attributes.speed).toBeLessThan(old.true_attributes.speed);
    const unsound = weeks(
      { ...old, true_attributes: { ...old.true_attributes, soundness: 30 } },
      8,
      routine,
      20,
    );
    expect(unsound.true_attributes.speed).toBeLessThan(sound.true_attributes.speed);
  });

  it("lets training pull the attribute its gallop leans on, and no further than potential allows", () => {
    const sprint: Regime = { kind: "work", gallop: "sprint" };
    const stay: Regime = { kind: "work", gallop: "sustained" };
    const a = weeks(young, 4, sprint, 10);
    const b = weeks(young, 4, stay, 10);
    const c = weeks(young, 4, routine, 10);
    expect(a.true_attributes.speed).toBeGreaterThan(c.true_attributes.speed);
    expect(b.true_attributes.stamina).toBeGreaterThan(c.true_attributes.stamina);
    expect(c.true_attributes.cruising).toBeGreaterThan(young.true_attributes.cruising);
    expect(pullOf({ kind: "strong_work", gallop: "sprint" }).speed).toBeCloseTo(0.08 * 1.6, 9);
    // At the ceiling, the pull stops.
    const capped: Horse = {
      ...young,
      true_attributes: {
        ...young.true_attributes,
        speed: 95,
        stamina: 95,
        acceleration: 95,
        cruising: 95,
        potential: 60,
      },
    };
    const still = developHorse(capped, 4, sprint, createRng("x"));
    expect(still.speed).toBeLessThanOrEqual(95 + 0.01);
  });

  it("drifts trip preference out a little for maturing horses, and leaves it for the rest", () => {
    const drifted = start.horses.filter((h) => {
      const after = weeks(h, 3, routine, 10);
      return after.true_attributes.optimal_trip > h.true_attributes.optimal_trip + 0.1;
    });
    expect(drifted.length).toBeGreaterThan(start.horses.length * 0.4);
    const oldish = weeks(young, 6, routine, 10);
    expect(oldish.true_attributes.optimal_trip).toBeCloseTo(young.true_attributes.optimal_trip, 5);
  });

  it("runs on Mondays in the tick, over every horse, deterministically", () => {
    let date = start.current_date;
    let mondays = 0;
    for (let i = 0; i < 14; i++) {
      if (isDevelopmentDay(date)) {
        mondays++;
        expect(isoWeekday(date)).toBe(1);
      }
      date = addDays(date, 1);
    }
    expect(mondays).toBe(2);
    const { world: w, event } = developWorld(
      start,
      start.current_date,
      createRng("d"),
      () => routine,
    );
    expect(event.horses).toBe(start.horses.filter((h) => h.status !== "retired").length);
    expect(developWorld(start, start.current_date, createRng("d"), () => routine).world).toEqual(w);
    // Through the tick: a Monday changes true attributes; the day before does not. A horse
    // newly injured is left out, since a bad injury can take a point off on any day.
    let x = start;
    for (let i = 0; i < 8; i++) {
      const t = tickDay(x);
      const dev = t.events.find((e) => e.type === "development");
      const changed = t.world.horses.some(
        (h, j) =>
          h.state.injuries.length === (x.horses[j]?.state.injuries.length ?? 0) &&
          h.true_attributes.speed !== x.horses[j]?.true_attributes.speed,
      );
      expect(changed).toBe(dev !== undefined);
      x = t.world;
    }
  });
});

describe("ageing across the years (brief 6.4)", () => {
  const curves = ["early", "normal", "late"] as const;

  it("reads the age in years from foaling, so the curve has no step on 1 January", () => {
    expect(yearsOld("2024-03-01", "2026-03-01")).toBeCloseTo(2, 2);
    for (const curve of curves) {
      let prev = curveAt(curve, 1.5);
      for (let week = 1; week <= 52 * 8; week++) {
        const at = curveAt(curve, 1.5 + week / 52);
        // A week moves the growth share, the noise and the decline by a sliver, never a step
        // (the racing age dropped the share by 0.017 at once on the third 1 January).
        expect(Math.abs(at.growthShare - prev.growthShare)).toBeLessThan(0.0025);
        expect(Math.abs(at.noiseSd - prev.noiseSd)).toBeLessThan(0.05);
        expect(Math.abs(at.decline - prev.decline)).toBeLessThan(1 / 26 + 1e-9);
        prev = at;
      }
      // Growth stops at the peak, decline starts at its age, both by the curve.
      expect(curveAt(curve, DEVELOPMENT.peakAge[curve]).growthShare).toBe(0);
      expect(curveAt(curve, DEVELOPMENT.declineFrom[curve]).decline).toBe(0);
      expect(curveAt(curve, DEVELOPMENT.declineFrom[curve] + 1).decline).toBe(1);
    }
    // The tick hands each horse its fractional age: the same week either side of 1 January.
    const horse = start.horses.find((h) => racingAge(h.dob, start.current_date) === 2);
    if (!horse) throw new Error("no two-year-old");
    const dec = { ...start, horses: [horse] };
    const out = developWorld(dec, "2026-12-28", createRng("y"), () => routine).world.horses[0];
    expect(out?.true_attributes).toEqual(
      developHorse(
        horse,
        yearsOld(horse.dob, "2026-12-28"),
        routine,
        createRng("y").fork(horse.id),
        trainOnOf(start.seed, horse, yearsOld(horse.dob, "2026-12-28")),
      ),
    );
  });

  it("brings a two-year-old to its peak in the year its curve says, and down after", () => {
    // Development alone, every Monday for six years, as the harness's ageing check does.
    const ids = new Set(
      start.horses.filter((h) => racingAge(h.dob, start.current_date) === 2).map((h) => h.id),
    );
    let w: World = { ...start, horses: start.horses.filter((h) => ids.has(h.id)) };
    const byCurve: Record<string, number[]> = { early: [], normal: [], late: [] };
    const rng = createRng("ageing");
    let date = start.current_date;
    const end = addDays(date, 6 * 365);
    while (date < end) {
      date = addDays(date, 1);
      if (date.endsWith("-01-01")) {
        for (const curve of curves) {
          const xs = w.horses
            .filter((h) => h.true_attributes.development_curve === curve)
            .map((h) => overallAbility(h.true_attributes));
          byCurve[curve]?.push(xs.reduce((a, b) => a + b, 0) / xs.length);
        }
      }
      if (isoWeekday(date) === 1) w = developWorld(w, date, rng.fork(date), () => routine).world;
    }
    // Index 0 is the first 1 January, when the cohort turns three.
    const [e, n, l] = curves.map((c) => byCurve[c] ?? []);
    if (!e || !n || !l) throw new Error("no cohort");
    const at = (xs: number[], age: number) => xs[age - 3] ?? Number.NaN;
    // Early types are made by three, hold, and are going back by six.
    expect(at(e, 4) - at(e, 3)).toBeLessThan(1.5);
    expect(at(e, 6)).toBeLessThan(at(e, 5) - 2);
    // Normal types still improve from three to four and are going back by seven.
    expect(at(n, 4)).toBeGreaterThan(at(n, 3) + 2);
    expect(at(n, 7)).toBeLessThan(at(n, 6) - 2);
    // Late types still improve at five, hold at seven, and are going back by eight.
    expect(at(l, 5)).toBeGreaterThan(at(l, 4));
    expect(at(l, 7)).toBeGreaterThanOrEqual(at(l, 6) - 0.5);
    expect(at(l, 8)).toBeLessThan(at(l, 7) - 2);
  }, 60_000);

  it("takes a little soundness off a horse past its peak, more the older it is, none before", () => {
    const base = start.horses.find((h) => h.true_attributes.development_curve === "normal");
    if (!base) throw new Error("no normal-curve horse");
    const sound = { ...base, true_attributes: { ...base.true_attributes, soundness: 70 } };
    const young = weeks(sound, 3, routine, 10);
    expect(young.true_attributes.soundness).toBe(70);
    const past1 = weeks(sound, 5.75, routine, 10);
    const past3 = weeks(sound, 7.75, routine, 10);
    expect(past1.true_attributes.soundness).toBeLessThan(70);
    expect(past3.true_attributes.soundness).toBeLessThan(past1.true_attributes.soundness);
    // About six weeks' worth of a point at three years past: small.
    expect(70 - past3.true_attributes.soundness).toBeLessThan(1);
  });

  it("widens the yard's bands on a horse past its peak each 1 January, and nothing else", () => {
    const date = "2027-01-01";
    const old = start.horses.find(
      (h) => yearsOld(h.dob, date) > DEVELOPMENT.peakAge[h.true_attributes.development_curve] + 1,
    );
    const youngster = start.horses.find((h) => racingAge(h.dob, date) === 3);
    if (!old || !youngster) throw new Error("no horses");
    const w = { ...start, horses: [old, youngster] };
    const after = newYearAgeing(w, date);
    const [o, y] = after.horses;
    expect(o?.perceived_attributes.speed.sd).toBeCloseTo(
      Math.min(
        DEVELOPMENT.newYearWidenCap,
        old.perceived_attributes.speed.sd + DEVELOPMENT.newYearWiden,
      ),
      2,
    );
    expect(o?.perceived_attributes.speed.mean).toBe(old.perceived_attributes.speed.mean);
    expect(o?.perceived_attributes.soundness).toEqual(old.perceived_attributes.soundness);
    expect(y).toBe(youngster);
    expect(newYearAgeing(w, "2027-01-02")).toBe(w);
    expect(newYearAgeing(w, date)).toEqual(after);
    // Never past the cap.
    let x = w;
    for (let i = 0; i < 20; i++) x = newYearAgeing(x, date);
    expect(x.horses[0]?.perceived_attributes.speed.sd).toBeLessThanOrEqual(
      DEVELOPMENT.newYearWidenCap,
    );
  });

  it("loosens and lifts the read on a growing horse each week, from its age alone (7 Dec 2026)", () => {
    const date = "2026-07-06";
    const two = start.horses.find((h) => racingAge(h.dob, date) === 2);
    const old = start.horses.find((h) => yearsOld(h.dob, date) > 6);
    if (!two || !old) throw new Error("no horses");
    const tight = (h: Horse): Horse => ({
      ...h,
      perceived_attributes: {
        ...h.perceived_attributes,
        speed: { mean: 55, sd: 2.5 },
        stamina: { mean: 50, sd: 2.5 },
      },
    });
    const w = { ...start, horses: [tight(two), tight(old)] };
    const after = growthBands(w, date);
    const [t, o] = after.horses;
    const drift = readDriftAt(yearsOld(two.dob, date));
    expect(drift.sd).toBeGreaterThan(DEVELOPMENT.readDrift.older);
    expect(drift.sd).toBeLessThanOrEqual(DEVELOPMENT.readDrift.two);
    expect(drift.growth).toBeGreaterThan(0);
    expect(t?.perceived_attributes.speed.sd).toBeCloseTo(Math.sqrt(2.5 ** 2 + drift.sd ** 2), 2);
    expect(t?.perceived_attributes.speed.mean).toBeCloseTo(55 + drift.growth, 2);
    expect(t?.perceived_attributes.soundness).toEqual(two.perceived_attributes.soundness);
    // A grown horse's read is left alone; so is everything on a day that changes nothing.
    expect(readDriftAt(yearsOld(old.dob, date))).toEqual({ sd: 0, growth: 0 });
    expect(o).toEqual(tight(old));
    // Same in, same out; it never reads the truth (a different true horse, the same read).
    expect(growthBands(w, date)).toEqual(after);
    const other = { ...tight(two), true_attributes: old.true_attributes };
    expect(growthBands({ ...w, horses: [other] }, date).horses[0]?.perceived_attributes).toEqual(
      t?.perceived_attributes,
    );
    // Never past the cap.
    let x = w;
    for (let i = 0; i < 400; i++) x = growthBands(x, date);
    expect(x.horses[0]?.perceived_attributes.speed.sd).toBeLessThanOrEqual(
      DEVELOPMENT.newYearWidenCap,
    );
  });

  it("the tick widens them on 1 January", () => {
    // Only the fixtures from the day on, so the tick has no year of races to catch up.
    const fixtures = start.fixtures.filter((f) => f.date >= "2026-12-31");
    const ids = new Set(fixtures.map((f) => f.id));
    const w: World = {
      ...start,
      current_date: "2026-12-31",
      fixtures,
      races: start.races.filter((r) => ids.has(r.fixture_id)),
      entries: [],
    };
    const next = tickDay(w).world;
    expect(next.current_date).toBe("2027-01-01");
    const widened = next.horses.filter(
      (h, i) =>
        h.perceived_attributes.speed.sd > (w.horses[i]?.perceived_attributes.speed.sd ?? 0) + 1,
    );
    expect(widened.length).toBeGreaterThan(0);
    for (const h of widened) {
      expect(yearsOld(h.dob, "2027-01-01")).toBeGreaterThanOrEqual(
        DEVELOPMENT.peakAge[h.true_attributes.development_curve],
      );
    }
  }, 60_000);
});

describe("training on, two to three (4 Dec 2026)", () => {
  const t = DEVELOPMENT.trainOn;
  const twos = start.horses.filter((h) => racingAge(h.dob, start.current_date) === 2);
  const before = twos.map((h) => h.true_attributes.potential);
  const after = twos.map((h, i) => (before[i] ?? 0) + trainOnOf(start.seed, h, t.from));
  const stats = (xs: number[]) => {
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    return { m, sd: Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) };
  };

  it("reshuffles the crop without widening it", () => {
    const b = stats(before);
    const a = stats(after);
    expect(Math.abs(a.m - b.m)).toBeLessThan(1);
    expect(a.sd / b.sd).toBeGreaterThan(0.9);
    expect(a.sd / b.sd).toBeLessThan(1.1);
    expect(Math.max(...after)).toBeLessThan(Math.max(...before) + 6);
    let cov = 0;
    for (let i = 0; i < twos.length; i++) cov += ((before[i] ?? 0) - b.m) * ((after[i] ?? 0) - a.m);
    const r = cov / twos.length / (a.sd * b.sd);
    expect(r).toBeGreaterThan(0.7);
    expect(r).toBeLessThan(0.9);
  });

  it("is relative: the best stay best about half the time, a moderate one almost never gets there", () => {
    const order = (xs: number[]) => {
      const idx = xs.map((x, i) => [x, i] as const).sort((p, q) => q[0] - p[0]);
      const rank = new Array<number>(xs.length);
      idx.forEach(([, i], k) => {
        rank[i] = k / xs.length;
      });
      return rank;
    };
    const r2 = order(before);
    const r3 = order(after);
    const share = (from: (q: number) => boolean, to: (q: number) => boolean) => {
      const pool = twos.map((_, i) => i).filter((i) => from(r2[i] ?? 0));
      return pool.filter((i) => to(r3[i] ?? 1)).length / pool.length;
    };
    const stay = share(
      (q) => q < 0.1,
      (q) => q < 0.1,
    );
    expect(stay).toBeGreaterThan(0.35);
    expect(stay).toBeLessThan(0.75);
    expect(
      share(
        (q) => q >= 0.5,
        (q) => q < 0.1,
      ),
    ).toBeLessThan(0.02);
  });

  it("gives the same answer every week of the window, so nothing compounds", () => {
    const h = twos[0];
    if (!h) throw new Error("no two-year-old");
    const whole = trainOnOf(start.seed, h, t.from);
    for (const e of [0.25, 0.5, 0.9]) {
      const moved = {
        ...h,
        true_attributes: {
          ...h.true_attributes,
          potential: h.true_attributes.potential + e * whole,
        },
      };
      expect(trainOnOf(start.seed, moved, t.from + e * (t.to - t.from))).toBeCloseTo(whole, 6);
    }
    expect(trainOnOf(start.seed, h, t.from)).toBe(whole);
  });
});

describe("class is permanent (4 Dec 2026)", () => {
  const t = DEVELOPMENT.trainOn;
  const twos = start.horses.filter((h) => racingAge(h.dob, start.current_date) === 2);

  it("does not pull a star back to the crop, and damps its rise, while a fall lands in full", () => {
    const star = t.centre + 3.5 * t.spread;
    const moves = twos.map((h) =>
      trainOnOf(
        start.seed,
        { ...h, true_attributes: { ...h.true_attributes, potential: star } },
        t.from,
      ),
    );
    const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
    // Without the fade the pull alone would take (1 − keep) × 3.5 spreads off: about 5.6.
    expect(mean).toBeGreaterThan(-3);
    const fresh = t.spread * Math.sqrt(1 - t.keep ** 2);
    expect(Math.max(...moves)).toBeLessThan(t.starLift * fresh * 3.5);
    expect(Math.min(...moves)).toBeLessThan(-fresh * 1.5);
  });
});
