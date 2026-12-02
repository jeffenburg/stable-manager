import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import {
  LATERAL_SLOTS,
  logCell,
  RACE_EVENT,
  type RaceLog,
  RaceLogSchema,
  type RaceSetup,
  RaceSetupSchema,
  segmentBoundaries,
} from "./racing";

const world = generateWorld("42");

/** A plausible 16-runner setup from the generated world, for shape and size tests. */
function sampleSetup(distance_f = 7): RaceSetup {
  const race = world.races.find((r) => r.distance_f === distance_f);
  const track = world.tracks.find((t) => t.id === race?.track_id);
  const course = track?.courses.find((c) => c.id === race?.course_id);
  const jockeys = world.people.filter((p) => p.role === "jockey");
  if (!race || !course) throw new Error("fixture race");
  const horses = world.horses.filter((h) => Number(h.dob.slice(0, 4)) <= 2022).slice(0, 16);
  return {
    race,
    course,
    going: 4,
    runners: horses.map((h, i) => {
      const j = jockeys[i % jockeys.length];
      if (j?.role !== "jockey") throw new Error("fixture jockey");
      return {
        horse_id: h.id,
        number: i + 1,
        true_attributes: h.true_attributes,
        state: h.state,
        weight_lb: 126 + (i % 7),
        draw: i + 1,
        jockey_id: j.id,
        jockey: j.attributes,
        running_style: h.running_style,
        instructions: null,
        effort: "normal",
        position: null,
        headgear: h.headgear,
      };
    }),
  };
}

/** A filled-in log with realistic numbers, for the size test. */
function sampleLog(setup: RaceSetup): RaceLog {
  const rng = createRng("log");
  const segments = segmentBoundaries(setup.race.distance_f);
  const n = setup.runners.length;
  const s = segments.length;
  const position: number[] = [];
  const slot: number[] = [];
  const energy: number[] = [];
  const event: number[] = [];
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < s; k++) {
      const seg = segments[k] ?? 0;
      position.push(Math.round((seg - rng.next() * 0.6) * 100) / 100);
      slot.push(rng.int(0, LATERAL_SLOTS - 1));
      energy.push(Math.max(0, Math.round(100 - (k / s) * (60 + rng.int(0, 30)))));
      event.push(rng.next() < 0.1 ? rng.int(1, 9) : RACE_EVENT.none);
    }
  }
  const order = setup.runners.map((_, i) => i);
  return {
    version: 1,
    race_id: setup.race.id,
    seed: "log",
    distance_f: setup.race.distance_f,
    segments,
    runners: setup.runners.map((r) => r.horse_id),
    position,
    slot,
    energy,
    event,
    result: {
      order,
      lengths_behind: order.map((_, i) => Math.round(i * 1.25 * 100) / 100),
      time_s: 84.12,
      sectionals_s: segments.map((seg, i) => (i === 0 ? 13.2 : seg % 1 === 0 ? 11.4 : 5.9)),
    },
    phrases: setup.runners.map(() =>
      rng.pick([
        "made all, kept on well",
        "held up, short of room 2f out, kept on",
        "prominent, weakened final furlong",
        "slowly away, never nearer",
        "tracked leaders, led 1f out, ridden out",
      ]),
    ),
  };
}

describe("segmentBoundaries", () => {
  it("uses whole furlongs then half furlongs over the last two", () => {
    expect(segmentBoundaries(7)).toEqual([1, 2, 3, 4, 5, 5.5, 6, 6.5, 7]);
    expect(segmentBoundaries(5)).toEqual([1, 2, 3, 3.5, 4, 4.5, 5]);
    expect(segmentBoundaries(10.5)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 8.5, 9, 9.5, 10, 10.5]);
    expect(segmentBoundaries(12).length).toBe(14);
    expect(segmentBoundaries(20).at(-1)).toBe(20);
  });
});

describe("RaceSetup and RaceLog schemas", () => {
  const setup = sampleSetup();
  const log = sampleLog(setup);

  it("parse a world-derived setup and a filled log unchanged", () => {
    expect(RaceSetupSchema.parse(setup)).toEqual(setup);
    expect(RaceLogSchema.parse(log)).toEqual(log);
    expect(logCell(log, "position", 3, 2)).toBe(log.position[3 * log.segments.length + 2]);
  });

  it("reject a log whose arrays do not match runners × segments", () => {
    const bad = { ...log, energy: log.energy.slice(1) };
    expect(() => RaceLogSchema.parse(bad)).toThrow(/cells/);
    const badPhrases = { ...log, phrases: log.phrases.slice(1) };
    expect(() => RaceLogSchema.parse(badPhrases)).toThrow(/phrase/);
  });

  it("a 16-runner 7f log serialises under 8 KB", () => {
    expect(setup.runners).toHaveLength(16);
    expect(log.segments).toHaveLength(9);
    // Logs are ASCII, so string length is byte length (no TextEncoder in the ES2022 lib).
    const bytes = JSON.stringify(log).length;
    expect(bytes).toBeLessThan(8 * 1024);
  });

  it("a 16-runner 2m log stays under 16 KB", () => {
    const long = sampleLog(sampleSetup(16));
    const bytes = JSON.stringify(long).length;
    expect(long.segments).toHaveLength(18);
    expect(bytes).toBeLessThan(16 * 1024);
  });
});
