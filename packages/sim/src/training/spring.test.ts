import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { Horse, World } from "../schema";
import { setRegime } from "./regimes";
import { SPRING, SPRING_SUBJECT, springReports, springWords } from "./spring";

const base = startPlayerStable(generateWorld("42"));
const playerId = base.player_stable_id as string;
// A Monday in February of the year the 2024 crop turns three.
const monday = "2027-02-01";
const three = base.horses.find((h) => h.dob.startsWith("2024") && h.status === "in_training");
const older = base.horses.find((h) => h.dob.startsWith("2021") && h.status === "in_training");
if (!three || !older) throw new Error("no horses");
const ours = (h: Horse): Horse => ({ ...h, stable_id: playerId });
const world: World = setRegime(
  setRegime(
    {
      ...base,
      current_date: monday,
      horses: base.horses.map((h) => (h.id === three.id || h.id === older.id ? ours(h) : h)),
    },
    three.id,
    { kind: "work", gallop: "sustained" },
  ),
  older.id,
  { kind: "work", gallop: "sustained" },
);

describe("the spring report (7 Dec 2026)", () => {
  it("looks at a three-year-old in work on a February Monday, once a year, and moves the read", () => {
    const after = springReports(world, monday);
    const notes = after.messages.slice(world.messages.length);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.horse_id).toBe(three.id);
    expect(notes[0]?.subject).toBe(`${SPRING_SUBJECT}: ${three.name}`);
    const before = world.horses.find((h) => h.id === three.id)?.perceived_attributes;
    const now = after.horses.find((h) => h.id === three.id)?.perceived_attributes;
    expect(now?.speed.sd).toBeLessThanOrEqual(before?.speed.sd ?? 0);
    expect(now?.speed).not.toEqual(before?.speed);
    // Once a year; the same on a second run; nothing on a Tuesday or in May.
    expect(springReports(after, "2027-02-08")).toBe(after);
    expect(springReports(world, monday)).toEqual(after);
    expect(springReports(world, "2027-02-02")).toBe(world);
    expect(springReports({ ...world, current_date: "2027-05-03" }, "2027-05-03")).toEqual({
      ...world,
      current_date: "2027-05-03",
    });
  });

  it("waits for proper work until the last weeks before the turf, then looks at any in work", () => {
    const easy = setRegime(world, three.id, { kind: "routine", gallop: null });
    expect(springReports(easy, monday)).toBe(easy);
    const late = { ...easy, current_date: "2027-03-22" };
    expect(springReports(late, "2027-03-22").messages.length).toBe(late.messages.length + 1);
    const out = setRegime(late, three.id, { kind: "turned_out", gallop: null });
    expect(springReports(out, "2027-03-22")).toBe(out);
  });

  it("says how the horse worked against what the yard expected, and a word on the trip", () => {
    const filly = { ...three, sex: "filly" as const, name: "Test Filly" };
    expect(springWords(filly, SPRING.well, 0)).toContain("done really well");
    expect(springWords(filly, SPRING.better, 0)).toContain("has trained on");
    expect(springWords(filly, 0, 0)).toContain("much as she was");
    expect(springWords(filly, -SPRING.better, 0)).toContain("hasn't come on");
    expect(springWords(filly, -SPRING.well, 0)).toContain("not sure Test Filly has trained on");
    expect(springWords(filly, 0, SPRING.tripTilt)).toContain("want further");
    expect(springWords(filly, 0, -SPRING.tripTilt)).toContain("quicker than ever");
  });
});
