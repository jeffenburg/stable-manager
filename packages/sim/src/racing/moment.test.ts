import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { Horse, Race, Run, World } from "../schema";
import { MOMENT, momentFor } from "./moment";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };
const distribution = start.jurisdictions[0]?.rules.prize_distribution ?? [0.6, 0.2, 0.1, 0.05];
const horsesBefore = new Map(start.horses.map((h) => [h.id, h]));
const mine = start.horses.find(
  (h) => h.stable_id === playerId && h.status === "in_training",
) as Horse;
const g1 = start.races.find((r) => r.pattern_level === "group1") as Race;
const listed = start.races.find((r) => r.pattern_level === "listed") as Race;
const seller = start.races.find((r) => r.race_type === "seller") as Race;
const classFive = start.races.find((r) => r.race_type === "handicap" && r.class === 5) as Race;
const trackPrestige = (race: Race) =>
  start.tracks.find((t) => t.id === race.track_id)?.prestige ?? 3;

/** A field of n runs in a race; ours finishes `position`, the rest fill in around it. */
function field(
  race: Race,
  horse: Horse,
  position: number,
  n = 10,
  date = start.current_date,
): Run[] {
  const others = start.horses
    .filter((h) => h.id !== horse.id && h.stable_id && h.stable_id !== playerId)
    .slice(0, n - 1);
  const ids = [horse.id, ...others.map((h) => h.id)];
  const order = [...ids];
  order.splice(0, 1);
  order.splice(position - 1, 0, horse.id);
  return order.map((id, i) => ({
    id: `run_t${i}`,
    race_id: race.id,
    horse_id: id,
    stable_id: horsesBefore.get(id)?.stable_id ?? "x",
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
    position: i + 1,
    runners: n,
    lengths_behind: i * 1.5,
    weight_lb: 126,
    phrase: "",
    fatigue_added: 25,
    fitness_change: 0,
    staff_note: null,
    stewards_flag: false,
  }));
}
const weigh = (world: World, race: Race, runs: Run[]) =>
  momentFor({
    world,
    race,
    run: runs.find((r) => r.horse_id === mine.id) as Run,
    runsInRace: runs,
    horsesBefore,
    trackPrestige: trackPrestige(race),
    prizeDistribution: distribution,
  });

describe("the moment's weight", () => {
  it("a first winner is at least a good day; a Group 1 win is a career day", () => {
    const first = weigh(start, classFive, field(classFive, mine, 1));
    expect(first.reasons).toContain("first_winner");
    expect(["pleased", "big_day", "career_day"]).toContain(first.tier);
    const big = weigh(start, g1, field(g1, mine, 1));
    expect(big.tier).toBe("career_day");
    expect(big.reasons).toEqual(expect.arrayContaining(["group_one", "first_pattern_winner"]));
    expect(big.prize).toBe(Math.round(g1.prize_fund * (distribution[0] ?? 0)));
  });

  it("the brief's filly: second for the yard's biggest prize in a Listed trial is a big day; a seller win after it is routine", () => {
    // A yard with a modest record: one small win in the book.
    const prior = field(classFive, mine, 1, 8, "2026-05-01");
    const yard: World = { ...start, runs: [...start.runs, ...prior] };
    const placed = weigh(yard, listed, field(listed, mine, 2));
    expect(placed.reasons).toEqual(
      expect.arrayContaining(["first_pattern_place", "biggest_prize"]),
    );
    expect(placed.tier).toBe("big_day");
    expect(placed.previous_best_prize).toBe(
      Math.round(classFive.prize_fund * (distribution[0] ?? 0)),
    );
    const later: World = {
      ...yard,
      runs: [...yard.runs, ...field(listed, mine, 2, 10, "2026-06-01")],
    };
    const sellerWin = weigh(later, seller, field(seller, mine, 1));
    expect(sellerWin.tier).toBe("routine");
  });

  it("a horse expected to win and beaten out of the places is a blow, worse at a pattern meeting", () => {
    // Make ours the best on paper: a high mark against a weak field.
    const strong: Horse = {
      ...mine,
      perceived_attributes: {
        ...mine.perceived_attributes,
        speed: { mean: 95, sd: 3 },
        stamina: { mean: 95, sd: 3 },
        acceleration: { mean: 95, sd: 3 },
        cruising: { mean: 95, sd: 3 },
      },
    };
    const before = new Map(horsesBefore);
    before.set(mine.id, strong);
    const runs = field(classFive, mine, 8);
    const flop = momentFor({
      world: start,
      race: classFive,
      run: runs.find((r) => r.horse_id === mine.id) as Run,
      runsInRace: runs,
      horsesBefore: before,
      trackPrestige: 3,
      prizeDistribution: distribution,
    });
    expect(flop.blow).toBeGreaterThanOrEqual(2);
    expect(flop.reasons).toContain("expected_to_win");
    const bigFlop = momentFor({
      world: start,
      race: g1,
      run: field(g1, mine, 8).find((r) => r.horse_id === mine.id) as Run,
      runsInRace: field(g1, mine, 8),
      horsesBefore: before,
      trackPrestige: 5,
      prizeDistribution: distribution,
    });
    expect(bigFlop.blow).toBe(3);
  });

  it("reads the market when the runs carry prices: a long shot placed is a surprise, a beaten favourite a blow", () => {
    // Ours the 33/1 outsider of ten, home second: the market said tenth.
    const outsider = field(classFive, mine, 2).map((r) => ({
      ...r,
      sp: r.horse_id === mine.id ? 34 : 4 + r.position,
    }));
    const surprise = weigh(start, classFive, outsider);
    expect(surprise.surprise).toBe(2);
    expect(surprise.reasons).toContain("far_outran_expectation");
    // Ours the even-money favourite, beaten eighth of ten: a blow, with no help from the marks.
    const flop = field(classFive, mine, 8).map((r) => ({
      ...r,
      sp: r.horse_id === mine.id ? 2 : 6 + r.position,
    }));
    const blow = weigh(start, classFive, flop);
    expect(blow.blow).toBeGreaterThanOrEqual(2);
    expect(blow.reasons).toContain("expected_to_win");
    // Without prices the moment falls back to the marks and still weighs.
    expect(weigh(start, classFive, field(classFive, mine, 8)).weight).toBeGreaterThanOrEqual(0);
  });

  it("is pure", () => {
    const a = weigh(start, g1, field(g1, mine, 1));
    const b = weigh(start, g1, field(g1, mine, 1));
    expect(a).toEqual(b);
    expect(MOMENT.careerDayAt).toBeGreaterThan(MOMENT.bigDayAt);
  });
});
