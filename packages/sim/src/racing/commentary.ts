import { createRng } from "../rng";
import { logCell, RACE_EVENT, type RaceLog } from "../schema";
import { LENGTH_F } from "./engine";

/**
 * Live commentary rendered from the log, one line per segment (DESIGN.md
 * §8 "Presentation"). Templated and deterministic: the race seed picks the
 * phrasing, so a replay reads the same every time. Names are passed in so
 * the sim never needs the world here.
 */

export interface RunnerPosition {
  runner: number;
  rank: number;
  /** Lengths behind the leader at this point. */
  behind: number;
  event: number;
}

/** The order at the end of segment `k`, leader first. */
export function orderAt(log: RaceLog, k: number): RunnerPosition[] {
  const n = log.runners.length;
  const rows = Array.from({ length: n }, (_, i) => ({
    runner: i,
    pos: logCell(log, "position", i, k),
    event: logCell(log, "event", i, k),
  })).sort((a, b) => b.pos - a.pos || a.runner - b.runner);
  const lead = rows[0]?.pos ?? 0;
  return rows.map((r, rank) => ({
    runner: r.runner,
    rank,
    behind: (lead - r.pos) / LENGTH_F,
    event: r.event,
  }));
}

/** "hd", "nk", "½", "1¼", "7": a margin in the form book's shorthand. */
export function formatLengths(lengths: number): string {
  if (lengths < 0.05) return "—";
  if (lengths < 0.1) return "nse";
  if (lengths < 0.2) return "shd";
  if (lengths < 0.4) return "hd";
  if (lengths < 0.7) return "nk";
  if (lengths < 1) return "½";
  if (lengths >= 30) return "dist";
  const whole = Math.floor(lengths);
  const frac = lengths - whole;
  const f = frac < 0.125 ? "" : frac < 0.375 ? "¼" : frac < 0.625 ? "½" : frac < 0.875 ? "¾" : "";
  return `${frac >= 0.875 ? whole + 1 : whole}${f}`;
}

/** The even-pace energy par at the end of segment k, for "travelling well" and "ridden". */
function energyPar(log: RaceLog, k: number): number {
  const boundary = log.segments[k] ?? log.distance_f;
  return 100 - 75 * (boundary / log.distance_f);
}

/** One or two words on a runner at segment k, for the running order. */
export function runnerStatus(log: RaceLog, runner: number, k: number): string {
  const event = logCell(log, "event", runner, k);
  const energy = logCell(log, "energy", runner, k);
  const par = energyPar(log, k);
  const last = k === log.segments.length - 1;
  switch (event) {
    case RACE_EVENT.slow_start:
      return "missed the break";
    case RACE_EVENT.blocked:
      return "short of room";
    case RACE_EVENT.switched:
      return "switched";
    case RACE_EVENT.kicked:
      return "kicks on";
    case RACE_EVENT.weakened:
      return last ? "weakened" : "beaten";
    case RACE_EVENT.outpaced:
      return "outpaced";
    case RACE_EVENT.wide:
      return "wide";
    case RACE_EVENT.challenged:
      return energy > par ? "going well" : "under pressure";
    case RACE_EVENT.led:
      return "leads";
    default:
      break;
  }
  if (last) return "";
  if (energy > par + 6) return "travelling well";
  if (energy < par - 6) return "ridden";
  return "";
}

const LEAD_OPENERS = [
  "{L} breaks well and takes them along",
  "{L} is quickly into stride and leads",
  "{L} shows early speed to lead",
  "They are off, and {L} goes on",
];
const LEAD_MID = [
  "{L} leads by {G}",
  "{L} still out in front, {G} clear",
  "{L} sets the pace, {G} ahead of {S}",
  "{L} bowls along in front from {S}",
];
const LEAD_FINISH = [
  "{L} kicks for home with {G} in hand",
  "{L} goes for home, {S} in pursuit",
  "{L} is asked to go and win it",
];
const CLOSE_FINISH = [
  "{L} and {S} go head to head",
  "Nothing between {L} and {S}",
  "{S} throws down a challenge to {L}",
];
const LAST = [
  "{L} wins by {G} from {S}",
  "{L} holds on to beat {S} by {G}",
  "{L} has it, {S} second, {G} the margin",
];

/** The line for segment k. Mentions the leader, the chaser and anything that happened. */
export function segmentCommentary(log: RaceLog, k: number, names: readonly string[]): string {
  const rng = createRng(`${log.seed}/commentary:${k}`);
  const S = log.segments.length;
  const order = orderAt(log, k);
  const lead = order[0];
  const second = order[1];
  if (!lead || !second) return "";
  const name = (i: number) => names[i] ?? `No ${i + 1}`;
  const L = name(lead.runner);
  const Sn = name(second.runner);
  const gap = second.behind;
  const G =
    gap < 0.4
      ? "a head"
      : gap < 0.7
        ? "a neck"
        : gap < 1.2
          ? "a length"
          : `${formatLengths(gap)} lengths`;
  const furlongsLeft = log.distance_f - (log.segments[k] ?? log.distance_f);
  const last = k === S - 1;
  const finish = furlongsLeft <= 2 + 1e-9;

  const pick = (list: readonly string[]) => list[rng.int(0, list.length - 1)] ?? list[0] ?? "";
  const fill = (t: string) => t.replace("{L}", L).replace("{S}", Sn).replace("{G}", G);

  const parts: string[] = [];
  if (last) {
    const winnerGap = log.result.lengths_behind[1] ?? 0;
    const margin =
      winnerGap < 0.05
        ? "a dead heat"
        : winnerGap < 1
          ? formatLengths(winnerGap)
          : `${formatLengths(winnerGap)} lengths`;
    parts.push(fill(pick(LAST).replace("{G}", margin)));
  } else if (k === 0) {
    parts.push(fill(pick(LEAD_OPENERS)));
    const slow = order.filter((o) => o.event === RACE_EVENT.slow_start).map((o) => name(o.runner));
    if (slow.length > 0) parts.push(`${listNames(slow)} missed the break`);
  } else if (finish) {
    parts.push(fill(pick(gap < 0.7 ? CLOSE_FINISH : LEAD_FINISH)));
  } else {
    parts.push(fill(pick(LEAD_MID)));
  }

  // Incidents, at most two, leader and second excluded unless it is trouble.
  const incidents: string[] = [];
  for (const o of order) {
    if (incidents.length >= 2) break;
    const who = name(o.runner);
    switch (o.event) {
      case RACE_EVENT.blocked:
        incidents.push(`${who} is short of room`);
        break;
      case RACE_EVENT.switched:
        incidents.push(`${who} is switched to find a run`);
        break;
      case RACE_EVENT.kicked:
        if (o.rank > 1) incidents.push(`${who} is asked for an effort`);
        break;
      case RACE_EVENT.weakened:
        if (!last && o.rank > 0) incidents.push(`${who} has had enough`);
        break;
      case RACE_EVENT.outpaced:
        if (o.rank > 1 && k === 2) incidents.push(`${who} is being niggled along`);
        break;
      default:
        break;
    }
  }
  parts.push(...incidents);

  // A horse travelling conspicuously well in behind.
  if (!last && !finish && k >= 2) {
    const par = energyPar(log, k);
    const cruiser = order.find(
      (o) =>
        o.rank > 1 && logCell(log, "energy", o.runner, k) > par + 8 && o.event === RACE_EVENT.none,
    );
    if (cruiser)
      parts.push(`${name(cruiser.runner)} is travelling well in ${ordinal(cruiser.rank + 1)}`);
  }

  return `${parts.map(sentence).join(" ")}`;
}

/**
 * The assistant's aside about our runner during the race, for the strip under
 * the commentary. Empty when there is nothing worth saying.
 */
export function trainerAside(log: RaceLog, runner: number, k: number, she: boolean): string {
  const S = log.segments.length;
  const order = orderAt(log, k);
  const me = order.find((o) => o.runner === runner);
  if (!me) return "";
  const energy = logCell(log, "energy", runner, k);
  const par = energyPar(log, k);
  const pronoun = she ? "She" : "He";
  const object = she ? "her" : "him";
  if (k === S - 1) {
    const place = log.result.order.indexOf(runner);
    if (place === 0) return "Get in! That's our winner.";
    if (place === 1) return "So close. Nothing more we could have done.";
    if (place <= 2) return "A place. We'll take that.";
    return me.behind > 8
      ? "Not our day. We'll have a look at the trip."
      : "Ran all right. One to build on.";
  }
  switch (me.event) {
    case RACE_EVENT.slow_start:
      return `${pronoun} missed the kick. Now we need luck.`;
    case RACE_EVENT.blocked:
      return "Give me a gap. Come on, give me a gap.";
    case RACE_EVENT.switched:
      return "Switched out. Now go.";
    case RACE_EVENT.kicked:
      return "He's asked the question. Here we go.";
    case RACE_EVENT.weakened:
      return `${pronoun}'s had enough. Look after ${object}.`;
    case RACE_EVENT.outpaced:
      return "Too quick for us early. Sit and suffer.";
    default:
      break;
  }
  if (k === 0) return me.rank === 0 ? "Out in front. Don't go mad." : "Away fine. Settle now.";
  if (energy > par + 8 && me.rank <= 2) return `${pronoun}'s got loads left. Hold on to your hat.`;
  if (energy > par + 8) return `${pronoun}'s travelling. Just needs a run.`;
  if (energy < par - 8) return "We're already at it. Not ideal.";
  return "";
}

function sentence(s: string): string {
  const t = s.trim();
  if (!t) return "";
  const cap = `${t.charAt(0).toUpperCase()}${t.slice(1)}`;
  return /[.!?]$/.test(cap) ? cap : `${cap}.`;
}

function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}
