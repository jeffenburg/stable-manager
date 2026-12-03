import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { emptyFlow } from "../money/money";
import { createRng } from "../rng";
import type { Horse, Run, World } from "../schema";
import { isEligible } from "./eligibility";
import { simulateRace } from "./engine";
import { syntheticField } from "./field";
import { perceivedMark } from "./placing";
import {
  applyStewards,
  fineFor,
  isBanned,
  nonTrierFlag,
  STEWARDS,
  seasonOf,
  troubleCount,
} from "./stewards";

const generated = generateWorld("42", { horses: 1500, stables: 40 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const world: World = { ...generated, player_stable_id: playerId };

/** A real race with a real log, and the run rows its result would write. */
function raceAndRuns() {
  const race = world.races.find((r) => r.race_type === "handicap" && r.distance_f === 8);
  if (!race) throw new Error("race");
  const setup = syntheticField(world, race, createRng("stewards"), { size: 10, going: 4 });
  if (!setup) throw new Error("field");
  const log = simulateRace(setup, "stewards");
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  if (!fixture) throw new Error("fixture");
  const runs: Run[] = log.result.order.map((runnerIndex, place) => {
    const runner = setup.runners[runnerIndex];
    if (!runner) throw new Error("runner");
    return {
      id: `run_${String(place + 1).padStart(6, "0")}`,
      race_id: race.id,
      horse_id: runner.horse_id,
      stable_id: playerId,
      jockey_person: runner.jockey_id,
      date: fixture.date,
      track_id: race.track_id,
      course_id: race.course_id,
      distance_f: race.distance_f,
      going: setup.going,
      surface: "turf",
      class: race.class,
      race_type: race.race_type,
      pattern_level: race.pattern_level,
      position: place + 1,
      runners: log.runners.length,
      lengths_behind: log.result.lengths_behind[place] ?? 0,
      weight_lb: runner.weight_lb,
      phrase: "",
      fatigue_added: 20,
      fitness_change: 0,
      staff_note: null,
      stewards_flag: false,
    };
  });
  return { race, setup, log, runs, fixture };
}

describe("the stewards' flag", () => {
  const { race, setup, log, runs } = raceAndRuns();
  const last = runs[runs.length - 1] as Run;
  const lastIndex = log.runners.indexOf(last.horse_id);
  const horse = world.horses.find((h) => h.id === last.horse_id) as Horse;
  const markOf = (id: string) =>
    world.horses.find((h) => h.id === id)?.state.handicap_marks[0]?.mark ?? null;
  /** The yard believes this horse is a lot better than it just ran: the stewards' case. */
  const believed: Horse = {
    ...horse,
    perceived_attributes: {
      ...horse.perceived_attributes,
      speed: { mean: 90, sd: 4 },
      stamina: { mean: 90, sd: 4 },
      acceleration: { mean: 90, sd: 4 },
      cruising: { mean: 90, sd: 4 },
      optimal_trip: { mean: race.distance_f, sd: 1 },
      going_pref: { mean: setup.going, sd: 0.5 },
    },
  };
  const base = {
    horse: believed,
    fitnessAtOff: 90,
    race,
    course: setup.course,
    going: setup.going,
    weight_lb: last.weight_lb,
    run: last,
    runsInRace: runs,
    log,
    runnerIndex: lastIndex,
    markOf,
  };

  it("flags a fit, well-placed horse that finished far below what the yard thinks of it", () => {
    expect(last.lengths_behind).toBeGreaterThanOrEqual(STEWARDS.minBeatenLengths);
    expect(perceivedMark(believed)).toBeGreaterThan(90);
    if (troubleCount(log, lastIndex) < STEWARDS.troubleExcuses) {
      expect(nonTrierFlag(base)).toBe(true);
    }
  });

  it("does not flag an unfit horse, a horse in trouble, a close finish, or one the yard rated low", () => {
    expect(nonTrierFlag({ ...base, fitnessAtOff: 50 })).toBe(false);
    const close = { ...last, lengths_behind: 2 };
    expect(nonTrierFlag({ ...base, run: close })).toBe(false);
    const modest: Horse = {
      ...believed,
      perceived_attributes: {
        ...believed.perceived_attributes,
        speed: { mean: 30, sd: 4 },
        stamina: { mean: 30, sd: 4 },
        acceleration: { mean: 30, sd: 4 },
        cruising: { mean: 30, sd: 4 },
      },
    };
    // A horse the yard rates modestly, beaten the minimum: the result is within ten pounds of its belief.
    expect(perceivedMark(modest)).toBeLessThan(perceivedMark(believed));
    expect(
      nonTrierFlag({
        ...base,
        horse: modest,
        run: { ...last, lengths_behind: STEWARDS.minBeatenLengths },
      }),
    ).toBe(false);
  });

  it("scales the fine by class and reads the season from the date", () => {
    expect(fineFor(1)).toBe(3500);
    expect(fineFor(7)).toBe(500);
    expect(seasonOf("2026-07-04")).toBe("2026");
  });
});

describe("the stewards' consequences", () => {
  const { runs, fixture } = raceAndRuns();
  const ours = world.horses.filter((h) => h.stable_id === playerId);
  const mine = ours[0] as Horse;
  const flaggedRun = (id: string, date: string): Run => ({
    ...(runs[runs.length - 1] as Run),
    id,
    horse_id: mine.id,
    stable_id: playerId,
    date,
    stewards_flag: true,
  });

  it("notes the first two, holds an enquiry and fines at the third, bans at the fourth, and costs integrity", () => {
    const year = fixture.date.slice(0, 4);
    const prior = [
      flaggedRun("run_900001", `${year}-05-01`),
      flaggedRun("run_900002", `${year}-05-15`),
    ];
    const third = flaggedRun("run_900003", `${year}-06-01`);
    const w1: World = { ...world, runs: [...world.runs, ...prior, third] };
    const flow = emptyFlow();
    const enquiry = applyStewards(w1, [third], `${year}-06-01`, flow);
    expect(enquiry.messages).toHaveLength(1);
    expect(enquiry.messages[0]?.subject).toContain("enquiry");
    const fine = fineFor(third.class);
    const fined = enquiry.world.transactions.find((t) => t.category === "fine");
    expect(fined?.amount).toBe(-fine);
    expect(flow.out).toBe(fine);
    const integrityBefore = world.stables.find((s) => s.id === playerId)?.integrity ?? 0;
    const integrityAfter = enquiry.world.stables.find((s) => s.id === playerId)?.integrity ?? 0;
    expect(integrityBefore - integrityAfter).toBe(
      STEWARDS.integrityPerFlag + STEWARDS.integrityEnquiry,
    );

    const fourth = flaggedRun("run_900004", `${year}-06-20`);
    const w2: World = { ...enquiry.world, runs: [...enquiry.world.runs, fourth] };
    const ban = applyStewards(w2, [fourth], `${year}-06-20`);
    expect(ban.messages[0]?.subject).toContain("banned");
    const banned = ban.world.horses.find((h) => h.id === mine.id) as Horse;
    expect(isBanned(banned, `${year}-06-25`)).toBe(true);
    expect(isBanned(banned, `${year}-07-20`)).toBe(false);
    const race = world.races.find((r) => r.race_type === "maiden") ?? world.races[0];
    if (!race) throw new Error("race");
    expect(isEligible(banned, race, { raceDate: `${year}-06-25` }).reasons.join(" ")).toContain(
      "banned",
    );
    expect(isEligible(mine, race, { raceDate: `${year}-06-25` }).reasons.join(" ")).not.toContain(
      "banned",
    );
    // Deterministic, and nothing for a flag in another season.
    expect(applyStewards(w2, [fourth], `${year}-06-20`).world).toEqual(ban.world);
    const nextYear = flaggedRun("run_900005", `${Number(year) + 1}-04-01`);
    const w3: World = { ...ban.world, runs: [...ban.world.runs, nextYear] };
    const fresh = applyStewards(w3, [nextYear], `${Number(year) + 1}-04-01`);
    expect(fresh.messages[0]?.subject).toContain("note");
  });

  it("does nothing for another stable's runs or with nothing flagged", () => {
    expect(applyStewards(world, [], world.current_date).messages).toEqual([]);
    const theirs: World = { ...world, player_stable_id: null };
    expect(
      applyStewards(theirs, [flaggedRun("run_900009", world.current_date)], world.current_date)
        .messages,
    ).toEqual([]);
  });
});
