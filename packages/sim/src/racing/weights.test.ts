import { describe, expect, it } from "vitest";
import { loadWfa } from "../content";
import { generateWorld } from "../generate/world";
import type { Horse, Race } from "../schema";
import {
  allotWeights,
  baseWeight,
  claimsApply,
  formatWeight,
  penaltyFor,
  WEIGHTS,
  weightForAge,
} from "./weights";

const world = generateWorld("42");
const wfa = loadWfa();

type RaceOverrides = Omit<Partial<Race>, "conditions"> & {
  conditions?: Partial<Race["conditions"]>;
};

function raceLike(over: RaceOverrides): Race {
  const base = world.races.find((r) => r.race_type === "handicap") as Race;
  return {
    ...base,
    ...over,
    conditions: { ...base.conditions, ...(over.conditions ?? {}) },
  } as Race;
}

function horseLike(
  over: Partial<Pick<Horse, "sex" | "dob">> & {
    mark?: number | null;
    pattern_wins?: Partial<Horse["state"]["handicap_marks"][number]["pattern_wins"]>;
  },
): Horse {
  const base = world.horses[0] as Horse;
  const record = base.state.handicap_marks[0];
  if (!record) throw new Error("record");
  return {
    ...base,
    sex: over.sex ?? "gelding",
    dob: over.dob ?? "2021-03-01",
    state: {
      ...base.state,
      handicap_marks: [
        {
          ...record,
          mark: over.mark === undefined ? 70 : over.mark,
          pattern_wins: { group1: 0, group2: 0, group3: 0, listed: 0, ...over.pattern_wins },
        },
      ],
    },
  };
}

describe("weightForAge", () => {
  it("gives a three-year-old the table's allowance by month and distance, and nobody else anything", () => {
    expect(weightForAge(wfa, "2026-06-15", 8, 3)).toBe(12);
    expect(weightForAge(wfa, "2026-06-15", 8, 4)).toBe(0);
    expect(weightForAge(wfa, "2026-06-15", 8, 5)).toBe(0);
  });

  it("uses the nearest band at or below the distance and clamps months to the table", () => {
    expect(weightForAge(wfa, "2026-07-01", 9, 3)).toBe(weightForAge(wfa, "2026-07-01", 8, 3));
    expect(weightForAge(wfa, "2026-01-10", 5, 3)).toBe(weightForAge(wfa, "2026-03-10", 5, 3));
    expect(weightForAge(wfa, "2026-12-10", 12, 3)).toBe(weightForAge(wfa, "2026-11-10", 12, 3));
  });

  it("falls with the season and rises with the trip", () => {
    expect(weightForAge(wfa, "2026-04-15", 8, 3)).toBeGreaterThan(
      weightForAge(wfa, "2026-09-15", 8, 3),
    );
    expect(weightForAge(wfa, "2026-06-15", 16, 3)).toBeGreaterThan(
      weightForAge(wfa, "2026-06-15", 5, 3),
    );
  });
});

describe("allotWeights in handicaps", () => {
  const race = raceLike({ race_type: "handicap", pattern_level: null });

  it("gives the top-rated horse 9-7 and a pound less per point, down to the long handicap", () => {
    const horses = [
      { horse: horseLike({ mark: 85 }), claim: 0 },
      { horse: horseLike({ mark: 80 }), claim: 0 },
      { horse: horseLike({ mark: 50 }), claim: 0 },
    ];
    expect(allotWeights(race, "2026-06-15", horses, wfa)).toEqual([
      WEIGHTS.handicapTop,
      WEIGHTS.handicapTop - 5,
      WEIGHTS.longHandicap,
    ]);
  });

  it("honours a top weight set in the conditions and takes claims off", () => {
    const tight = raceLike({ race_type: "handicap", conditions: { top_weight_lb: 130 } });
    const horses = [
      { horse: horseLike({ mark: 85 }), claim: 0 },
      { horse: horseLike({ mark: 80 }), claim: 5 },
    ];
    expect(allotWeights(tight, "2026-06-15", horses, wfa)).toEqual([130, 120]);
  });
});

describe("allotWeights at level weights", () => {
  const maiden = raceLike({
    race_type: "maiden",
    pattern_level: null,
    distance_f: 8,
    conditions: { age: "3yo+", sex: "any", rating_band: null, penalties: null },
  });

  it("starts from 9-7 where older horses run, then weight-for-age and the sex allowance", () => {
    expect(baseWeight(maiden)).toBe(WEIGHTS.levelOpen);
    const horses = [
      { horse: horseLike({ dob: "2022-03-01", sex: "gelding" }), claim: 0 }, // 4yo
      { horse: horseLike({ dob: "2023-03-01", sex: "colt" }), claim: 0 }, // 3yo
      { horse: horseLike({ dob: "2023-03-01", sex: "filly" }), claim: 0 }, // 3yo filly
      { horse: horseLike({ dob: "2021-03-01", sex: "mare" }), claim: 0 }, // 5yo mare
    ];
    const june = allotWeights(maiden, "2026-06-15", horses, wfa);
    expect(june).toEqual([133, 133 - 12, 133 - 12 - 3, 133 - 3]);
  });

  it("uses 9-0 in a single-age race, no weight-for-age, and the conditions' base weight when given", () => {
    const threeYo = raceLike({
      race_type: "conditions",
      conditions: { age: "3yo", sex: "any", penalties: null },
    });
    expect(baseWeight(threeYo)).toBe(WEIGHTS.levelSingleAge);
    const horses = [{ horse: horseLike({ dob: "2023-03-01", sex: "colt" }), claim: 0 }];
    expect(allotWeights(threeYo, "2026-06-15", horses, wfa)).toEqual([126]);
    const custom = raceLike({
      ...threeYo,
      conditions: { ...threeYo.conditions, base_weight_lb: 128 },
    });
    expect(allotWeights(custom, "2026-06-15", horses, wfa)).toEqual([128]);
  });

  it("does not give a filly the allowance in a fillies' race", () => {
    const fillies = raceLike({ ...maiden, conditions: { ...maiden.conditions, sex: "fillies" } });
    const horses = [{ horse: horseLike({ dob: "2022-03-01", sex: "filly" }), claim: 0 }];
    expect(allotWeights(fillies, "2026-06-15", horses, wfa)).toEqual([133]);
  });
});

describe("penalties and claims", () => {
  const table = { group1_win: 6, group2_win: 4, group3_or_listed_win: 3 };

  it("penalises the highest previous win above the race's level, once", () => {
    const listed = raceLike({
      race_type: "listed",
      pattern_level: "listed",
      conditions: { penalties: table },
    });
    expect(penaltyFor(listed, { group1: 1, group2: 1, group3: 0, listed: 2 })).toBe(6);
    expect(penaltyFor(listed, { group1: 0, group2: 1, group3: 0, listed: 2 })).toBe(4);
    expect(penaltyFor(listed, { group1: 0, group2: 0, group3: 1, listed: 0 })).toBe(3);
    // A Listed win carries no penalty in another Listed race.
    expect(penaltyFor(listed, { group1: 0, group2: 0, group3: 0, listed: 3 })).toBe(0);
    const group3 = raceLike({
      race_type: "group",
      pattern_level: "group3",
      conditions: { penalties: table },
    });
    expect(penaltyFor(group3, { group1: 0, group2: 0, group3: 2, listed: 1 })).toBe(0);
    expect(penaltyFor(group3, { group1: 0, group2: 1, group3: 0, listed: 0 })).toBe(4);
  });

  it("a conditions race penalises any pattern win; a Group 1 carries no table", () => {
    const conditions = raceLike({
      race_type: "conditions",
      pattern_level: null,
      conditions: { penalties: table },
    });
    expect(penaltyFor(conditions, { group1: 0, group2: 0, group3: 0, listed: 1 })).toBe(3);
    const group1 = raceLike({
      race_type: "group",
      pattern_level: "group1",
      conditions: { penalties: null },
    });
    expect(penaltyFor(group1, { group1: 2, group2: 0, group3: 0, listed: 0 })).toBe(0);
  });

  it("generated races carry the default table where they should and nowhere else", () => {
    const byType = (type: Race["race_type"]) => world.races.filter((r) => r.race_type === type);
    expect(byType("conditions").every((r) => r.conditions.penalties !== null)).toBe(true);
    expect(byType("listed").every((r) => r.conditions.penalties !== null)).toBe(true);
    expect(byType("handicap").every((r) => r.conditions.penalties === null)).toBe(true);
    expect(byType("maiden").every((r) => r.conditions.penalties === null)).toBe(true);
    const groups = byType("group");
    expect(
      groups
        .filter((r) => r.pattern_level === "group1")
        .every((r) => r.conditions.penalties === null),
    ).toBe(true);
    expect(
      groups
        .filter((r) => r.pattern_level !== "group1")
        .every((r) => r.conditions.penalties !== null),
    ).toBe(true);
  });

  it("claims apply in handicaps and ordinary races, never in pattern or Listed races", () => {
    expect(claimsApply(raceLike({ race_type: "handicap", pattern_level: null }))).toBe(true);
    expect(claimsApply(raceLike({ race_type: "maiden", pattern_level: null }))).toBe(true);
    expect(claimsApply(raceLike({ race_type: "conditions", pattern_level: null }))).toBe(true);
    expect(claimsApply(raceLike({ race_type: "listed", pattern_level: "listed" }))).toBe(false);
    expect(claimsApply(raceLike({ race_type: "group", pattern_level: "group2" }))).toBe(false);
    const listed = raceLike({
      race_type: "listed",
      pattern_level: "listed",
      distance_f: 8,
      conditions: { age: "4yo+", sex: "any", penalties: null },
    });
    const horses = [{ horse: horseLike({ dob: "2021-03-01", sex: "gelding" }), claim: 7 }];
    expect(allotWeights(listed, "2026-06-15", horses, wfa)).toEqual([133]);
  });
});

describe("formatWeight", () => {
  it("writes stones and pounds the racecard way", () => {
    expect(formatWeight(133)).toBe("9-7");
    expect(formatWeight(112)).toBe("8-0");
    expect(formatWeight(126)).toBe("9-0");
    expect(formatWeight(139)).toBe("9-13");
  });
});
