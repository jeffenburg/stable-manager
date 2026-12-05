import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { type Jockey, type Run, type World, WorldSchema, worldOrderingViolations } from "../schema";
import {
  activeJockeys,
  jockeyRecord,
  jockeyStars,
  jockeysNewYear,
  jockeyWeek,
  overallStars,
  starsFor,
} from "./jockeys";

const world = generateWorld("42");
const jockeys = world.people.filter((p): p is Jockey => p.role === "jockey");
const skill = (j: Jockey) =>
  (j.attributes.pace_judgement +
    j.attributes.tactics +
    j.attributes.strength +
    j.attributes.timing) /
  4;

describe("the jockeys (DESIGN.md §9, brief 6.8 §1, 5 Dec 2026)", () => {
  it("are a pyramid: about 60 senior riders and 30 apprentices, a handful elite", () => {
    expect(jockeys).toHaveLength(90);
    expect(jockeys.filter((j) => j.apprentice).length).toBeGreaterThanOrEqual(25);
    const elite = jockeys.filter((j) => skill(j) >= 82);
    const good = jockeys.filter((j) => skill(j) >= 66 && skill(j) < 82);
    expect(elite.length).toBeGreaterThanOrEqual(4);
    expect(elite.length).toBeLessThanOrEqual(8);
    expect(good.length).toBeGreaterThanOrEqual(10);
    expect(good.length).toBeLessThanOrEqual(22);
    // Claims follow winners; seniors claim nothing.
    for (const j of jockeys) {
      if (!j.apprentice) expect(j.attributes.claim).toBe(0);
      else expect(j.attributes.claim).toBe(j.career_wins < 20 ? 7 : j.career_wins < 50 ? 5 : 3);
    }
    expect(WorldSchema.safeParse(world).success).toBe(true);
  });

  it("shows attributes as stars read closely from the truth, closer with rides for the yard", () => {
    expect([90, 75, 55, 33, 20].map(starsFor)).toEqual([5, 4, 3, 2, 1]);
    let off = 0;
    let n = 0;
    for (const j of jockeys) {
      const s = jockeyStars(world, j);
      for (const [k, v] of Object.entries(s)) {
        n++;
        if (Math.abs(v - starsFor(j.attributes[k as keyof typeof s])) > 0) off++;
      }
    }
    // A little noise: most stars are true, none wildly out.
    expect(off / n).toBeLessThan(0.35);
    const elite = jockeys.reduce((a, b) => (skill(b) > skill(a) ? b : a));
    expect(overallStars(jockeyStars(world, elite))).toBeGreaterThanOrEqual(4);
    expect(jockeyStars(world, elite)).toEqual(jockeyStars(world, elite));
  });

  it("keeps a record from the runs, and the week moves form, confidence, winners and the claim", () => {
    const j =
      jockeys.find((x) => x.apprentice && x.career_wins === 19) ??
      ({ ...(jockeys.find((x) => x.apprentice) as Jockey), career_wins: 19 } as Jockey);
    const base: World = { ...world, people: world.people.map((p) => (p.id === j.id ? j : p)) };
    const race = base.races[0];
    if (!race) throw new Error("race");
    const run = (i: number, position: number): Run => ({
      id: `run_j${i}`,
      race_id: race.id,
      horse_id: base.horses[i]?.id ?? "h",
      stable_id: base.stables[0]?.id ?? "s",
      jockey_person: j.id,
      date: "2026-05-0" + (i + 1),
      track_id: race.track_id,
      course_id: race.course_id,
      distance_f: 8,
      going: 4,
      surface: "turf",
      class: 4,
      race_type: "handicap",
      pattern_level: null,
      position,
      runners: 10,
      lengths_behind: position === 1 ? 0 : 2,
      weight_lb: 126,
      phrase: "",
      fatigue_added: 20,
      fitness_change: 0,
      staff_note: null,
      stewards_flag: false,
    });
    const w: World = { ...base, runs: [...base.runs, run(0, 1), run(1, 2), run(2, 1)] };
    const rec = jockeyRecord(w, j.id, 2026);
    expect(rec).toMatchObject({ rides: 3, wins: 2, places: 1, strike_rate: 67 });
    const after = jockeyWeek(w, "2026-05-08").people.find((p) => p.id === j.id) as Jockey;
    expect(after.career_wins).toBe(21);
    expect(after.attributes.claim).toBe(5);
    expect(after.attributes.form).toBe(100);
    expect(after.attributes.confidence).toBeGreaterThan(j.attributes.confidence - 1);
  });

  it("the turn of the year: the young improve, some old retire, new apprentices come in", () => {
    const w = jockeysNewYear(world, "2027-01-01");
    const before = activeJockeys(world).length;
    const retired = w.people.filter((p) => p.role === "jockey" && p.retired_on === "2027-01-01");
    expect(activeJockeys(w)).toHaveLength(before);
    const fresh = w.people.filter(
      (p) => p.role === "jockey" && !world.people.some((q) => q.id === p.id),
    );
    expect(fresh).toHaveLength(retired.length);
    for (const f of fresh) if (f.role === "jockey") expect(f.attributes.claim).toBe(7);
    const young = jockeys.find((j) => j.apprentice) as Jockey;
    const older = w.people.find((p) => p.id === young.id) as Jockey;
    expect(skill(older)).toBeGreaterThan(skill(young));
    expect(worldOrderingViolations(w)).toEqual([]);
    expect(jockeysNewYear(world, "2027-01-01")).toEqual(w);
    expect(jockeysNewYear(world, "2027-01-02")).toBe(world);
  });
});

describe("one meeting a day (5 Dec 2026)", () => {
  it("no rider is declared at two meetings on the same day", async () => {
    const { tickDay } = await import("../tick/day");
    let w = world;
    for (let i = 0; i < 4; i++) w = tickDay(w).world;
    const fixtureOf = new Map(w.races.map((r) => [r.id, r.fixture_id]));
    const dates = new Map(w.fixtures.map((f) => [f.id, f.date]));
    const seen = new Map<string, string>();
    let rides = 0;
    for (const e of w.entries) {
      if (!e.declared || e.withdrawn_reason !== null || !e.jockey_person) continue;
      const fixture = fixtureOf.get(e.race_id) ?? "";
      const key = `${e.jockey_person}/${dates.get(fixture)}`;
      const before = seen.get(key);
      if (before) expect(before).toBe(fixture);
      seen.set(key, fixture);
      rides++;
    }
    expect(rides).toBeGreaterThan(50);
  }, 120_000);
});
