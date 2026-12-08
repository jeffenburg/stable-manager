import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { Run, World } from "../schema";
import { earningsBySeason, horseEarnings, yardEarnings } from "./earnings";

describe("prize money by season (7 Dec 2026)", () => {
  const base = startPlayerStable(generateWorld("42", { horses: 200, stables: 8 }));
  const playerId = base.player_stable_id as string;
  const horse = base.horses.find((h) => h.stable_id === playerId) ?? base.horses[0];
  const race = base.races[0];
  if (!horse || !race) throw new Error("setup");
  const run = (id: string, date: string, position: number): Run => ({
    id,
    race_id: race.id,
    horse_id: horse.id,
    stable_id: playerId,
    jockey_person: "person_00001",
    date,
    track_id: race.track_id,
    course_id: race.course_id,
    distance_f: race.distance_f,
    going: 4,
    surface: "turf",
    class: race.class,
    race_type: race.race_type,
    pattern_level: race.pattern_level,
    position,
    runners: 8,
    lengths_behind: position === 1 ? 0 : 2,
    weight_lb: 130,
    phrase: "kept on",
    fatigue_added: 28,
    fitness_change: 1,
    staff_note: null,
    stewards_flag: false,
  });
  const world: World = {
    ...base,
    runs: [
      run("run_a", "2026-05-01", 1),
      run("run_b", "2026-08-01", 3),
      run("run_c", "2027-05-01", 1),
      run("run_d", "2027-06-01", 7),
    ],
  };

  it("splits runs, wins and prize money by year, latest first, and adds up to the career", () => {
    const seasons = earningsBySeason(world, horse.id);
    expect(seasons.map((s) => s.year)).toEqual([2027, 2026]);
    expect(seasons.map((s) => [s.runs, s.wins])).toEqual([
      [2, 1],
      [2, 1],
    ]);
    expect(seasons.reduce((n, s) => n + s.won, 0)).toBe(horseEarnings(world, horse.id));
    expect(seasons.reduce((n, s) => n + s.net, 0)).toBe(yardEarnings(world, horse.id));
    expect(earningsBySeason(world, "nope")).toEqual([]);
  });
});
