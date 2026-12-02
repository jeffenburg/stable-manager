import type { Horse, IsoDate, PatternLevel, PatternPenalties, Race, WfaTable } from "../schema";
import { racingAge } from "../time/date";

/**
 * Weights (DESIGN.md §7). Race type drives everything:
 *
 * - Handicaps: from marks. The top-rated runner carries the top weight (9-7
 *   unless the conditions say otherwise) and the rest a pound less per point;
 *   nobody carries less than the long-handicap floor, so a horse rated below
 *   the band's minimum runs "out of the handicap".
 * - Everything else is level weights from the race's base weight, then
 *   weight-for-age for three-year-olds against older horses (content wfa.json,
 *   by month and distance), the fillies' and mares' allowance against colts and
 *   geldings, and penalties for previous pattern wins where the race carries a
 *   table (conditions, Listed, Group 3 and Group 2; never Group 1).
 * - Jockey claims come off in handicaps and ordinary races only, never in a
 *   pattern or Listed race.
 */

export const WEIGHTS = {
  /** Handicap top weight, 9-7. */
  handicapTop: 133,
  /** Long handicap floor, 8-0: the least a handicapper can set. */
  longHandicap: 112,
  /** Level-weight base where older horses run (9-7) and in a single-age race (9-0). */
  levelOpen: 133,
  levelSingleAge: 126,
  /** Nothing carries less than this after allowances and claims. */
  minimum: 100,
} as const;

const MONTH_NUMBER: Record<string, number> = {
  Jan: 1,
  Feb: 2,
  Mar: 3,
  Apr: 4,
  May: 5,
  Jun: 6,
  Jul: 7,
  Aug: 8,
  Sep: 9,
  Oct: 10,
  Nov: 11,
  Dec: 12,
};

/**
 * Allowance in lb a horse of `age` receives from older horses on `raceDate` over
 * `distance_f`. Zero unless the age is the table's recipient age. Months outside
 * the table use its nearest edge; distances use the nearest band at or below.
 */
export function weightForAge(
  wfa: WfaTable,
  raceDate: IsoDate,
  distance_f: number,
  age: number,
): number {
  if (age !== wfa.recipient_age) return 0;
  const month = Number(raceDate.slice(5, 7));
  const first = MONTH_NUMBER[wfa.months[0] ?? "Mar"] ?? 3;
  const column = Math.max(0, Math.min(wfa.months.length - 1, month - first));
  let band = wfa.bands[0];
  for (const b of wfa.bands) if (b.distance_f <= distance_f) band = b;
  return band?.allowance[column] ?? 0;
}

/** Does the race open to horses older than the recipient age, so weight-for-age applies? */
export function openToOlderHorses(race: Race): boolean {
  return race.conditions.age === "3yo+";
}

/** The weight every runner starts from in a level-weight race. */
export function baseWeight(race: Race): number {
  if (race.conditions.base_weight_lb !== null) return race.conditions.base_weight_lb;
  return race.conditions.age === "3yo+" || race.conditions.age === "4yo+"
    ? WEIGHTS.levelOpen
    : WEIGHTS.levelSingleAge;
}

/** Apprentice claims come off in handicaps and ordinary races, never in pattern or Listed races. */
export function claimsApply(race: Race): boolean {
  return race.pattern_level === null;
}

const PATTERN_RANK: Record<PatternLevel, number> = { group1: 4, group2: 3, group3: 2, listed: 1 };

/**
 * Penalty for previous pattern wins: the single penalty for the highest level
 * the horse has won at above this race's own level. Zero when the race carries
 * no table or the horse has nothing to be penalised for.
 */
export function penaltyFor(
  race: Race,
  patternWins: Horse["state"]["handicap_marks"][number]["pattern_wins"],
  table: PatternPenalties | null = race.conditions.penalties,
): number {
  if (!table) return 0;
  const raceRank = race.pattern_level ? PATTERN_RANK[race.pattern_level] : 0;
  if (patternWins.group1 > 0 && PATTERN_RANK.group1 > raceRank) return table.group1_win;
  if (patternWins.group2 > 0 && PATTERN_RANK.group2 > raceRank) return table.group2_win;
  if (
    (patternWins.group3 > 0 && PATTERN_RANK.group3 > raceRank) ||
    (patternWins.listed > 0 && PATTERN_RANK.listed > raceRank)
  ) {
    return table.group3_or_listed_win;
  }
  return 0;
}

export interface WeightInput {
  horse: Horse;
  /** The booked jockey's claim in lb; 0 when unknown or none. */
  claim: number;
}

/** The handicap mark for the race's code, or null. */
export function markFor(horse: Horse, race: Race): number | null {
  return horse.state.handicap_marks.find((m) => m.code === race.code)?.mark ?? null;
}

function patternWinsFor(horse: Horse, race: Race) {
  return (
    horse.state.handicap_marks.find((m) => m.code === race.code)?.pattern_wins ?? {
      group1: 0,
      group2: 0,
      group3: 0,
      listed: 0,
    }
  );
}

/** Weights carried, in runner order. */
export function allotWeights(
  race: Race,
  raceDate: IsoDate,
  runners: readonly WeightInput[],
  wfa: WfaTable,
): number[] {
  const claims = claimsApply(race);
  if (race.race_type === "handicap") {
    const top = race.conditions.top_weight_lb ?? WEIGHTS.handicapTop;
    const marks = runners.map((r) => markFor(r.horse, race) ?? 0);
    const topMark = Math.max(0, ...marks);
    return runners.map((r, i) => {
      const weight = Math.max(WEIGHTS.longHandicap, top - (topMark - (marks[i] ?? 0)));
      return Math.max(WEIGHTS.minimum, weight - (claims ? r.claim : 0));
    });
  }
  const base = baseWeight(race);
  const older = openToOlderHorses(race);
  return runners.map((r) => {
    const h = r.horse;
    let weight = base;
    if (older) weight -= weightForAge(wfa, raceDate, race.distance_f, racingAge(h.dob, raceDate));
    if (race.conditions.sex === "any" && (h.sex === "filly" || h.sex === "mare")) {
      weight -= wfa.sex_allowance_lb;
    }
    weight += penaltyFor(race, patternWinsFor(h, race));
    return Math.max(WEIGHTS.minimum, weight - (claims ? r.claim : 0));
  });
}

/** 133 → "9-7", 112 → "8-0": weight in stones and pounds for the racecard. */
export function formatWeight(lb: number): string {
  const whole = Math.round(lb);
  return `${Math.floor(whole / 14)}-${whole % 14}`;
}
