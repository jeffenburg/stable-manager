import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { Horse, Run, World } from "../schema";
import { tickDay } from "../tick/day";
import {
  DEFAULT_POLICY,
  planOf,
  regimeIndex,
  regimeOf,
  regimeToday,
  setPlanMode,
  setRegime,
  setTrainingPolicy,
} from "./regimes";

const generated = generateWorld("42", { horses: 300, stables: 10 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };
const mine = start.horses.find(
  (h) => h.stable_id === playerId && h.status === "in_training",
) as Horse;

const find = (w: World, id: string) => w.horses.find((h) => h.id === id) as Horse;
const withState = (w: World, id: string, state: Partial<Horse["state"]>): World => ({
  ...w,
  horses: w.horses.map((h) => (h.id === id ? { ...h, state: { ...h.state, ...state } } : h)),
});
/** A run for the horse on `date`, so the index sees a recent race. */
function ran(w: World, horse: Horse, date: string): World {
  const run: Run = {
    id: `run_${String(w.runs.length + 1).padStart(6, "0")}`,
    race_id: w.races[0]?.id ?? "race_000001",
    horse_id: horse.id,
    stable_id: horse.stable_id ?? playerId,
    jockey_person: "person_000001",
    date,
    track_id: w.tracks[0]?.id ?? "track_x",
    course_id: w.races[0]?.course_id ?? "course_x",
    distance_f: 8,
    going: 4,
    surface: "turf",
    class: 5,
    race_type: "handicap",
    pattern_level: null,
    position: 4,
    runners: 10,
    lengths_behind: 3,
    weight_lb: 126,
    phrase: "",
    fatigue_added: 20,
    fitness_change: 0,
    staff_note: null,
    stewards_flag: false,
  };
  return { ...w, runs: [...w.runs, run] };
}

describe("the assistant trainer", () => {
  it("every horse starts in the assistant's hands, and the assistant chooses by the yard's rules", () => {
    expect(planOf(mine).mode).toBe("assistant");
    const today = regimeToday(mine, start, start.current_date);
    expect(today.reason).not.toBe("manual");
    // The player's yard reads the default rules until some are set.
    const index = regimeIndex(start, start.current_date);
    expect(index.yards.get(playerId)?.policy).toEqual(DEFAULT_POLICY);
  });

  it("setting a regime by hand takes the horse into the trainer's hands; handing back restores the assistant", () => {
    const w = setRegime(start, mine.id, { kind: "swimming", gallop: null });
    expect(planOf(find(w, mine.id)).mode).toBe("manual");
    expect(regimeToday(find(w, mine.id), w, w.current_date)).toEqual({
      regime: { kind: "swimming", gallop: null },
      reason: "manual",
    });
    const back = setPlanMode(w, mine.id, "assistant");
    expect(planOf(find(back, mine.id)).mode).toBe("assistant");
    expect(regimeToday(find(back, mine.id), back, back.current_date).reason).not.toBe("manual");
    // The hand-set regime is kept underneath for when the trainer takes the horse back.
    expect(regimeOf(find(back, mine.id)).kind).toBe("swimming");
  });

  it("a save from before plans existed reads a hand-set regime as the trainer's", () => {
    const old = withState(start, mine.id, {
      regime: { kind: "work", gallop: "sprint" },
      plan: undefined,
    });
    expect(planOf(find(old, mine.id)).mode).toBe("manual");
    expect(planOf(mine).mode).toBe("assistant");
  });

  it("after a run the horse goes easy for the rule's days, in the trainer's hands too, unless the rule is off", () => {
    const w0 = setRegime(start, mine.id, { kind: "work", gallop: "sustained" });
    const w = ran(w0, find(w0, mine.id), "2026-04-26");
    const h = find(w, mine.id);
    expect(regimeToday(h, w, "2026-04-27")).toEqual({
      regime: { kind: "easy", gallop: null },
      reason: "after_run",
    });
    expect(regimeToday(h, w, "2026-05-01").reason).toBe("after_run");
    expect(regimeToday(h, w, "2026-05-02")).toEqual({
      regime: { kind: "work", gallop: "sustained" },
      reason: "manual",
    });
    const shorter = setTrainingPolicy(w, { ...DEFAULT_POLICY, ease_days: 3 });
    expect(regimeToday(find(shorter, mine.id), shorter, "2026-04-30").reason).toBe("manual");
    const off = setTrainingPolicy(w, { ...DEFAULT_POLICY, ease_after_run: false });
    expect(regimeToday(find(off, mine.id), off, "2026-04-27").reason).toBe("manual");
    // With the assistant, the same days easy, then its own choice.
    const assisted = setPlanMode(w, mine.id, "assistant");
    expect(regimeToday(find(assisted, mine.id), assisted, "2026-04-29").reason).toBe("after_run");
    expect(regimeToday(find(assisted, mine.id), assisted, "2026-05-02").reason).not.toBe(
      "after_run",
    );
  });

  it("the standing rules steer the assistant: target fitness, strong work, idle horses", () => {
    const soon = new Set([mine.id]);
    const fresh = withState(start, mine.id, { fitness: 70, fatigue: 20, freshness: 80 });
    const choose = (w: World, date = w.current_date) => {
      const index = {
        ...regimeIndex(w, date),
        runningSoon: soon,
        lastRun: new Map<string, string>(),
      };
      return regimeToday(find(w, mine.id), w, date, index);
    };
    expect(choose(fresh)).toEqual({
      regime: { kind: "work", gallop: "sustained" },
      reason: "building",
    });
    const strong = setTrainingPolicy(fresh, {
      ...DEFAULT_POLICY,
      strong_work: true,
      target_fitness: 92,
    });
    expect(choose(strong).regime.kind).toBe("strong_work");
    const low = setTrainingPolicy(fresh, { ...DEFAULT_POLICY, target_fitness: 65 });
    expect(choose(low)).toEqual({ regime: { kind: "routine", gallop: null }, reason: "ready" });
    const idle = withState(start, mine.id, { fitness: 40, fatigue: 10, freshness: 80 });
    const idleIndex = (w: World) => ({
      ...regimeIndex(w, w.current_date),
      runningSoon: new Set<string>(),
      lastRun: new Map<string, string>(),
    });
    expect(regimeToday(find(idle, mine.id), idle, idle.current_date, idleIndex(idle)).reason).toBe(
      "forward",
    );
    const lazy = setTrainingPolicy(idle, { ...DEFAULT_POLICY, forward_idle: false });
    expect(regimeToday(find(lazy, mine.id), lazy, lazy.current_date, idleIndex(lazy)).reason).toBe(
      "ticking_over",
    );
    // The AI yards are untouched by the player's rules.
    const theirs = start.horses.find((h) => h.stable_id && h.stable_id !== playerId) as Horse;
    expect(regimeToday(theirs, low, low.current_date)).toEqual(
      regimeToday(theirs, start, start.current_date),
    );
  });

  it("the tick trains our horses by the assistant's choice, deterministically", () => {
    const w = setTrainingPolicy(start, { ...DEFAULT_POLICY, forward_idle: true });
    const a = tickDay(w);
    const b = tickDay(w);
    expect(a.world).toEqual(b.world);
    expect(
      a.world.horses.filter((h) => h.stable_id === playerId).every((h) => h.state.fitness >= 0),
    ).toBe(true);
  });
});
