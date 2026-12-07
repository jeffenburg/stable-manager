import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { Estimate, PerceivedAttributes, Run } from "../schema";
import { MAKEUP, makeUp, makeUpLine } from "./makeup";
import { PRESS, pressEstimate } from "./press";

const world = generateWorld("makeup", { horses: 200, stables: 10 });
const horse = world.horses.find((h) => h.status === "in_training");
if (!horse) throw new Error("no horse");

/** A run in the record with the form book's comment and a date. */
function run(i: number, phrase: string, date: string, position = 3): Run {
  return {
    id: `run_${i}`,
    race_id: `race_${i}`,
    horse_id: horse?.id ?? "",
    stable_id: horse?.stable_id ?? "",
    jockey_person: "person_1",
    date,
    track_id: "track_1",
    course_id: "course_1",
    distance_f: 6,
    going: 4,
    surface: "turf",
    class: 4,
    race_type: "handicap",
    pattern_level: null,
    position,
    runners: 10,
    lengths_behind: position === 1 ? 0 : 2,
    weight_lb: 130,
    phrase,
    fatigue_added: 5,
    fitness_change: 1,
    staff_note: null,
    stewards_flag: false,
  };
}

const dates = ["2026-05-01", "2026-05-12", "2026-05-20", "2026-06-02", "2026-06-11", "2026-06-20"];
const record = (phrase: string) => dates.map((d, i) => run(i, phrase, d));

describe("the press reads make-up from the form book (7 Dec 2026)", () => {
  it("a front-runner travels; a hold-up horse finishes; the level between them is the same", () => {
    const front = pressEstimate(horse, record("made all, kept on strongly"));
    const back = pressEstimate(
      horse,
      record("held up in rear, ran on to lead inside final furlong"),
    );
    expect(front.cruising.mean).toBeGreaterThan(front.acceleration.mean);
    expect(back.acceleration.mean).toBeGreaterThan(back.cruising.mean);
    const mid = (p: PerceivedAttributes) => (p.cruising.mean + p.acceleration.mean) / 2;
    expect(mid(front)).toBeCloseTo(mid(back), 5);
    expect(front.gate.mean).toBeGreaterThan(back.gate.mean);
  });

  it("slow starts, pulling hard and a long absence show; quick turnarounds read as tough", () => {
    const rough = pressEstimate(horse, [
      ...record("slowly away, pulled hard, wasted energy early, weakened").slice(0, 3),
      run(10, "slowly away, held up in rear, never a factor", "2026-09-30"),
      run(11, "slowly away, pulled hard, wasted energy early, faded", "2026-10-05"),
    ]);
    const steady = pressEstimate(horse, record("prominent, kept on"));
    expect(rough.gate.mean).toBeLessThan(steady.gate.mean);
    expect(rough.temperament.mean).toBeLessThan(steady.temperament.mean);
    expect(rough.soundness.mean).toBeLessThan(steady.soundness.mean);
    expect(steady.constitution.mean).toBeGreaterThan(50);
  });

  it("courage and balance stay unknown; a horse with no record shows no make-up", () => {
    const p = pressEstimate(horse, record("prominent, kept on"));
    expect(p.courage.sd).toBeGreaterThanOrEqual(PRESS.unracedSd);
    expect(p.balance.sd).toBeGreaterThanOrEqual(MAKEUP.knownSd);
    const unraced = { ...horse, state: { ...horse.state, handicap_marks: [] } };
    expect(makeUpLine(pressEstimate(unraced, []))).toBe("Little known yet");
  });

  it("the market's level-only read is unchanged by the shape", () => {
    const runs = record("made all, kept on strongly");
    const level = pressEstimate(horse, runs, { shape: false });
    const shaped = pressEstimate(horse, runs);
    expect(level.gate).toEqual({ mean: 50, sd: level.gate.sd });
    expect(shaped.cruising.mean).not.toBe(level.cruising.mean);
    expect(pressEstimate(horse, runs, { shape: false })).toEqual(level);
  });
});

describe("make-up bars and the line", () => {
  const at = (mean: number, sd = 3): Estimate => ({ mean, sd });
  const base = pressEstimate(horse, record("prominent, kept on"));
  const sprinter: PerceivedAttributes = {
    ...base,
    speed: at(72),
    acceleration: at(66),
    cruising: at(60),
    stamina: at(46),
    gate: at(70),
    courage: at(52),
    temperament: at(50),
    balance: at(50),
    soundness: at(28),
    constitution: at(50),
  };

  it("reads running attributes against the horse's own level, the rest against typical", () => {
    const m = makeUp(sprinter);
    const v = (key: string) =>
      [...m.running, ...m.character].find((r) => r.key === key)?.value ?? null;
    expect(v("speed")).toBe(1);
    expect(v("stamina")).toBe(-1);
    expect(v("temperament")).toBe(0);
    expect(v("soundness")).toBeLessThan(-0.9);
    for (const r of [...m.running, ...m.character]) {
      if (r.value !== null) expect(Math.abs(r.value)).toBeLessThanOrEqual(1);
    }
  });

  it("names the two clearest strengths and the clearest weakness", () => {
    expect(makeUpLine(sprinter)).toBe("Quick, sharp from the stalls; doesn't stay");
    const plain = {
      ...sprinter,
      speed: at(60),
      acceleration: at(60),
      cruising: at(60),
      stamina: at(60),
      gate: at(50),
      soundness: at(50),
    };
    expect(makeUpLine(plain)).toBe("No clear strengths or weaknesses");
  });

  it("a vague read is unknown", () => {
    const vague = { ...sprinter, stamina: at(46, 15), soundness: at(28, 15) };
    const m = makeUp(vague);
    expect(m.running.find((r) => r.key === "stamina")?.value).toBeNull();
    expect(m.character.find((r) => r.key === "soundness")?.value).toBeNull();
  });
});
