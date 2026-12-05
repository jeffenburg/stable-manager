import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import { type Horse, RaceLogSchema, type World } from "../schema";
import { addDays } from "../time/date";
import { GALLOP, gallopProblem, gallopRoster, runGallop } from "./gallop";

const generated = startPlayerStable(generateWorld("42"));
const playerId = generated.player_stable_id as string;
const stable = generated.stables.find((s) => s.id === playerId);
// Four of the world's horses in our yard, fresh and well.
const four = generated.horses
  .filter((h) => h.stable_id !== playerId && h.status === "in_training")
  .slice(0, 4)
  .map(
    (h): Horse => ({
      ...h,
      stable_id: playerId,
      owner_id: stable?.trainer_person ?? h.owner_id,
      state: { ...h.state, fatigue: 10, fitness: 70, freshness: 80 },
    }),
  );
const ids = four.map((h) => h.id);
const world: World = {
  ...generated,
  horses: generated.horses.map((h) => four.find((x) => x.id === h.id) ?? h),
  entries: generated.entries.filter((e) => !ids.includes(e.horse_id)),
};

describe("watching your horses on the gallops (DESIGN.md §6, 5 Dec 2026)", () => {
  it("runs them up the gallop: a log to watch, a verdict on each, the same every time", () => {
    const r = runGallop(world, ids.slice(0, 3), 6, "half_speed");
    if (!r) throw new Error("no gallop");
    expect(RaceLogSchema.safeParse(r.log).success).toBe(true);
    expect(r.log.runners).toHaveLength(3);
    expect(r.log.distance_f).toBe(6);
    const m = r.world.messages.at(-1);
    expect(m?.kind).toBe("work_report");
    expect(m?.subject).toMatch(/^On the gallops: /);
    expect(m?.body).toMatch(/^Half-speed over 6 furlongs up the gallop\./);
    for (const id of ids.slice(0, 3)) {
      const before = world.horses.find((h) => h.id === id) as Horse;
      const after = r.world.horses.find((h) => h.id === id) as Horse;
      expect(after.state.last_gallop).toBe(world.current_date);
      expect(after.state.fatigue).toBe(before.state.fatigue + GALLOP.pace.half_speed.fatigue);
      expect(after.perceived_attributes.speed.sd).toBeLessThanOrEqual(
        before.perceived_attributes.speed.sd,
      );
    }
    expect(runGallop(world, ids.slice(0, 3), 6, "half_speed")).toEqual(r);
  });

  it("a canter shows less of the difference than a gallop", () => {
    const spread = (pace: "canter" | "gallop") => {
      const r = runGallop(world, ids, 7, pace);
      return r?.log.result.lengths_behind.at(-1) ?? 0;
    };
    expect(spread("canter")).toBeLessThan(spread("gallop"));
  });

  it("two to four horses, once a week each, and never an injured or tired one", () => {
    expect(runGallop(world, ids.slice(0, 1), 6, "canter")).toBeNull();
    const r = runGallop(world, ids.slice(0, 2), 6, "canter");
    if (!r) throw new Error("no gallop");
    expect(
      gallopProblem(
        r.world,
        r.world.horses.find((h) => h.id === ids[0]) as Horse,
        r.world.current_date,
      ),
    ).toMatch(/galloped this week/);
    expect(runGallop(r.world, ids.slice(0, 2), 6, "canter")).toBeNull();
    const week = addDays(world.current_date, GALLOP.everyDays);
    expect(
      gallopProblem(r.world, r.world.horses.find((h) => h.id === ids[0]) as Horse, week),
    ).toBeNull();
    const tired = { ...(four[3] as Horse), state: { ...(four[3] as Horse).state, fatigue: 80 } };
    expect(gallopProblem(world, tired, world.current_date)).toBe("too tired");
    expect(gallopProblem(world, { ...tired, status: "injured" }, world.current_date)).toBe(
      "injured",
    );
    expect(gallopRoster(world).filter((x) => x.problem === null).length).toBeGreaterThanOrEqual(4);
  });
});
