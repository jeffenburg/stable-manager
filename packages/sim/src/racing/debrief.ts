import { formatDistance } from "../generate/calendar";
import type { Rng } from "../rng";
import {
  type Horse,
  logCell,
  type Owner,
  type Quirk,
  RACE_EVENT,
  type RaceLog,
  type Run,
} from "../schema";
import { orderAt } from "./commentary";
import {
  BIG_PLACE,
  BIG_WIN,
  CAREER_PLACE,
  CAREER_WIN,
  type DebriefContext,
  FLOP,
  FLOP_BIG,
  FORWARD_FRESH,
  FORWARD_HARD,
  FORWARD_MEDIUM,
  FORWARD_STALE,
  MID,
  OWNER_BEATEN_IMPATIENT,
  OWNER_BEATEN_PATIENT,
  OWNER_BIG,
  OWNER_CAREER,
  OWNER_FLOP_IMPATIENT,
  OWNER_FLOP_PATIENT,
  OWNER_PLACED_IMPATIENT,
  OWNER_PLACED_PATIENT,
  OWNER_WON,
  PLACED,
  pickLine,
  WELL_BEATEN,
  WON,
} from "./debrief-words";
import type { Moment } from "./moment";
import { goingFactor, tripFactor } from "./rating";

/**
 * The assistant trainer's debrief after one of ours runs (DESIGN.md §14
 * "Home"), and the owner's line under it. Templated from the race's log and
 * the horse's state as the yard knew it before the race, in the assistant's
 * voice; deterministic from the race seed. Nothing here reads a true
 * attribute: the yard explains the race with what it believes.
 */

export interface DebriefInput {
  log: RaceLog;
  /** Runner index in the log. */
  runner: number;
  /** The horse as it was before the race (perceived attributes and state). */
  horse: Horse;
  run: Run;
  trackName: string;
  going: number;
  rng: Rng;
  /** The moment's weight, when the run is ours and it has been weighed. */
  moment?: Moment;
  /** The winner's name when it was not ours, for the eye on a horse that thrashed us (DESIGN.md §12). */
  winnerName?: string;
}

const EMPTY_BELOW_PAR = 12;

export function debriefFor(input: DebriefInput): string {
  const { log, runner, horse, run, trackName, going, rng, moment, winnerName } = input;
  const she = horse.sex === "filly" || horse.sex === "mare";
  const he = she ? "she" : "he";
  const him = she ? "her" : "him";
  const S = log.segments.length;
  const n = log.runners.length;
  const p = horse.perceived_attributes;
  const events = new Set<number>();
  for (let k = 0; k < S; k++) events.add(logCell(log, "event", runner, k));
  const rankAt = (k: number) => orderAt(log, k).find((o) => o.runner === runner)?.rank ?? 0;
  const earlyRank = rankAt(Math.min(1, S - 1));
  const threeOut = Math.max(0, S - 1 - 5); // segments: halves over the last two furlongs
  const energyThreeOut = logCell(log, "energy", runner, threeOut);
  const boundaryThreeOut = log.segments[threeOut] ?? log.distance_f;
  const parThreeOut = 100 - 75 * (boundaryThreeOut / log.distance_f);
  const emptyEarly = energyThreeOut < parThreeOut - EMPTY_BELOW_PAR;
  const won = run.position === 1;
  const placed = run.position <= 3;
  const margin = run.lengths_behind;
  const dist = formatDistance(run.distance_f);
  const tactic =
    earlyRank === 0
      ? "make all"
      : earlyRank < Math.max(2, n * 0.3)
        ? "race prominently"
        : "sit off them";
  const trip = tripFactor(run.distance_f, p.optimal_trip.mean, p.trip_tolerance.mean);
  const ground = goingFactor(going, p.going_pref.mean, p.going_tolerance.mean);
  const fit = horse.state.fitness;

  const lines: string[] = [];
  const ctx: DebriefContext = {
    he,
    He: cap(he),
    him,
    his: his(she),
    name: horse.name,
    margin: lengths(won ? (log.result.lengths_behind[1] ?? 0) : margin),
    lengths: won ? (log.result.lengths_behind[1] ?? 0) : margin,
    ordinal: ordinal(run.position),
    position: run.position,
    runners: run.runners,
    dist,
    track: trackName,
    fitness: fit,
    prize: pounds(moment?.prize ?? 0),
    himself: she ? "herself" : "himself",
  };

  // The verdict, weighed by the moment (DESIGN.md §12): a career day and a big day have
  // their own voice, a blow its own, and the rest read as the result alone.
  const tier = moment?.tier ?? "routine";
  const blow = moment?.blow ?? 0;
  const pool =
    tier === "career_day"
      ? won
        ? CAREER_WIN
        : CAREER_PLACE
      : tier === "big_day"
        ? won
          ? BIG_WIN
          : BIG_PLACE
        : blow >= 3
          ? FLOP_BIG
          : blow >= 2
            ? FLOP
            : won
              ? WON
              : placed
                ? PLACED
                : margin > 10
                  ? WELL_BEATEN
                  : MID;
  lines.push(pickLine(rng, pool, ctx));

  // The reason, one or two.
  const reasons: string[] = [];
  if (events.has(RACE_EVENT.slow_start))
    reasons.push(`${cap(he)} missed the break and spent the race making it up`);
  if (!won && fit < 70 && (emptyEarly || events.has(RACE_EVENT.weakened))) {
    reasons.push(`Not fit enough to ${tactic} over ${dist}; ${he} was empty with three to run`);
  } else if (!won && emptyEarly && trip < 0.85 && run.distance_f > p.optimal_trip.mean) {
    reasons.push(`The trip stretched ${him}; ${he} had nothing left for the last two`);
  } else if (!won && events.has(RACE_EVENT.weakened) && earlyRank === 0) {
    reasons.push(`${cap(he)} went too hard in front and paid for it`);
  }
  if (events.has(RACE_EVENT.blocked)) {
    reasons.push(
      events.has(RACE_EVENT.switched)
        ? `${cap(he)} had nowhere to go two out and had to be switched; that's ${trackName} for you`
        : `${cap(he)} was short of room when it mattered`,
    );
  }
  if (!won && ground < 0.8) reasons.push(`${cap(he)} never handled the ground`);
  if (
    !won &&
    !emptyEarly &&
    run.distance_f < p.optimal_trip.mean - 1 &&
    rankAt(Math.floor(S / 2)) > run.position - 1
  ) {
    reasons.push(`${cap(he)} was still running on at the line; ${he} wants further`);
  }
  if (won && fit < 70) reasons.push(`And ${he} did that at ${Math.round(fit)} per cent fit`);
  for (const r of reasons.slice(0, 2)) lines.push(`${r}.`);
  // Beaten a long way by the winner: the one to keep an eye on (brief 6.3b §4).
  if (!won && winnerName && margin >= 3) {
    lines.push(
      pickLine(
        rng,
        [
          { text: () => `Don't be disheartened: ${winnerName} is one to keep an eye on.` },
          { text: () => `We bumped into a good one in ${winnerName}. Worth following.` },
          {
            text: () => `${winnerName} did that easily; I'd want to know where that one goes next.`,
          },
        ],
        ctx,
      ),
    );
  }

  // Forward.
  const added = run.fatigue_added;
  lines.push(
    pickLine(
      rng,
      horse.state.freshness < 45
        ? FORWARD_STALE
        : added >= 40
          ? FORWARD_HARD
          : added >= 30
            ? FORWARD_MEDIUM
            : FORWARD_FRESH,
      ctx,
    ),
  );
  return lines.join(" ");
}

/** The owner's line, from their patience and the result. Pleased, philosophical or annoyed. */
export function ownerLine(owner: Owner, horse: Horse, run: Run, rng: Rng, moment?: Moment): string {
  const she = horse.sex === "filly" || horse.sex === "mare";
  const he = she ? "she" : "he";
  const patience = owner.attributes.patience;
  const ctx: DebriefContext = {
    he,
    He: cap(he),
    him: she ? "her" : "him",
    his: his(she),
    name: horse.name,
    margin: lengths(run.lengths_behind),
    lengths: run.lengths_behind,
    ordinal: ordinal(run.position),
    position: run.position,
    runners: run.runners,
    dist: formatDistance(run.distance_f),
    track: "",
    fitness: 0,
    prize: pounds(moment?.prize ?? 0),
    himself: she ? "herself" : "himself",
  };
  if (moment?.tier === "career_day") return pickLine(rng, OWNER_CAREER, ctx);
  if (moment?.tier === "big_day") return pickLine(rng, OWNER_BIG, ctx);
  if ((moment?.blow ?? 0) >= 2)
    return pickLine(rng, patience < 40 ? OWNER_FLOP_IMPATIENT : OWNER_FLOP_PATIENT, ctx);
  if (run.position === 1) return pickLine(rng, OWNER_WON, ctx);
  if (run.position <= 3)
    return pickLine(rng, patience >= 50 ? OWNER_PLACED_PATIENT : OWNER_PLACED_IMPATIENT, ctx);
  return pickLine(rng, patience < 40 ? OWNER_BEATEN_IMPATIENT : OWNER_BEATEN_PATIENT, ctx);
}

function pounds(n: number): string {
  return `£${Math.round(n).toLocaleString("en-GB")}`;
}

function lengths(l: number): string {
  if (l < 0.3) return "a head";
  if (l < 0.7) return "a neck";
  if (l < 1.2) return "a length";
  return `${Math.round(l * 2) / 2} lengths`;
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  const s = n % 10;
  return `${n}${s === 1 ? "st" : s === 2 ? "nd" : s === 3 ? "rd" : "th"}`;
}

function his(she: boolean): string {
  return she ? "her" : "his";
}

function cap(s: string): string {
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
}

/**
 * The quirks a race showed the yard, in the assistant's words, each with what to do about it
 * (DESIGN.md §7 "More instructions"; 5 Dec 2026). Empty when nothing new was learned.
 */
export function quirkText(horse: Horse, quirks: readonly Quirk[]): string {
  if (quirks.length === 0) return "";
  const she = horse.sex === "filly" || horse.sex === "mare";
  const He = she ? "She" : "He";
  const him = she ? "her" : "him";
  const his = she ? "her" : "his";
  const lines: Record<Quirk, string> = {
    keen: `${He} pulled hard early. Get ${him} covered up behind horses next time.`,
    idles: `${He} idled the moment ${she ? "she" : "he"} hit the front. Don't let ${him} get there so soon next time.`,
    hates_kickback: `${He} hated the kickback in behind. Keep ${him} clear of horses, even if it costs ground.`,
    needs_pace: `There was no pace, and ${she ? "she" : "he"} needs one. Make it if nobody else will.`,
    dominates: `${He} wasn't happy in behind; ${she ? "she" : "he"} wants to be bossing it in front.`,
    lazy: `${He}'s lazy: ${she ? "she" : "he"} only does enough. ${He} wants a strong ride, all out.`,
    hangs_left: `${He} hung left all the way up the straight. Better going left-handed, or with a strong rider.`,
    hangs_right: `${He} hung right all the way up the straight. Better going right-handed, or with a strong rider.`,
    slow_to_stride: `${He}'s slow to find ${his} stride. Don't ask ${him} to go from the front; let ${him} warm into it.`,
  };
  return `

${quirks.map((q) => lines[q]).join(" ")}`;
}
