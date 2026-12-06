import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { Horse, Run, World } from "../schema";
import { tickDay } from "../tick/day";
import { addDays } from "../time/date";
import {
  AFTERMATH,
  AIM_ACTION,
  acceptAim,
  aftermathNote,
  askForRace,
  raceAftermath,
  suggestTarget,
} from "./aftermath";
import { targetOf } from "./target";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };
const horses = start.horses.filter((h) => h.stable_id === player.id && h.status === "in_training");

/** A run of ours on a given date, made up from the horse and any race. */
function runOf(horse: Horse, date: string): Run {
  const race = start.races[0];
  if (!race) throw new Error("race");
  return {
    id: "run_x",
    race_id: race.id,
    horse_id: horse.id,
    stable_id: player?.id ?? "",
    jockey_person: "person_000001",
    date,
    track_id: race.track_id,
    course_id: race.course_id,
    distance_f: race.distance_f,
    going: 4,
    surface: "turf",
    class: race.class,
    race_type: race.race_type,
    pattern_level: race.pattern_level,
    position: 3,
    runners: 10,
    lengths_behind: 2,
    weight_lb: 126,
    phrase: "kept on",
    fatigue_added: 25,
    fitness_change: 1,
    staff_note: null,
    stewards_flag: false,
  };
}

describe("how a horse came out of its race", () => {
  it("suggests an eligible race that suits, inside the window, with entries still open", () => {
    let found = 0;
    for (const horse of horses.slice(0, 8)) {
      const s = suggestTarget(start, horse, start.current_date);
      if (!s) continue;
      found++;
      expect(s.date >= addDays(start.current_date, AFTERMATH.windowFrom)).toBe(true);
      expect(
        s.date <= addDays(start.current_date, AFTERMATH.windowTo + AFTERMATH.tiredExtraDays),
      ).toBe(true);
      expect(["scheduled", "entries_open"]).toContain(s.race.status);
      expect(s.why.length).toBeGreaterThan(5);
    }
    expect(found).toBeGreaterThan(0);
  });

  it("asked from the finder, suggests a race whose entries are still open, the same each time", () => {
    let found = 0;
    for (const horse of horses.slice(0, 8)) {
      const s = askForRace(start, horse);
      if (!s) continue;
      found++;
      expect(s.date >= addDays(start.current_date, AFTERMATH.askFrom)).toBe(true);
      expect(
        s.date <= addDays(start.current_date, AFTERMATH.askTo + AFTERMATH.tiredExtraDays),
      ).toBe(true);
      expect(askForRace(start, horse)).toEqual(s);
    }
    expect(found).toBeGreaterThan(0);
    const resting = horses[0];
    if (resting) expect(askForRace(start, { ...resting, status: "injured" })).toBeNull();
  });

  it("writes two days after the run, from the assistant, with an aim button that sets the target", () => {
    const horse = horses.find((h) => suggestTarget(start, h, start.current_date) !== null);
    if (!horse) throw new Error("no horse with a suggestion");
    const ranOn = addDays(start.current_date, -AFTERMATH.afterDays);
    const withRun: World = { ...start, runs: [...start.runs, runOf(horse, ranOn)] };
    const after = raceAftermath(withRun, start.current_date);
    const note = after.messages.find((m) => m.horse_id === horse.id && m.subject.startsWith("How"));
    expect(note).toBeDefined();
    expect(note?.actions).toContain(AIM_ACTION);
    expect(note?.race_id).not.toBeNull();
    // The run, this morning, when it can go again, the aim: four parts at least, then the signature.
    expect(note?.body.split("\n\n").length).toBeGreaterThanOrEqual(4);
    // Not on the wrong day.
    expect(raceAftermath(withRun, addDays(start.current_date, 1)).messages.length).toBe(
      withRun.messages.length,
    );
    // Taking it aims the horse and removes the button.
    const aimed = acceptAim(after, note?.id ?? "");
    expect(targetOf(aimed.horses.find((h) => h.id === horse.id) as Horse)).toBe(note?.race_id);
    expect(aimed.messages.find((m) => m.id === note?.id)?.actions).not.toContain(AIM_ACTION);
    expect(acceptAim(aimed, note?.id ?? "")).toEqual(aimed);
    // Deterministic.
    expect(raceAftermath(withRun, start.current_date)).toEqual(after);
  });

  it("names the target instead of suggesting one when the horse already has one", () => {
    const horse = horses[0] as Horse;
    const s = suggestTarget(start, horse, start.current_date);
    if (!s) return;
    const aimed: Horse = {
      ...horse,
      state: { ...horse.state, plan: { mode: "assistant", target_race_id: s.race.id } },
    };
    const note = aftermathNote(start, aimed, runOf(aimed, start.current_date), start.current_date);
    expect(note?.actions).toEqual([]);
    // One of the ways of saying it is still the aim: the target by name, no new suggestion.
    expect(note?.body).toMatch(/aim|course for|plan|pointing|target|geared/);
  });

  it("the tick writes the reports for our runs", () => {
    let w = start;
    let reports = 0;
    for (let i = 0; i < 14; i++) {
      w = tickDay(w).world;
      reports = w.messages.filter((m) => m.subject.startsWith("How ")).length;
    }
    const ourRuns = w.runs.filter(
      (r) => r.stable_id === player.id && r.date <= addDays(w.current_date, -AFTERMATH.afterDays),
    ).length;
    if (ourRuns > 0) expect(reports).toBeGreaterThan(0);
  });
});

describe("the report reads differently run to run (5 Dec 2026)", () => {
  it("varies its wording with the run and the result, and is signed", () => {
    const bodies = new Set<string>();
    const openings = new Set<string>();
    for (const [i, horse] of horses.slice(0, 6).entries()) {
      for (const position of [1, 2, 7]) {
        const run = {
          ...runOf(horse, start.current_date),
          id: `run_v${i}_${position}`,
          position,
          lengths_behind: position === 1 ? 0 : position === 2 ? 0.5 : 10,
        };
        const note = aftermathNote(start, horse, run, start.current_date);
        if (!note) continue;
        bodies.add(note.body);
        openings.add(note.body.split(".")[0] ?? "");
      }
    }
    expect(bodies.size).toBeGreaterThanOrEqual(15);
    expect(openings.size).toBeGreaterThanOrEqual(6);
  });
});
