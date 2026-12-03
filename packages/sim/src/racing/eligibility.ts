import type { Horse, IsoDate, Race } from "../schema";
import { racingAge } from "../time/date";

/**
 * Can this horse run in this race? Pure, public-record only: age, sex,
 * handicap band, maiden and novice status, and whether the horse is in
 * training (DESIGN.md §4 "Race conditions", §7). Weights, penalties and
 * balloting come with entries in Phase 2.
 */

export interface Eligibility {
  eligible: boolean;
  /** Human-readable reasons when not eligible, in the player's vocabulary. */
  reasons: string[];
}

export interface EligibilityContext {
  /** The date of the race; racing age is reckoned on it. */
  raceDate: IsoDate;
  /** Default 2: a novice has won at most this many times. */
  noviceMaxWins?: number;
}

export function isEligible(horse: Horse, race: Race, ctx: EligibilityContext): Eligibility {
  const reasons: string[] = [];
  const age = racingAge(horse.dob, ctx.raceDate);
  const record = horse.state.handicap_marks.find((m) => m.code === race.code);
  const runs = record?.runs_count ?? 0;
  const wins = record?.wins ?? 0;
  const mark = record?.mark ?? null;

  if (horse.status !== "in_training") reasons.push(statusReason(horse.status));
  const banned = horse.state.banned_until;
  if (banned && ctx.raceDate <= banned) reasons.push(`banned by the stewards until ${banned}`);

  switch (race.conditions.age) {
    case "2yo":
      if (age !== 2) reasons.push("two-year-olds only");
      break;
    case "3yo":
      if (age !== 3) reasons.push("three-year-olds only");
      break;
    case "3yo+":
      if (age < 3) reasons.push("three-year-olds and up");
      break;
    case "4yo+":
      if (age < 4) reasons.push("four-year-olds and up");
      break;
  }

  switch (race.conditions.sex) {
    case "fillies":
      if (horse.sex !== "filly") reasons.push("fillies only");
      break;
    case "fillies_and_mares":
      if (horse.sex !== "filly" && horse.sex !== "mare") reasons.push("fillies and mares only");
      break;
    case "colts_and_geldings":
      if (horse.sex === "filly" || horse.sex === "mare") reasons.push("colts and geldings only");
      break;
  }

  if (race.race_type === "handicap") {
    const band = race.conditions.rating_band;
    if (mark === null) {
      reasons.push(runs >= 3 ? "no handicap mark yet" : `no mark yet (${runs} of 3 runs)`);
    } else if (band && (mark < band.min || mark > band.max)) {
      reasons.push(`rated ${mark}, band ${band.min}–${band.max}`);
    }
  }

  if (race.race_type === "maiden" && wins > 0) reasons.push("has won");

  if (race.race_type === "novice") {
    const max = race.conditions.novice_max_wins ?? ctx.noviceMaxWins ?? 2;
    if (wins > max) reasons.push(`won ${wins} times, novices allow ${max}`);
  }

  return { eligible: reasons.length === 0, reasons };
}

function statusReason(status: Horse["status"]): string {
  switch (status) {
    case "injured":
      return "injured";
    case "retired":
      return "retired";
    case "for_sale":
      return "listed for sale";
    default:
      return "not in training";
  }
}
