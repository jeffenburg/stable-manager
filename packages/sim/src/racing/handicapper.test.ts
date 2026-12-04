import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Run, World } from "../schema";
import { tickDay } from "../tick/day";
import { addDays, isoWeekday } from "../time/date";
import { isEligible } from "./eligibility";
import {
  HANDICAPPER,
  handicapperDay,
  isAssessmentDay,
  lbPerLength,
  performanceEstimate,
  reassessMarks,
  relativeDelta,
} from "./handicapper";

const generated = generateWorld("42", { horses: 1500, stables: 40 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };

/** Tick until a Tuesday has passed with racing behind it. */
function toFirstAssessment(from: World): { before: World; after: World } {
  let w = from;
  for (let i = 0; i < 21; i++) {
    const t = tickDay(w);
    if (t.events.some((e) => e.type === "marks")) return { before: w, after: t.world };
    w = t.world;
  }
  throw new Error("no assessment in three weeks");
}

const run = (over: Partial<Run>): Run => ({
  id: "run_000001",
  race_id: "race_00001",
  horse_id: "horse_00001",
  stable_id: "stable_001",
  jockey_person: "person_000001",
  date: "2026-05-05",
  track_id: "track_york",
  course_id: "course_york",
  distance_f: 8,
  going: 4,
  surface: "turf",
  class: 4,
  race_type: "handicap",
  pattern_level: null,
  position: 1,
  runners: 10,
  lengths_behind: 0,
  weight_lb: 126,
  phrase: "",
  fatigue_added: 20,
  fitness_change: 0,
  staff_note: null,
  ...over,
  stewards_flag: over.stewards_flag ?? false,
});

describe("the handicapper's arithmetic", () => {
  it("reads each run against its field: above the mark up, below it down, the field's sum nothing", () => {
    // Three horses rated 70 at level weights over a mile (1.5 lb a length): 0, 3 and 6 lengths.
    const field = [
      run({}),
      run({ id: "run_000002", horse_id: "horse_00002", position: 2, lengths_behind: 3 }),
      run({ id: "run_000003", horse_id: "horse_00003", position: 3, lengths_behind: 6 }),
    ];
    const marks = (id: string) => (id.startsWith("horse_0000") ? 70 : null);
    const d = field.map((r) => relativeDelta(r, field, marks) ?? Number.NaN);
    expect(d[0]).toBeCloseTo(4.5, 6);
    expect(d[1]).toBeCloseTo(0, 6);
    expect(d[2]).toBeCloseTo(-4.5, 6);
    expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 6);
    // Carrying more weight to the same place is the better run.
    const weighted = [{ ...field[0], weight_lb: 133 } as Run, field[1] as Run, field[2] as Run];
    expect(relativeDelta(weighted[0] as Run, weighted, marks)).toBeGreaterThan(d[0] as number);
    // A tailed-off horse is read no worse than the cap, and a lone rated runner is not read.
    const tailed = [field[0] as Run, { ...(field[1] as Run), lengths_behind: 60 }];
    expect(relativeDelta(tailed[1] as Run, tailed, marks)).toBeCloseTo(
      (-HANDICAPPER.lengthsCap * 1.5) / 2,
      6,
    );
    expect(relativeDelta(field[0] as Run, [field[0] as Run], marks)).toBeNull();
  });

  it("reads a performance from the winner's mark and the lengths beaten at the trip's lb per length", () => {
    const race = start.races.find((r) => r.race_type === "handicap" && r.distance_f === 8);
    if (!race) throw new Error("race");
    const winner = run({ race_id: race.id, horse_id: "w" });
    const beaten = run({ race_id: race.id, horse_id: "b", position: 4, lengths_behind: 4 });
    const field = [winner, beaten];
    expect(lbPerLength(12)).toBeCloseTo(1, 9);
    expect(lbPerLength(6)).toBeCloseTo(2, 9);
    expect(performanceEstimate(beaten, race, field, (id) => (id === "w" ? 80 : null))).toBeCloseTo(
      80 - 4 * 1.5,
      9,
    );
    // Without a rated winner the band's top stands in.
    const band = race.conditions.rating_band;
    expect(performanceEstimate(beaten, race, field, () => null)).toBeCloseTo(
      (band ? band.max : 78) - 6,
      9,
    );
  });

  it("assesses on Tuesdays only", () => {
    let date = start.current_date;
    let tuesdays = 0;
    for (let i = 0; i < 14; i++) {
      if (isAssessmentDay(date)) {
        tuesdays++;
        expect(isoWeekday(date)).toBe(2);
      }
      date = addDays(date, 1);
    }
    expect(tuesdays).toBe(2);
  });
});

describe("the weekly reassessment in the world", () => {
  const { before, after } = toFirstAssessment(start);

  it("moves marks for horses that ran, leaves the rest, and is deterministic", () => {
    const changed = after.horses.filter((h, i) => {
      const was = before.horses[i]?.state.handicap_marks[0]?.mark ?? null;
      return (h.state.handicap_marks[0]?.mark ?? null) !== was;
    });
    expect(changed.length).toBeGreaterThan(0);
    const ranIds = new Set(after.runs.map((r) => r.horse_id));
    for (const h of changed) expect(ranIds.has(h.id)).toBe(true);
    for (const h of changed) {
      const m = h.state.handicap_marks[0];
      expect(m?.last_assessed).toBe(after.current_date);
      expect(m?.history.length).toBeGreaterThan(0);
      expect(m?.history[m.history.length - 1]?.to).toBe(m?.mark);
    }
    const again = tickDay(before);
    expect(again.world).toEqual(after);
    // A horse that did not run keeps its mark and its last assessment.
    const idle = after.horses.find(
      (h) => !ranIds.has(h.id) && h.state.handicap_marks[0]?.mark !== null,
    );
    expect(idle?.state.handicap_marks[0]?.history ?? []).toEqual([]);
  });

  it("never drops a mark more than the floor in one assessment, nor climbs past the cap for one win", () => {
    for (const h of after.horses) {
      for (const c of h.state.handicap_marks[0]?.history ?? []) {
        if (c.from === null) continue;
        expect(c.to - c.from).toBeGreaterThanOrEqual(HANDICAPPER.floorPerAssessment);
        expect(c.to - c.from).toBeLessThanOrEqual(HANDICAPPER.winCap * 2);
      }
    }
  });

  it("allots a first mark after three runs from the form shown, with its own small noise", () => {
    // An unrated horse with runs on record: give it three and reassess.
    const horse = start.horses.find((h) => h.state.handicap_marks[0]?.mark === null);
    const race = start.races.find((r) => r.race_type === "maiden" && r.code === "flat");
    if (!horse || !race) throw new Error("horse or race");
    const winnerId =
      start.horses.find((h) => (h.state.handicap_marks[0]?.mark ?? 0) >= 75)?.id ?? "x";
    const mkRun = (id: string, date: string, position: number, behind: number): Run =>
      run({
        id,
        race_id: race.id,
        horse_id: horse.id,
        stable_id: horse.stable_id ?? "stable_001",
        track_id: race.track_id,
        course_id: race.course_id,
        distance_f: race.distance_f,
        class: race.class,
        race_type: race.race_type,
        date,
        position,
        lengths_behind: behind,
      });
    const winnerRun = (id: string, date: string): Run =>
      run({ id, race_id: race.id, horse_id: winnerId, date, position: 1, lengths_behind: 0 });
    const world: World = {
      ...start,
      horses: start.horses.map((h) =>
        h.id === horse.id
          ? {
              ...h,
              state: {
                ...h.state,
                handicap_marks: h.state.handicap_marks.map((m) => ({ ...m, runs_count: 3 })),
              },
            }
          : h,
      ),
      runs: [
        winnerRun("run_000001", "2026-05-01"),
        mkRun("run_000002", "2026-05-01", 3, 4),
        winnerRun("run_000003", "2026-05-08"),
        mkRun("run_000004", "2026-05-08", 2, 2),
        winnerRun("run_000005", "2026-05-15"),
        mkRun("run_000006", "2026-05-15", 5, 6),
      ],
    };
    const { world: assessed } = reassessMarks(world, "2026-05-19", createRng("h"));
    const mark = assessed.horses.find((h) => h.id === horse.id)?.state.handicap_marks[0];
    expect(mark?.mark).not.toBeNull();
    expect(mark?.history[0]?.reason).toBe("first_mark");
    const winnerMark =
      start.horses.find((h) => h.id === winnerId)?.state.handicap_marks[0]?.mark ?? 0;
    const expected = winnerMark - ((4 + 2 + 6) / 3) * lbPerLength(race.distance_f);
    expect(Math.abs((mark?.mark ?? 0) - expected)).toBeLessThan(6);
    expect(reassessMarks(world, "2026-05-19", createRng("h")).world).toEqual(assessed);
  });

  it("gives a maiden winner on debut a provisional mark at once", () => {
    const horse = start.horses.find(
      (h) =>
        h.state.handicap_marks[0]?.mark === null && h.state.handicap_marks[0]?.runs_count === 0,
    );
    const race = start.races.find((r) => r.race_type === "maiden" && r.code === "flat");
    if (!horse || !race) throw new Error("horse or race");
    const world: World = {
      ...start,
      horses: start.horses.map((h) =>
        h.id === horse.id
          ? {
              ...h,
              state: {
                ...h.state,
                handicap_marks: h.state.handicap_marks.map((m) => ({
                  ...m,
                  runs_count: 1,
                  wins: 1,
                })),
              },
            }
          : h,
      ),
      runs: [
        run({
          id: "run_000001",
          race_id: race.id,
          horse_id: horse.id,
          date: "2026-05-01",
          position: 1,
          race_type: "maiden",
          class: race.class,
          distance_f: race.distance_f,
        }),
        run({
          id: "run_000002",
          race_id: race.id,
          horse_id: "other",
          date: "2026-05-01",
          position: 2,
          lengths_behind: 2,
        }),
      ],
    };
    const { world: assessed } = reassessMarks(world, "2026-05-05", createRng("h"));
    const mark = assessed.horses.find((h) => h.id === horse.id)?.state.handicap_marks[0];
    expect(mark?.mark).not.toBeNull();
    expect(mark?.history[0]?.reason).toBe("provisional");
  });

  it("tells the yard when one of ours moves, and only then", () => {
    const ours = new Set(start.horses.filter((h) => h.stable_id === player.id).map((h) => h.id));
    const notes = after.messages.filter((m) => m.kind === "mark_change");
    for (const n of notes) {
      expect(ours.has(n.horse_id ?? "")).toBe(true);
      expect(n.body.length).toBeGreaterThan(10);
      expect(n.subject).toMatch(/up|down|mark/);
    }
    const ourChanges = after.horses.filter(
      (h) => ours.has(h.id) && (h.state.handicap_marks[0]?.history.length ?? 0) > 0,
    );
    expect(notes.length).toBe(ourChanges.length);
  });

  it("lets a horse go up out of a band and come down into one", () => {
    const race = start.races.find(
      (r) =>
        r.race_type === "handicap" &&
        r.conditions.rating_band &&
        r.conditions.age === "3yo+" &&
        r.conditions.sex === "any" &&
        r.status !== "run",
    );
    if (!race?.conditions.rating_band) throw new Error("handicap");
    const top = race.conditions.rating_band.max;
    const horse = start.horses.find(
      (h) =>
        (h.state.handicap_marks[0]?.mark ?? 999) <= top - 2 &&
        (h.state.handicap_marks[0]?.mark ?? 0) >= top - 6,
    );
    if (!horse) throw new Error("horse");
    const withMark = (mark: number): World["horses"][number] => ({
      ...horse,
      state: {
        ...horse.state,
        handicap_marks: horse.state.handicap_marks.map((m) => ({ ...m, mark })),
      },
    });
    const date = start.fixtures.find((f) => f.id === race.fixture_id)?.date ?? start.current_date;
    expect(isEligible(withMark(top), race, { raceDate: date }).eligible).toBe(true);
    expect(isEligible(withMark(top + 6), race, { raceDate: date }).eligible).toBe(false);
    expect(isEligible(withMark(top + 6 - 7), race, { raceDate: date }).eligible).toBe(true);
  });

  it("is a no-op on any other day", () => {
    const wednesday = addDays(after.current_date, 1);
    const w = { ...after, current_date: wednesday };
    expect(handicapperDay(w, wednesday).event).toBeNull();
  });
});
