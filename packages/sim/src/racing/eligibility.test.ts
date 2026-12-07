import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { Horse, Race, RaceConditions } from "../schema";
import { isEligible, plannedFor } from "./eligibility";

const world = generateWorld("42");
const baseHorse: Horse = (() => {
  const h = world.horses.find((x) => x.sex === "gelding" && x.dob.startsWith("2022"));
  if (!h) throw new Error("fixture horse");
  return h;
})();
const baseRace: Race = (() => {
  const r = world.races.find((x) => x.race_type === "handicap");
  if (!r) throw new Error("fixture race");
  return r;
})();

const raceDate = "2026-06-13";

interface HorseOverrides extends Partial<Omit<Horse, "state">> {
  mark?: number | null;
  runs?: number;
  wins?: number;
}

function horse(over: HorseOverrides = {}): Horse {
  const { mark, runs, wins, ...rest } = over;
  return {
    ...baseHorse,
    ...rest,
    state: {
      ...baseHorse.state,
      handicap_marks: [
        {
          jurisdiction: "GB",
          code: "flat",
          mark: mark === undefined ? 70 : mark,
          runs_count: runs ?? 8,
          wins: wins ?? 1,
          pattern_wins: { group1: 0, group2: 0, group3: 0, listed: 0 },
          last_assessed: null,
          history: [],
        },
      ],
    },
  };
}

interface RaceOverrides extends Partial<Omit<Race, "conditions">> {
  conditions?: Partial<RaceConditions>;
}

function race(over: RaceOverrides = {}): Race {
  const { conditions, ...rest } = over;
  return { ...baseRace, ...rest, conditions: { ...baseRace.conditions, ...(conditions ?? {}) } };
}

const open: Partial<RaceConditions> = { sex: "any", rating_band: null };

describe("isEligible", () => {
  it("passes a sound horse that fits age, sex and band", () => {
    const r = race({
      race_type: "handicap",
      conditions: { age: "4yo+", sex: "any", rating_band: { min: 0, max: 85 } },
    });
    expect(isEligible(horse({ dob: "2022-03-01" }), r, { raceDate })).toEqual({
      eligible: true,
      reasons: [],
    });
  });

  it("checks age on the race date", () => {
    const twoYo = race({ race_type: "maiden", conditions: { ...open, age: "2yo" } });
    const juvenile = horse({ dob: "2024-03-01", mark: null, runs: 0, wins: 0 });
    const threeYo = horse({ dob: "2023-03-01", mark: null, runs: 0, wins: 0 });
    expect(isEligible(juvenile, twoYo, { raceDate }).eligible).toBe(true);
    expect(isEligible(threeYo, twoYo, { raceDate }).reasons).toEqual(["two-year-olds only"]);
    const fourPlus = race({ race_type: "conditions", conditions: { ...open, age: "4yo+" } });
    expect(isEligible(horse({ dob: "2023-03-01" }), fourPlus, { raceDate }).reasons).toContain(
      "four-year-olds and up",
    );
  });

  it("checks sex restrictions", () => {
    const fillies = race({
      race_type: "conditions",
      conditions: { ...open, age: "3yo+", sex: "fillies" },
    });
    expect(isEligible(horse({ sex: "gelding" }), fillies, { raceDate }).reasons).toContain(
      "fillies only",
    );
    expect(isEligible(horse({ sex: "filly" }), fillies, { raceDate }).eligible).toBe(true);
    const fm = race({
      race_type: "conditions",
      conditions: { ...open, age: "3yo+", sex: "fillies_and_mares" },
    });
    expect(isEligible(horse({ sex: "mare" }), fm, { raceDate }).eligible).toBe(true);
    const cg = race({
      race_type: "conditions",
      conditions: { ...open, age: "3yo+", sex: "colts_and_geldings" },
    });
    expect(isEligible(horse({ sex: "filly" }), cg, { raceDate }).reasons).toContain(
      "colts and geldings only",
    );
  });

  it("applies the handicap band and the three-run rule", () => {
    const hcp = race({
      race_type: "handicap",
      conditions: { age: "3yo+", sex: "any", rating_band: { min: 0, max: 65 } },
    });
    expect(isEligible(horse({ mark: 70 }), hcp, { raceDate }).reasons).toEqual([
      "rated 70, band 0–65",
    ]);
    expect(isEligible(horse({ mark: 60 }), hcp, { raceDate }).eligible).toBe(true);
    expect(isEligible(horse({ mark: null, runs: 1 }), hcp, { raceDate }).reasons).toEqual([
      "no OR yet (1 of 3 runs)",
    ]);
  });

  it("keeps winners out of maidens and limits novices", () => {
    const maiden = race({ race_type: "maiden", conditions: { ...open, age: "3yo+" } });
    expect(isEligible(horse({ wins: 1 }), maiden, { raceDate }).reasons).toEqual(["has won"]);
    expect(isEligible(horse({ wins: 0 }), maiden, { raceDate }).eligible).toBe(true);
    const novice = race({
      race_type: "novice",
      conditions: { ...open, age: "3yo+", novice_max_wins: 2 },
    });
    expect(isEligible(horse({ wins: 2 }), novice, { raceDate }).eligible).toBe(true);
    expect(isEligible(horse({ wins: 3 }), novice, { raceDate }).reasons).toEqual([
      "won 3 times, novices allow 2",
    ]);
  });

  it("rules out horses that are not in training and lists every reason", () => {
    const fillies2yo = race({
      race_type: "handicap",
      conditions: { age: "2yo", sex: "fillies", rating_band: { min: 0, max: 60 } },
    });
    const e = isEligible(
      horse({ status: "injured", sex: "gelding", dob: "2021-01-01", mark: 90 }),
      fillies2yo,
      { raceDate },
    );
    expect(e.eligible).toBe(false);
    expect(e.reasons).toEqual([
      "injured",
      "two-year-olds only",
      "fillies only",
      "rated 90, band 0–60",
    ]);
  });

  it("finds at least one eligible horse for the first stable somewhere in the season", () => {
    const stable = world.stables[0];
    if (!stable) throw new Error("fixture stable");
    const mine = world.horses.filter((h) => h.stable_id === stable.id);
    const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
    const anyEligible = world.races.some((r) =>
      mine.some(
        (h) => isEligible(h, r, { raceDate: fixtures.get(r.fixture_id) ?? raceDate }).eligible,
      ),
    );
    expect(anyEligible).toBe(true);
  });
});

describe("plannedFor (7 Dec 2026)", () => {
  it("counts an injured horse as in training on a day after it heals", () => {
    const w = generateWorld("42", { horses: 120, stables: 6 });
    const h = w.horses.find((x) => x.status === "in_training");
    if (!h) throw new Error("no horse");
    const hurt = {
      ...h,
      status: "injured" as const,
      state: {
        ...h.state,
        injuries: [
          {
            type: "knock" as const,
            severity: 1,
            started: "2026-05-01",
            days_out: 10,
            recurrence_risk: 0.1,
            permanent_effects: {},
          },
        ],
      },
    };
    expect(plannedFor(hurt, "2026-05-05", "2026-05-01").status).toBe("injured");
    expect(plannedFor(hurt, "2026-05-11", "2026-05-01").status).toBe("in_training");
    expect(plannedFor(h, "2026-05-05", "2026-05-01")).toBe(h);
  });
});
