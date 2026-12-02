import { formatDistance } from "../generate/calendar";
import type { Rng } from "../rng";
import { type Horse, logCell, type Owner, RACE_EVENT, type RaceLog, type Run } from "../schema";
import { orderAt } from "./commentary";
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
}

const EMPTY_BELOW_PAR = 12;

export function debriefFor(input: DebriefInput): string {
  const { log, runner, horse, run, trackName, going, rng } = input;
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
  const pick = <T>(xs: readonly T[]): T => xs[rng.int(0, xs.length - 1)] as T;

  const lines: string[] = [];

  // The verdict.
  if (won) {
    lines.push(
      pick([
        `Well, that's the first one out of the way. ${cap(he)} did it ${margin === 0 && (log.result.lengths_behind[1] ?? 0) > 2 ? "easily" : "nicely"} in the end.`,
        `${cap(he)} won. I'll say it again because it sounds good: ${he} won.`,
        `That'll do. ${cap(he)} travelled, ${he} quickened, ${he} won.`,
      ]),
    );
  } else if (placed) {
    lines.push(
      pick([
        `${ordinal(run.position)}, beaten ${lengths(margin)}. Nothing wrong with that.`,
        `A sound ${ordinal(run.position)}. ${cap(he)} ran ${his(she)} race.`,
      ]),
    );
  } else if (margin > 10) {
    lines.push(
      pick([
        `Well beaten, ${lengths(margin)} off them.`,
        `Not ${his(she)} day. ${cap(he)} was never going well enough.`,
      ]),
    );
  } else {
    lines.push(
      pick([
        `${ordinal(run.position)} of ${run.runners}, ${lengths(margin)} down. Honest, no more.`,
        `Mid-division, ${lengths(margin)} behind. ${cap(he)} ran all right without threatening.`,
      ]),
    );
  }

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

  // Forward.
  const added = run.fatigue_added;
  lines.push(
    added >= 40
      ? pick([
          `That took plenty out of ${him}. Three weeks, and no arguments.`,
          `A hard race. Give ${him} three weeks before we look at anything.`,
        ])
      : added >= 30
        ? pick([
            `Give ${him} ten days and ${he}'ll come on a lot for it.`,
            `${cap(he)}'ll be stiff tomorrow. Ten days, then we go again.`,
          ])
        : pick([
            `Hardly blew. ${cap(he)} could run again next week.`,
            `${cap(he)} came out of it fresh. We can look for something soon.`,
          ]),
  );
  return lines.join(" ");
}

/** The owner's line, from their patience and the result. Pleased, philosophical or annoyed. */
export function ownerLine(owner: Owner, horse: Horse, run: Run, rng: Rng): string {
  const she = horse.sex === "filly" || horse.sex === "mare";
  const he = she ? "she" : "he";
  const patience = owner.attributes.patience;
  const pick = <T>(xs: readonly T[]): T => xs[rng.int(0, xs.length - 1)] as T;
  if (run.position === 1) {
    return pick([
      "Marvellous. Drinks are on me. What's next?",
      `Delighted. I knew ${he} had it in ${she ? "her" : "him"}.`,
      "That's what we're in it for. Well done, all of you.",
    ]);
  }
  if (run.position <= 3) {
    return patience >= 50
      ? pick([
          `Pleased enough with that. ${cap(he)}'ll win one soon.`,
          "A good run. Let's find the right race.",
        ])
      : pick([
          "Second is the first loser, as they say. Expected more.",
          `${cap(he)} should be winning races like that.`,
        ]);
  }
  if (patience < 40) {
    return pick([
      "I'm not paying training fees to watch that. What went wrong?",
      `Disappointing. Is ${he} actually any good?`,
      "That was poor. I want a proper explanation.",
    ]);
  }
  return pick([
    "Not our day. These things happen.",
    `${cap(he)}'ll learn from it. Onwards.`,
    "Ah well. The horse is sound, that's the main thing.",
  ]);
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
