import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import { paperPieces } from "../paper/paper";
import { type Run, type World, WorldSchema } from "../schema";
import { registerPlayer } from "../start/player";
import { addDays } from "../time/date";
import {
  marginWords,
  REVIEW_ACTION,
  reviewOf,
  seasonReviewDay,
  turfEndDate,
  yearEndNote,
  yearNumbers,
} from "./review";

const base = registerPlayer(startPlayerStable(generateWorld("42")), {
  name: "Mark Knight",
  stable_name: "Knight Lodge",
  region: "newmarket",
  silks: {
    body: "sash",
    body_colour: "royal blue",
    body_colour_2: "white",
    sleeves: "plain",
    sleeve_colour: "royal blue",
    cap: "plain",
    cap_colour: "white",
  },
});
const playerId = base.player_stable_id as string;
const year = Number(base.current_date.slice(0, 4));
const end = turfEndDate(base, year) as string;

const dates = new Map(base.fixtures.map((f) => [f.id, f.date]));
/** Twelve summer races of this year, one a week or so. */
const summer = base.races
  .filter((r) => {
    const d = dates.get(r.fixture_id) ?? "";
    return d >= `${year}-06-01` && d <= `${year}-08-31`;
  })
  .filter((_, i) => i % 40 === 0)
  .slice(0, 12);
// Any of the world's horses: the review reads whoever ran in our name.
const ourHorses = base.horses.filter((h) => h.status === "in_training").slice(0, 6);

/** Twelve runs of ours this summer: three winners, three seconds, six well beaten. */
function withSeason(world: World): World {
  const ours: Run[] = summer.map((race, i) => ({
    id: `run_review_${String(i).padStart(3, "0")}`,
    race_id: race.id,
    horse_id: ourHorses[i % Math.max(1, ourHorses.length)]?.id ?? "horse_x",
    stable_id: playerId,
    jockey_person: "person_000001",
    date: dates.get(race.fixture_id) ?? `${year}-07-01`,
    track_id: race.track_id,
    course_id: race.course_id,
    distance_f: race.distance_f,
    going: 4,
    surface: "turf",
    class: race.class,
    race_type: race.race_type,
    pattern_level: race.pattern_level,
    position: i < 3 ? 1 : i < 6 ? 2 : 6,
    runners: 10,
    lengths_behind: i < 3 ? 0 : i < 6 ? 0.25 : 8,
    weight_lb: 126,
    phrase: "",
    fatigue_added: 20,
    fitness_change: 0,
    staff_note: null,
    stewards_flag: false,
  }));
  return { ...world, runs: [...world.runs, ...ours].sort((a, b) => (a.id < b.id ? -1 : 1)) };
}

describe("the turf season's review (DESIGN.md §14, 5 Dec 2026)", () => {
  it("finds the last turf meeting in the autumn", () => {
    expect(end > `${year}-10-15`).toBe(true);
    expect(end < `${year}-12-01`).toBe(true);
  });

  it("comes the day after the last turf meeting, once, with a message to open it", () => {
    const w0 = withSeason(base);
    expect(seasonReviewDay(w0, end)).toBe(w0);
    const day = addDays(end, 1);
    const w = seasonReviewDay(w0, day);
    const review = reviewOf(w, year);
    if (!review) throw new Error("no review");
    expect(review.numbers.runs).toBe(12);
    expect(review.numbers.wins).toBe(3);
    expect(review.numbers.places).toBe(3);
    expect(review.numbers.strike_rate).toBe(25);
    expect(review.last).toBeNull();
    expect(review.table.position).toBeGreaterThanOrEqual(1);
    // Only our runs in this made-up season, so the table is us alone.
    expect(review.table.of).toBeGreaterThanOrEqual(1);
    expect(review.stories.length).toBeGreaterThan(0);
    expect(review.stories.length).toBeLessThanOrEqual(3);
    expect(review.next.sale_date.startsWith(`${year + 1}-10`)).toBe(true);
    const m = w.messages.find((x) => x.actions.includes(REVIEW_ACTION));
    expect(m?.kind).toBe("season_review");
    // The only yard with runs this made-up year: the tier rises, with the office's message.
    expect(review.tier).toMatchObject({ tier: "champion", before: "licensed", rank: 1 });
    expect(w.player?.tier).toBe("champion");
    expect(w.messages.at(-1)?.subject).toBe("The yard is now Champion");
    expect(m?.actions).toEqual([REVIEW_ACTION]);
    expect(m?.subject).toBe(`The ${year} turf season`);
    expect(WorldSchema.safeParse(w).success).toBe(true);
    // Once a year, and the same from the same world.
    expect(seasonReviewDay(w, addDays(day, 1))).toBe(w);
    expect(seasonReviewDay(w0, day)).toEqual(w);
    // A save that missed the day gets it on the next.
    expect(reviewOf(seasonReviewDay(w0, addDays(day, 3)), year)).not.toBeNull();
  }, 60_000);

  it("counts a year's numbers up to a day", () => {
    const w = withSeason(base);
    const june = summer.filter((r) => (dates.get(r.fixture_id) ?? "") <= `${year}-06-30`).length;
    expect(summer).toHaveLength(12);
    expect(yearNumbers(w, playerId, year, `${year}-06-30`).runs).toBe(june);
    expect(yearNumbers(w, playerId, year - 1, `${year - 1}-12-31`).runs).toBe(0);
  });

  it("the paper writes the season's end that day", () => {
    const day = addDays(end, 1);
    const w = seasonReviewDay(withSeason(base), day);
    const piece = paperPieces(w, day).find((p) => p.kind === "season_end");
    expect(piece?.headline).toMatch(/ends the turf season on top$/);
    expect(piece?.body).toMatch(/finished \d+(st|nd|rd|th) of \d+/);
  }, 60_000);

  it("speaks of a losing distance as the form book does", () => {
    expect(marginWords(0.1)).toBe("a short head");
    expect(marginWords(0.5)).toBe("half a length");
    expect(marginWords(2.4)).toBe("2.5 lengths");
  });
});

describe("the year end note", () => {
  it("comes on 31 December from the office, with the balance and the yard a year older", () => {
    const date = `${year}-12-31`;
    const w = yearEndNote(withSeason(base), date);
    const m = w.messages.at(-1);
    expect(m?.kind).toBe("year_end");
    expect(m?.subject).toBe(`${year}: the year end`);
    expect(m?.body).toMatch(/The balance stands at £/);
    expect(m?.body).toMatch(/3 winners from 12 runs/);
    expect(yearEndNote(base, `${year}-12-30`)).toBe(base);
  });
});
