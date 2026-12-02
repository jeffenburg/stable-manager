import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import { logCell, type RaceSetup, type World } from "../schema";
import { tickDay } from "../tick/day";
import { simulateRace } from "./engine";
import { enterHorse } from "./entries";
import { syntheticField } from "./field";
import { hasPlayerRunner, pendingRaces, setInstructions, startRace } from "./instructions";
import { fatigueFor } from "./results";

const generated = generateWorld("42");
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId = player.id;
const start: World = { ...generated, player_stable_id: playerId };

/** Enter the first of our horses in the first race that takes it. */
function withOurEntry(): { world: World; raceId: string; horseId: string; entryId: string } {
  const fixtures = new Map(start.fixtures.map((f) => [f.id, f.date]));
  const horses = start.horses.filter((h) => h.stable_id === playerId);
  const races = [...start.races].sort((a, b) =>
    (fixtures.get(a.fixture_id) ?? "").localeCompare(fixtures.get(b.fixture_id) ?? ""),
  );
  for (const race of races) {
    for (const horse of horses) {
      const res = enterHorse(start, horse.id, race.id);
      if (res.ok)
        return { world: res.world, raceId: race.id, horseId: horse.id, entryId: res.entry.id };
    }
  }
  throw new Error("nothing enterable");
}

/** Tick until the race's day: the tick that reports it pending. */
function toRaceDay(world: World, raceId: string) {
  let w = world;
  for (let i = 0; i < 40; i++) {
    const t = tickDay(w);
    const pending = t.events.find((e) => e.type === "race_pending" && e.race_id === raceId);
    if (pending) return { before: w, tick: t };
    w = t.world;
  }
  throw new Error("race never came up");
}

describe("instructions on an entry", () => {
  it("sets tactics, effort and position and leaves the rest alone", () => {
    const { world, entryId } = withOurEntry();
    const w = setInstructions(world, entryId, { instructions: "hold_up", effort: "all_out" });
    const e = w.entries.find((x) => x.id === entryId);
    expect(e?.instructions).toBe("hold_up");
    expect(e?.effort).toBe("all_out");
    expect(e?.position).toBeNull();
    const w2 = setInstructions(w, entryId, { position: "inside" });
    const e2 = w2.entries.find((x) => x.id === entryId);
    expect(e2?.instructions).toBe("hold_up");
    expect(e2?.position).toBe("inside");
    expect(w2.entries.length).toBe(world.entries.length);
  });
});

describe("the player's race waits for the pre-race screen", () => {
  const { world, raceId } = withOurEntry();
  const { before, tick } = toRaceDay(world, raceId);

  it("is left declared on its day with a pending event, while the rest of the card runs", () => {
    const race = tick.world.races.find((r) => r.id === raceId);
    expect(race?.status).toBe("declared");
    expect(hasPlayerRunner(tick.world, raceId)).toBe(true);
    expect(pendingRaces(tick.world).map((r) => r.id)).toContain(raceId);
    const pending = tick.events.find((e) => e.type === "race_pending" && e.race_id === raceId);
    expect(pending && pending.type === "race_pending" ? pending.our_horse_ids.length : 0).toBe(1);
    const sameDay = tick.world.fixtures.filter((f) => f.date === tick.date).map((f) => f.id);
    const others = tick.world.races.filter(
      (r) => sameDay.includes(r.fixture_id) && r.id !== raceId && r.status !== "scheduled",
    );
    expect(others.every((r) => r.status === "run")).toBe(true);
  });

  it("runs at the next Continue with the form line dated on race day", () => {
    const next = tickDay(tick.world);
    const ran = next.events.find((e) => e.type === "race_run" && e.race_id === raceId);
    expect(ran).toBeDefined();
    const run = next.world.runs.find((r) => r.race_id === raceId);
    expect(run?.date).toBe(tick.date);
    expect(next.world.races.find((r) => r.id === raceId)?.status).toBe("run");
  });

  it("starts now with the same result the tick would have produced", () => {
    const started = startRace(tick.world, raceId);
    if (!started) throw new Error("did not start");
    const laterTick = tickDay(tick.world).world;
    expect(started.log).toEqual(laterTick.race_logs.find((l) => l.id === raceId)?.log);
    expect(started.world.runs.filter((r) => r.race_id === raceId)).toEqual(
      laterTick.runs.filter((r) => r.race_id === raceId),
    );
    expect(startRace(started.world, raceId)).toBeNull();
    expect(startRace(before, raceId)).toBeNull();
  });
});

describe("instructions in the engine", () => {
  const race = start.races.find((r) => r.distance_f === 8 && r.race_type === "handicap");
  if (!race) throw new Error("race");
  const base = syntheticField(start, race, createRng("instr"), { size: 10 });
  if (!base) throw new Error("field");
  const withRunner0 = (patch: Partial<RaceSetup["runners"][number]>): RaceSetup => ({
    ...base,
    runners: base.runners.map((r, i) => (i === 0 ? { ...r, ...patch } : r)),
  });
  const last = (setup: RaceSetup, key: "energy" | "slot", k?: number) => {
    const log = simulateRace(setup, "seed");
    return logCell(log, key, 0, k ?? log.segments.length - 1);
  };

  it("makes a hold-up horse pay for being sent to the front", () => {
    const toStyle = withRunner0({ running_style: "front_runner", instructions: "make_all" });
    const against = withRunner0({ running_style: "hold_up", instructions: "make_all" });
    expect(last(against, "energy")).toBeLessThan(last(toStyle, "energy"));
  });

  it("finds a little for all out and gives some away when looked after, and fatigue follows", () => {
    const behind = (setup: RaceSetup) => {
      const log = simulateRace(setup, "seed");
      return log.result.lengths_behind[log.result.order.indexOf(0)] ?? 0;
    };
    expect(behind(withRunner0({ effort: "all_out" }))).toBeLessThan(
      behind(withRunner0({ effort: "look_after" })),
    );
    expect(fatigueFor(8, 50, "all_out")).toBeGreaterThan(fatigueFor(8, 50, "normal"));
    expect(fatigueFor(8, 50, "look_after")).toBeLessThan(fatigueFor(8, 50, "normal"));
  });

  it("puts the horse where the jockey is told at the start", () => {
    expect(last(withRunner0({ draw: 10, position: "inside" }), "slot", 0)).toBeLessThanOrEqual(3);
    expect(last(withRunner0({ draw: 1, position: "wide" }), "slot", 0)).toBeGreaterThanOrEqual(12);
    const middle = last(withRunner0({ draw: 1, position: "middle" }), "slot", 0);
    expect(middle).toBeGreaterThanOrEqual(6);
    expect(middle).toBeLessThanOrEqual(9);
  });
});
