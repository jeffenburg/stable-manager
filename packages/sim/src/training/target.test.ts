import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { isEligible } from "../racing/eligibility";
import { enterHorse, entriesOpenAt } from "../racing/entries";
import type { Horse, World } from "../schema";
import { tickDay } from "../tick/day";
import { addDays, daysBetween } from "../time/date";
import {
  buildRegime,
  DEFAULT_POLICY,
  daysOfWorkNeeded,
  regimeIndex,
  regimeToday,
  setPlanMode,
  setRegime,
  TARGET,
} from "./regimes";
import { buildUp, previewBuildUp, setTarget, targetOf, targetsDay } from "./target";

const generated = generateWorld("42", { horses: 300, stables: 10 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };
const mine = start.horses.find(
  (h) => h.stable_id === playerId && h.status === "in_training",
) as Horse;
const find = (w: World, id: string) => w.horses.find((h) => h.id === id) as Horse;
const fixtureDate = new Map(start.fixtures.map((f) => [f.id, f.date]));
const raceDate = (w: World, raceId: string) =>
  fixtureDate.get(w.races.find((r) => r.id === raceId)?.fixture_id ?? "") ?? "";

/** A race the horse can enter, at least `minDays` ahead and no more than `maxDays`. */
function raceAhead(minDays: number, maxDays: number): string {
  for (const race of start.races) {
    const date = raceDate(start, race.id);
    const d = daysBetween(start.current_date, date);
    if (d < minDays || d > maxDays) continue;
    if (isEligible(mine, race, { raceDate: date }).eligible) return race.id;
  }
  throw new Error("no race ahead");
}

describe("the target race", () => {
  it("is set and cleared on the horse, never for a race gone by", () => {
    const raceId = raceAhead(20, 40);
    const w = setTarget(start, mine.id, raceId);
    expect(targetOf(find(w, mine.id))).toBe(raceId);
    expect(targetOf(find(setTarget(w, mine.id, null), mine.id))).toBeNull();
    const past = { ...w, current_date: addDays(raceDate(w, raceId), 1) };
    expect(setTarget(past, mine.id, raceId)).toEqual(past);
    expect(regimeIndex(w, w.current_date).targets.get(mine.id)?.race_id).toBe(raceId);
  });

  it("the build-up rule: wait, then work, then freshen; strong work only when allowed and far short", () => {
    const g = "sustained";
    expect(daysOfWorkNeeded(85, 85)).toBe(0);
    expect(daysOfWorkNeeded(70, 85)).toBe(18);
    expect(buildRegime(60, 10, null, false, DEFAULT_POLICY, g)).toBeNull();
    expect(buildRegime(60, 10, 50, false, DEFAULT_POLICY, g)?.reason).toBe("waiting");
    expect(buildRegime(60, 10, 30, false, DEFAULT_POLICY, g)?.reason).toBe("building");
    expect(buildRegime(60, 10, 10, false, DEFAULT_POLICY, g)?.regime.kind).toBe("work");
    expect(
      buildRegime(60, 10, 10, false, { ...DEFAULT_POLICY, strong_work: true }, g)?.regime.kind,
    ).toBe("strong_work");
    expect(buildRegime(86, 10, 10, false, DEFAULT_POLICY, g)?.reason).toBe("ready");
    expect(buildRegime(83, 10, 2, false, DEFAULT_POLICY, g)?.reason).toBe("freshening");
    expect(buildRegime(70, 10, 2, false, DEFAULT_POLICY, g)?.reason).toBe("building");
    expect(buildRegime(60, 10, null, true, DEFAULT_POLICY, g)?.reason).toBe("building");
  });

  it("the assistant trains toward the target and the build-up projects the same plan with a verdict", () => {
    const raceId = raceAhead(36, 56);
    const w0 = setPlanMode(setTarget(start, mine.id, raceId), mine.id, "assistant");
    const w = {
      ...w0,
      horses: w0.horses.map((h) =>
        h.id === mine.id
          ? { ...h, state: { ...h.state, fitness: 60, fatigue: 10, freshness: 80 } }
          : h,
      ),
    };
    const index = { ...regimeIndex(w, w.current_date), lastRun: new Map<string, string>() };
    const b = buildUp(find(w, mine.id), w, w.current_date, index);
    if (!b) throw new Error("no build-up");
    expect(b.race_id).toBe(raceId);
    expect(b.days).toHaveLength(b.days_to_go);
    expect(b.weeks.length).toBe(Math.ceil(b.days_to_go / 7));
    expect(b.days[0]?.kind).toBe(
      regimeToday(find(w, mine.id), w, w.current_date, index).regime.kind,
    );
    expect(b.fitness_on_day).toBeGreaterThan(60);
    expect(["on_course", "tight", "short"]).toContain(b.verdict);
    // Five weeks or more from 60 at six a week: on course, with routine canters at the end.
    expect(b.verdict).toBe("on_course");
    expect(b.days[b.days.length - 1]?.kind).toBe("routine");
    // In the trainer's hands the projection follows the regime they set.
    const manual = setRegime(w, mine.id, { kind: "easy", gallop: null });
    const bm = buildUp(find(manual, mine.id), manual, manual.current_date);
    expect(bm?.days.every((d) => d.kind === "easy")).toBe(true);
    expect(bm?.verdict).toBe("short");
    expect(buildUp(mine, start)).toBeNull();
  });

  it("the secretary reminds before entries close, drops a missed target with a note, and drops a target gone by", () => {
    const raceId = raceAhead(12, 40);
    const race = start.races.find((r) => r.id === raceId);
    if (!race) throw new Error("race");
    const remindDay = addDays(race.entries_close_at, -TARGET.remindDays);
    const w = setTarget(start, mine.id, raceId);
    const reminded = targetsDay(w, remindDay);
    expect(reminded.event.reminded).toBe(1);
    const m = reminded.world.messages.at(-1);
    expect(m?.kind).toBe("reminder");
    expect(m?.horse_id).toBe(mine.id);
    expect(m?.race_id).toBe(raceId);
    expect(m?.body).toContain("not yet entered");
    expect(targetOf(find(reminded.world, mine.id))).toBe(raceId);
    // The day entries open: a note too, with the verdict.
    const opens = entriesOpenAt(race, raceDate(w, raceId));
    const opened = targetsDay(w, opens);
    expect(opened.event.reminded).toBe(1);
    expect(opened.world.messages.at(-1)?.subject).toContain("entries open");
    expect(targetsDay(w, addDays(opens, 1)).event.reminded).toBe(0);
    // Entered: no reminder.
    const entered = enterHorse({ ...w, current_date: opens }, mine.id, raceId);
    if (!entered.ok) throw new Error(entered.reason);
    expect(targetsDay(entered.world, remindDay).event.reminded).toBe(0);
    // Entries closed without the horse: the target goes with a note.
    const closed: World = {
      ...w,
      races: w.races.map((r) => (r.id === raceId ? { ...r, status: "entries_closed" } : r)),
    };
    const missed = targetsDay(closed, addDays(race.entries_close_at, 1));
    expect(missed.event.dropped).toBe(1);
    expect(missed.world.messages.at(-1)?.subject).toContain("missed");
    expect(targetOf(find(missed.world, mine.id))).toBeNull();
    // Gone by: dropped quietly.
    const after = targetsDay(entered.world, addDays(raceDate(w, raceId), 1));
    expect(after.event.dropped).toBe(1);
    expect(after.world.messages.length).toBe(entered.world.messages.length);
    // Deterministic, and the tick carries it.
    expect(targetsDay(w, remindDay)).toEqual(reminded);
    const t1 = tickDay(w);
    const t2 = tickDay(w);
    expect(t1.world).toEqual(t2.world);
  });
});

describe("a build-up before aiming (5 Dec 2026)", () => {
  it("previews the build-up aiming would give, and leaves the world alone", () => {
    const raceId = raceAhead(14, 40);
    const preview = previewBuildUp(start, mine.id, raceId);
    const aimed = setTarget(start, mine.id, raceId);
    expect(preview).toEqual(buildUp(find(aimed, mine.id), aimed));
    expect(targetOf(find(start, mine.id))).toBeNull();
    // A horse with no fitness and a race tomorrow-ish won't make it.
    const unfit = {
      ...start,
      horses: start.horses.map((h) =>
        h.id === mine.id ? { ...h, state: { ...h.state, fitness: 5 } } : h,
      ),
    };
    const soon = raceAhead(2, 6);
    expect(previewBuildUp(unfit, mine.id, soon)?.verdict).toBe("short");
  });
});
