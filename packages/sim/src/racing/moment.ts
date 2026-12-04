import type { Horse, Race, Run, World } from "../schema";
import { daysBetween } from "../time/date";
import { perceivedMark } from "./placing";

/**
 * The moment's weight (DESIGN.md §12 "The moment's weight", brief 6.3b §6; built 4 Dec
 * 2026). Every result of ours is weighed once, from three things, and the weight sets a
 * tier that every voice reads: the assistant, the owner, the overlay, later the paper.
 *
 * - **Stakes**: the race's level and prize against the stable's and the horse's best ever:
 *   a first winner, a biggest prize, a first pattern place or win, a first winner for an
 *   owner, a first win at a big track.
 * - **Surprise**: the result against expectation. Without a betting market, expectation is
 *   where the yard's own estimate of the horse ranks among the field's official ratings.
 * - **Story**: a comeback from injury, a first run after a long break, a two-year-old's
 *   debut, a horse the handicapper had given up on.
 *
 * The same scale runs downward as a **blow**: a horse expected to win beaten out of the
 * places, worse at a big meeting, worse again beaten a long way. Pure: a function of the
 * world before the race and the race's runs.
 */

export type MomentTier = "routine" | "pleased" | "big_day" | "career_day";

export type MomentReason =
  | "first_winner"
  | "first_winner_for_owner"
  | "first_big_track_winner"
  | "biggest_prize"
  | "biggest_prize_by_far"
  | "first_pattern_place"
  | "first_pattern_winner"
  | "group_one"
  | "outran_expectation"
  | "far_outran_expectation"
  | "comeback"
  | "long_break"
  | "debut"
  | "written_off"
  | "expected_to_win"
  | "big_meeting"
  | "well_beaten";

export interface Moment {
  tier: MomentTier;
  /** Stakes + surprise + story, 0 and up; the tier's cut points are in MOMENT. */
  weight: number;
  stakes: number;
  surprise: number;
  story: number;
  /** Downward: 0 nothing, 1 a poor day, 2 a bad one, 3 a bad one at a big meeting or by a distance. */
  blow: number;
  reasons: MomentReason[];
  /** The stable's biggest single prize before this run, gross; 0 when there was none. */
  previous_best_prize: number;
  /** This run's gross prize. */
  prize: number;
}

export const MOMENT = {
  /** Weight at which a result becomes a pleased day, a big day, a career day. */
  pleasedAt: 2,
  bigDayAt: 4,
  careerDayAt: 7,
  /** Stakes for a win by class (1–7), before the extras. */
  winByClass: { 1: 3, 2: 3, 3: 2, 4: 1, 5: 1, 6: 0.5, 7: 0.5 } as Record<number, number>,
  /** A seller or claimer win counts as the lowest class. */
  lowlyWin: 0.5,
  patternWin: { group1: 3, group2: 2, group3: 2, listed: 1.5 } as Record<string, number>,
  firstWinner: 3,
  firstPatternWinner: 2,
  firstPatternPlace: 2,
  patternPlace: 1,
  biggestPrize: 1,
  biggestPrizeByFar: 1,
  byFarMultiple: 2,
  firstWinnerForOwner: 1,
  firstBigTrackWinner: 1,
  bigTrackPrestige: 4,
  /** Surprise: beat expectation by this share of the field, and by this much more. */
  outranShare: 0.2,
  farOutranShare: 0.4,
  comebackDays: 60,
  longBreakDays: 90,
  writtenOffDrop: 6,
  /** A blow: expected in the first this many, beaten out of the first half. */
  expectedTop: 2,
  wellBeatenLengths: 10,
} as const;

const LOWLY = new Set<Race["race_type"]>(["seller", "claimer", "auction", "median_auction"]);

export interface MomentInput {
  /** The world before the race's runs are added. */
  world: World;
  race: Race;
  /** This run, and every run in the race (positions set). */
  run: Run;
  runsInRace: readonly Run[];
  /** The horses as they were before the race, by id. */
  horsesBefore: ReadonlyMap<string, Horse>;
  trackPrestige: number;
  prizeDistribution: readonly number[];
}

export function momentFor(input: MomentInput): Moment {
  const { world, race, run, runsInRace, horsesBefore, trackPrestige, prizeDistribution } = input;
  const reasons: MomentReason[] = [];
  const horse = horsesBefore.get(run.horse_id);
  const stableId = run.stable_id;
  const won = run.position === 1;
  const placed = run.position <= 3;
  const prize = Math.round(race.prize_fund * (prizeDistribution[run.position - 1] ?? 0));

  // The record before today, for the stable and the horse.
  const ours = world.runs.filter((r) => r.stable_id === stableId);
  const previousBest = bestPrize(world, ours, prizeDistribution);
  const stableWins = ours.filter((r) => r.position === 1);
  const stablePatternWins = stableWins.filter((r) => r.pattern_level !== null);
  const stablePatternPlaces = ours.filter((r) => r.pattern_level !== null && r.position <= 3);

  let stakes = 0;
  if (won) {
    stakes += LOWLY.has(race.race_type)
      ? MOMENT.lowlyWin
      : (MOMENT.winByClass[race.class] ?? MOMENT.lowlyWin);
    if (race.pattern_level) {
      stakes += MOMENT.patternWin[race.pattern_level] ?? 0;
      if (race.pattern_level === "group1") reasons.push("group_one");
      if (stablePatternWins.length === 0) {
        stakes += MOMENT.firstPatternWinner;
        reasons.push("first_pattern_winner");
      }
    }
    if (stableWins.length === 0) {
      stakes += MOMENT.firstWinner;
      reasons.push("first_winner");
    }
    if (horse) {
      const ownerWins = stableWins.filter(
        (r) => horsesBefore.get(r.horse_id)?.owner_id === horse.owner_id,
      );
      const ownIs = world.stables.find((s) => s.id === stableId)?.trainer_person === horse.owner_id;
      if (!ownIs && ownerWins.length === 0 && stableWins.length > 0) {
        stakes += MOMENT.firstWinnerForOwner;
        reasons.push("first_winner_for_owner");
      }
    }
    if (trackPrestige >= MOMENT.bigTrackPrestige) {
      const tracks = new Map(world.tracks.map((t) => [t.id, t]));
      const bigTrackWins = stableWins.filter(
        (r) => (tracks.get(r.track_id)?.prestige ?? 0) >= MOMENT.bigTrackPrestige,
      );
      if (bigTrackWins.length === 0 && stableWins.length > 0) {
        stakes += MOMENT.firstBigTrackWinner;
        reasons.push("first_big_track_winner");
      }
    }
  } else if (placed && race.pattern_level) {
    if (stablePatternPlaces.length === 0) {
      stakes += MOMENT.firstPatternPlace;
      reasons.push("first_pattern_place");
    } else stakes += MOMENT.patternPlace;
  }
  if (prize > 0 && prize > previousBest) {
    stakes += MOMENT.biggestPrize;
    reasons.push("biggest_prize");
    if (previousBest > 0 && prize >= previousBest * MOMENT.byFarMultiple) {
      stakes += MOMENT.biggestPrizeByFar;
      reasons.push("biggest_prize_by_far");
    }
  }

  // Surprise: where the market ranked the horse (its starting price against the field's), or,
  // for runs from before the market, where the yard's own estimate ranked it among the marks.
  let surprise = 0;
  const n = runsInRace.length;
  const expected = marketRank(run, runsInRace) ?? expectedRank(run, runsInRace, horsesBefore, race);
  if (n >= 4 && expected !== null) {
    const gain = (expected - run.position) / n;
    if (placed && gain >= MOMENT.farOutranShare) {
      surprise = 2;
      reasons.push("far_outran_expectation");
    } else if (placed && gain >= MOMENT.outranShare) {
      surprise = 1;
      reasons.push("outran_expectation");
    }
  }

  // Story.
  let story = 0;
  if (horse && (won || placed)) {
    const healed = horse.state.injury_history ?? [];
    const recent = healed.some((i) => daysBetween(i.healed, run.date) <= MOMENT.comebackDays);
    if (recent) {
      story += 1;
      reasons.push("comeback");
    }
    const own = world.runs.filter((r) => r.horse_id === run.horse_id);
    const last = own.reduce<string | null>((b, r) => (b === null || r.date > b ? r.date : b), null);
    if (last !== null && daysBetween(last, run.date) >= MOMENT.longBreakDays) {
      story += 1;
      reasons.push("long_break");
    }
    if (own.length === 0 && race.conditions.age === "2yo" && won) {
      story += 1;
      reasons.push("debut");
    }
    const marks = horse.state.handicap_marks.find((m) => m.code === race.code)?.history ?? [];
    const recentMoves = marks.slice(-3);
    const drop = recentMoves.reduce((d, m) => d + ((m.from ?? m.to) - m.to), 0);
    if (drop >= MOMENT.writtenOffDrop && won) {
      story += 1;
      reasons.push("written_off");
    }
  }

  // Downward.
  let blow = 0;
  if (!won && expected !== null && expected <= MOMENT.expectedTop && run.position > n / 2) {
    blow = 2;
    reasons.push("expected_to_win");
    if (race.pattern_level !== null || trackPrestige >= MOMENT.bigTrackPrestige) {
      blow = 3;
      reasons.push("big_meeting");
    }
    if (run.lengths_behind >= MOMENT.wellBeatenLengths) {
      blow = 3;
      reasons.push("well_beaten");
    }
  } else if (!won && expected !== null && expected <= MOMENT.expectedTop && !placed) {
    blow = 1;
    reasons.push("expected_to_win");
  }

  const weight = round1(stakes + surprise + story);
  const tier: MomentTier =
    weight >= MOMENT.careerDayAt
      ? "career_day"
      : weight >= MOMENT.bigDayAt
        ? "big_day"
        : weight >= MOMENT.pleasedAt
          ? "pleased"
          : "routine";
  return {
    tier,
    weight,
    stakes: round1(stakes),
    surprise,
    story,
    blow,
    reasons,
    previous_best_prize: previousBest,
    prize,
  };
}

/** The biggest gross prize among the given runs, by the race's fund and the distribution. */
function bestPrize(world: World, runs: readonly Run[], distribution: readonly number[]): number {
  const races = new Map(world.races.map((r) => [r.id, r]));
  let best = 0;
  for (const r of runs) {
    const race = races.get(r.race_id);
    if (!race) continue;
    const share = distribution[r.position - 1] ?? 0;
    best = Math.max(best, Math.round(race.prize_fund * share));
  }
  return best;
}

/**
 * Where the yard's own estimate of our horse ranked among the field's official ratings,
 * 1 for the best; null when the field is unrated.
 */
/** 1 for the favourite: the horse's rank by starting price, when every run in the race has one. */
function marketRank(run: Run, runsInRace: readonly Run[]): number | null {
  if (run.sp === undefined || runsInRace.some((r) => r.sp === undefined)) return null;
  let shorter = 0;
  for (const r of runsInRace)
    if (r.horse_id !== run.horse_id && (r.sp as number) < run.sp) shorter++;
  return shorter + 1;
}

function expectedRank(
  run: Run,
  runsInRace: readonly Run[],
  horses: ReadonlyMap<string, Horse>,
  race: Race,
): number | null {
  const mine = horses.get(run.horse_id);
  if (!mine) return null;
  const own = perceivedMark(mine);
  let better = 0;
  let rated = 0;
  for (const r of runsInRace) {
    if (r.horse_id === run.horse_id) continue;
    const h = horses.get(r.horse_id);
    const mark = h?.state.handicap_marks.find((m) => m.code === race.code)?.mark ?? null;
    if (mark === null) continue;
    rated++;
    if (mark > own) better++;
  }
  if (rated < 2) return null;
  return better + 1;
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

export const TIER_WORDS: Record<MomentTier, string> = {
  routine: "a routine day",
  pleased: "a good day",
  big_day: "a big day for the yard",
  career_day: "a career day for the yard",
};
