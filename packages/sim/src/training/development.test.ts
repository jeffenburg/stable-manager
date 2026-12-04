import { describe, expect, it } from "vitest";
import { overallAbility } from "../generate/ability";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Horse, Regime, World } from "../schema";
import { tickDay } from "../tick/day";
import { addDays, isoWeekday } from "../time/date";
import { DEVELOPMENT, developHorse, developWorld, isDevelopmentDay, pullOf } from "./development";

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
