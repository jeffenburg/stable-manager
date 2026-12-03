import { createRng } from "../rng";
import { logCell, RACE_EVENT, type RaceLog } from "../schema";
import { LENGTH_F } from "./engine";

/**
 * Live commentary rendered from the log, one line per segment (DESIGN.md §8
 * "Presentation", "Commentary"). Templated and deterministic: the race seed picks the
 * phrasing, so a replay reads the same every time. Names are passed in so the sim never
 * needs the world here.
 *
 * Each line is a lead sentence for the stage of the race (the off, early, the middle,
 * halfway, three out, two out, the final furlong, the line), shaped by the margin in
 * front and whether the lead has changed, followed by up to two things worth saying
 * about the rest: trouble in running, a horse making ground, a horse going backwards or
 * tailed off, a rider going for it, one travelling easily, the pace early, the shape of
 * the field at halfway, the back marker, and where our horse is. A template is never
 * used in two consecutive segments, no horse is named twice in a line, and a horse's
 * decline is not reported two segments running unless it has got worse.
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

// ---------------------------------------------------------------------------
// Phrase pools. {L} the leader, {S} the second, {T} the third, {G} the gap in words,
// {N} a named horse, {P} its position in words, {B} its lengths behind in words.

const OFF = [
  "{L} is smartly away and leads them off",
  "{L} pings the gates and goes on",
  "They're off, and {L} shows the way",
  "{L} jumps best and takes them along",
  "A level break, and {L} goes on from {S}",
  "{L} is quickly into stride, {S} alongside",
  "Away they go. {L} wants to lead, {S} tracking",
  "{L} breaks on terms and is soon in front",
];
const SLOW_START = [
  "{N} missed the break",
  "{N} was slowly away and is last",
  "{N} dwelt as the gates opened",
  "{N} lost a couple of lengths leaving the stalls",
  "{N} was last out",
];
const EARLY_CLEAR = [
  "{L} has gone {G} clear early",
  "{L} is out on his own, {G} up on {S}",
  "{L} has opened up a lead of {G}",
  "{L} kicks on early and leads by {G}",
  "{L} is already {G} clear of {S}",
];
const EARLY_NARROW = [
  "{L} leads from {S}",
  "{L} settles in front, {S} on his heels",
  "{L} has the rail and the lead, {S} second",
  "{L} takes them along from {S}",
  "{L} is setting the pace, {S} sits second",
  "{L} leads them into the first bend, {S} close up",
  "Early on it's {L} from {S}",
];
const DISPUTED = [
  "{L} and {S} dispute the lead",
  "{L} and {S} are head to head in front",
  "No one wants to give the lead: {L} and {S} together",
  "{L} and {S} share the lead",
  "It's {L} and {S} upsides in front",
];
const PACE_FAST = [
  "They've gone off hard",
  "A strong gallop from the start",
  "The early pace is quick",
  "They're going a right good clip up front",
];
const PACE_SLOW = [
  "A steady early pace",
  "No great pace on early",
  "They're going no pace up front",
  "A sedate gallop so far",
];
const MIDDLE_HOLD = [
  "{L} still leads by {G}",
  "{L} continues to bowl along, {S} second",
  "{L} holds the lead, {G} back to {S}",
  "Nothing has changed in front: {L} from {S}",
  "{L} is still out in front with {S} in pursuit",
  "{L} leads them along, {S} tracking",
  "In front it's {L}, then {S}",
  "{L} has them strung out, {G} up on {S}",
  "{L} is still in command, {S} his nearest pursuer",
];
const MIDDLE_CHANGE = [
  "{L} has taken over from {S}",
  "{L} strikes the front",
  "{L} has gone on from {S}",
  "A change in front: {L} now leads",
  "{L} has moved up to lead, {S} dropping to second",
];
const HALFWAY = [
  "At halfway {L} leads by {G}",
  "Halfway, and {L} is in front from {S}",
  "They're at the halfway point: {L} from {S}",
  "Half the trip gone and {L} still leads, {G} ahead of {S}",
  "At the halfway stage it's {L}, {S} second",
];
const SPREAD_WIDE = [
  "The field is well strung out",
  "They're strung out over {X} lengths",
  "It's a long way back to the rear",
  "The field has split up, {X} lengths covering them",
];
const SPREAD_TIGHT = [
  "They're tightly bunched",
  "Not much between them, the whole field within {X} lengths",
  "They're all in a heap, {X} lengths covering the lot",
];
const THREE_OUT_HOLD = [
  "Three to run, and {L} leads from {S}",
  "{L} turns in in front with {S} on his outside",
  "Into the straight: {L} from {S}",
  "{L} leads with three to run, {G} ahead of {S}",
  "They're into the home straight and {L} still leads",
  "Straightening up, {L} is in front, {S} going after him",
];
const THREE_OUT_CHANGE = [
  "{L} has swept into the lead",
  "{L} takes it up from {S} turning in",
  "{L} hits the front three out",
  "Into the straight and {L} has gone on",
];
const TWO_OUT_CLOSE = [
  "{L} and {S} together with two to run",
  "It's {L} and {S} going at it two out",
  "{S} is upsides {L} with two to go",
  "{L} and {S} have drawn clear and are locked together",
  "Two out, and there's nothing in it between {L} and {S}",
];
const TWO_OUT_CLEAR = [
  "{L} is {G} clear with two to run",
  "{L} has gone for home, {G} up on {S}",
  "{L} kicks {G} clear, {S} chasing",
  "{L} is in command two out, {S} trying to close",
  "Two furlongs out and {L} has {G} in hand over {S}",
];
const TWO_OUT_CHANGE = [
  "{L} has taken it up two out",
  "{L} hits the front from {S} with two to run",
  "{L} sweeps past {S} two out",
  "Here's {L}, taking over two furlongs out",
];
const FURLONG_CLOSE = [
  "Into the final furlong and it's {L} and {S}, nothing between them",
  "{L} just holds {S} at the furlong pole",
  "{S} is coming at {L} inside the last",
  "{L} and {S} neck and neck inside the final furlong",
  "A furlong to run, and {L} and {S} are at it hammer and tongs",
];
const FURLONG_CLEAR = [
  "{L} is {G} clear at the furlong pole",
  "{L} has them all beaten with a furlong to go",
  "{L} is going to win this, {G} clear of {S}",
  "Inside the last and {L} is well clear",
  "{L} has {G} in hand entering the final furlong",
];
const BETWEEN_CLOSE = [
  "{L} and {S} are still at it with a furlong and a half to run",
  "{S} won't go away: {L} has him to beat",
  "{L} and {S} have the race between them",
  "{L} holds a narrow lead over {S} with a furlong and a half left",
];
const BETWEEN_CLEAR = [
  "{L} is {G} clear and going strongly",
  "{L} has stretched {G} clear of {S}",
  "{L} is drawing away, {G} up on {S}",
  "{L} is in full flight, {S} the only danger",
];
const BETWEEN_CHANGE = [
  "{L} has gone past {S} and leads",
  "{L} takes over from {S}",
  "{L} forges ahead of {S}",
];
const YARDS_CLOSE = [
  "{L} and {S} stride for stride, a hundred yards to go",
  "It's going to be close between {L} and {S}",
  "{S} is throwing everything at {L} in the last hundred yards",
  "Fifty yards to go and {L} just has his head in front of {S}",
];
const YARDS_CLEAR = [
  "{L} is {G} clear with a hundred yards to run",
  "{L} is nearly there, {S} can't get to him",
  "{L} is going to win this comfortably",
  "A hundred yards out and {L} has it won",
];
const YARDS_CHANGE = [
  "{L} has got past {S} in the last hundred yards",
  "{L} gets up in the shadow of the post",
  "{L} has nailed {S} close home",
];
const FURLONG_CHANGE = [
  "{L} has gone past {S} inside the last",
  "{L} gets to the front at the furlong pole",
  "{L} takes it up inside the final furlong",
];
const LINE_SHORT = [
  "{L} gets the verdict by {G} from {S}",
  "{L} just holds on from {S}",
  "{L} wins it on the nod from {S}",
  "A photo, but it's {L} by {G} from {S}",
  "{L} and {S} flash past together; {L} has it by {G}",
];
const LINE_FROM_BEHIND = [
  "{L} gets up to beat {S} by {G}",
  "{L} comes through to win by {G}, {S} second",
  "{L} swoops late and wins by {G}",
  "{L} denies {S} by {G} close home",
  "{L} catches {S} and goes on to win by {G}",
];
const LINE_MADE_ALL = [
  "{L} makes all to win by {G} from {S}",
  "{L} never saw another horse and wins by {G}",
  "{L} leads from pillar to post, {G} clear of {S}",
];
const LINE_PLAIN = [
  "{L} wins by {G} from {S}",
  "{L} has it by {G}, {S} the runner-up",
  "{L} stays on best to win by {G} from {S}",
  "{L} holds {S} by {G} at the line",
  "{L} wins, {S} second, {G} the margin",
];
const LINE_EASY = [
  "{L} wins going away by {G}",
  "{L} strolls home {G} clear of {S}",
  "{L} wins easing down by {G}",
  "{L} is well clear at the line, {G} up on {S}",
];
const THIRD = [", {T} third", " with {T} back in third", "; {T} takes third"];
const MOVER = [
  "{N} is making ground",
  "Here comes {N}, moving up on the outside",
  "{N} is creeping closer",
  "{N} improves into {P}",
  "{N} is picking them off one by one",
  "{N} is staying on strongly",
  "{N} has started to make his move",
  "{N} is closing from {P}",
];
const DROPPING = [
  "{N} is going backwards",
  "{N} has dropped right away",
  "{N} is struggling to go the pace",
  "{N} is losing touch",
  "{N} is toiling",
  "{N} has come off the bridle and is going nowhere",
  "{N} is beaten",
  "{N} is being pushed along and not responding",
  "{N} is treading water",
  "{N} has nothing left",
];
const TAILED_OFF = [
  "{N} is tailed off",
  "{N} is a long way behind now",
  "{N} has been pulled right back and is last",
  "{N} is out the back, {B} behind",
];
const BLOCKED = [
  "{N} is short of room",
  "{N} wants a gap and can't find one",
  "{N} is boxed in on the rail",
  "{N} has nowhere to go",
  "{N} is stuck behind horses",
  "{N} is being hampered",
];
const SWITCHED = [
  "{N} is switched out to find a run",
  "{N} is pulled out for a clear run",
  "{N} comes off the rail looking for room",
  "{N} switches to the outside",
];
const WIDE = [
  "{N} is racing wide",
  "{N} is losing ground out wide",
  "{N} has gone the long way round",
  "{N} is three wide without cover",
];
const KICKED = [
  "{N} is asked for an effort",
  "{N}'s rider gets serious",
  "{N} is being driven along",
  "{N} is given a reminder and picks up",
  "{N} is sent for home",
  "{N} is shaken up",
];
const CHALLENGED = [
  "{N} is being asked to go with them",
  "{N} is under pressure in {P}",
  "{N} is having to work in {P}",
];
const CRUISING = [
  "{N} is travelling well in {P}",
  "{N} is cantering in {P}",
  "{N} is going easily just behind the leaders",
  "{N} hasn't moved a muscle yet in {P}",
  "{N} is still on the bridle",
  "{N} is travelling like a dream in {P}",
];
const OURS = [
  "Our {N} is in {P}, {B} off the lead",
  "{N} sits in {P} for us",
  "{N} is {P}, about {B} back",
  "Our runner {N} is in {P}",
  "{N}, our horse, is {P} at this stage",
];
const OURS_WELL = [
  "Our {N} is going nicely in {P}",
  "{N} is travelling well for us in {P}",
  "Our {N} is sitting pretty in {P}",
];
const OURS_HARD = [
  "Our {N} is already being niggled along in {P}",
  "{N} is having to be ridden for us in {P}",
  "Our {N} is not travelling in {P}",
];
const REAR = [
  "{N} brings up the rear",
  "{N} is last of all, {B} behind",
  "At the back it's {N}",
  "{N} is at the tail of the field",
];

type Stage =
  | "off"
  | "early"
  | "middle"
  | "halfway"
  | "three_out"
  | "two_out"
  | "between"
  | "furlong"
  | "yards"
  | "line";

function stageOf(log: RaceLog, k: number): Stage {
  const S = log.segments.length;
  if (k === 0) return "off";
  if (k === S - 1) return "line";
  const covered = log.segments[k] ?? log.distance_f;
  const left = log.distance_f - covered;
  if (left <= 0.5 + 1e-9) return "yards";
  if (left <= 1 + 1e-9) return "furlong";
  if (left <= 1.5 + 1e-9) return "between";
  if (left <= 2 + 1e-9) return "two_out";
  if (left <= 3 + 1e-9) return "three_out";
  const halfK = halfwaySegment(log);
  if (k === halfK) return "halfway";
  if (k <= 2) return "early";
  return "middle";
}

/** The segment whose end is nearest halfway, if it is neither early nor the finish. */
function halfwaySegment(log: RaceLog): number {
  let best = -1;
  let bestGap = Number.POSITIVE_INFINITY;
  log.segments.forEach((covered, k) => {
    const gap = Math.abs(covered - log.distance_f / 2);
    if (gap < bestGap) {
      bestGap = gap;
      best = k;
    }
  });
  const S = log.segments.length;
  const left = log.distance_f - (log.segments[best] ?? 0);
  if (best <= 1 || best >= S - 1 || left <= 3) return -1;
  return best;
}

/** "a head", "a neck", "half a length", "a length", "two lengths", "six lengths". */
function gapWords(lengths: number): string {
  if (lengths < 0.2) return "a short head";
  if (lengths < 0.4) return "a head";
  if (lengths < 0.7) return "a neck";
  if (lengths < 1) return "half a length";
  if (lengths < 1.4) return "a length";
  if (lengths < 1.9) return "a length and a half";
  if (lengths < 2.6) return "two lengths";
  if (lengths < 3.6) return "three lengths";
  if (lengths < 4.6) return "four lengths";
  if (lengths < 5.6) return "five lengths";
  if (lengths < 7.5) return "six lengths";
  if (lengths < 9.5) return "eight lengths";
  if (lengths < 13) return "ten lengths";
  if (lengths < 18) return "fifteen lengths";
  if (lengths < 25) return "twenty lengths";
  return "a distance";
}

const ORDINALS = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
  "thirteenth",
  "fourteenth",
  "fifteenth",
  "sixteenth",
];
function positionWords(rank: number, n: number): string {
  if (rank === n - 1 && n > 2) return "last";
  if (rank === n - 2 && n > 4) return "second last";
  return ORDINALS[rank] ?? `${rank + 1}th`;
}

/**
 * Picks from a pool for segment k, never the same entry as the previous segment's pick
 * from the same pool (each pool's draw is its own named seed, so it can be recomputed).
 */
function picker(seed: string, k: number) {
  const draw = (pool: readonly string[], name: string, at: number): number =>
    createRng(`${seed}/commentary:${at}/${name}`).int(0, pool.length - 1);
  const used = new Map<string, number>();
  return (pool: readonly string[], name: string): string => {
    let i = draw(pool, name, k);
    if (k > 0 && pool.length > 1 && draw(pool, name, k - 1) === i) i = (i + 1) % pool.length;
    // A second draw from the same pool in this segment takes the next phrasing along.
    const n = used.get(name) ?? 0;
    used.set(name, n + 1);
    if (n > 0) i = (i + n) % pool.length;
    return pool[i] ?? pool[0] ?? "";
  };
}

interface Candidate {
  priority: number;
  runner: number;
  text: string;
}

/**
 * The line for segment k. `ours` marks the player's runners by index, so the commentary
 * keeps an eye on them.
 */
export function segmentCommentary(
  log: RaceLog,
  k: number,
  names: readonly string[],
  ours: ReadonlySet<number> = new Set(),
): string {
  return compose(log, k, names, ours, true).text;
}

/**
 * Builds the line and reports which runners its extras named, so the next segment can
 * look back one and give a horse named last time a rest (`lookBack` stops the recursion
 * at one level).
 */
function compose(
  log: RaceLog,
  k: number,
  names: readonly string[],
  ours: ReadonlySet<number>,
  lookBack: boolean,
): { text: string; extras: number[] } {
  const S = log.segments.length;
  const n = log.runners.length;
  const order = orderAt(log, k);
  const lead = order[0];
  const second = order[1];
  if (!lead || !second) return { text: "", extras: [] };
  const prev = k > 0 ? orderAt(log, k - 1) : null;
  const prevRank = new Map<number, number>();
  if (prev) for (const o of prev) prevRank.set(o.runner, o.rank);
  const prevLeader = prev?.[0]?.runner ?? lead.runner;
  const name = (i: number) => names[i] ?? `No ${i + 1}`;
  const pick = picker(log.seed, k);
  const rng = createRng(`${log.seed}/commentary:${k}/extras`);
  const stage = stageOf(log, k);
  const gap = second.behind;
  const changed = k > 0 && prevLeader !== lead.runner;
  const third = order[2];
  const fill = (t: string, who?: RunnerPosition) =>
    t
      .replace(/\{L\}/g, name(lead.runner))
      .replace(/\{S\}/g, name(second.runner))
      .replace(/\{T\}/g, third ? name(third.runner) : "")
      .replace(/\{G\}/g, gapWords(gap))
      .replace(/\{N\}/g, who ? name(who.runner) : "")
      .replace(/\{P\}/g, who ? positionWords(who.rank, n) : "")
      .replace(/\{B\}/g, who ? gapWords(who.behind) : "");

  const mentioned = new Set<number>([lead.runner, second.runner]);
  const parts: string[] = [];

  // 1. The lead sentence for the stage.
  switch (stage) {
    case "off":
      parts.push(fill(pick(OFF, "off")));
      break;
    case "early":
      parts.push(
        fill(
          gap < 0.4
            ? pick(DISPUTED, "disputed")
            : gap >= 2
              ? pick(EARLY_CLEAR, "early_clear")
              : pick(EARLY_NARROW, "early"),
        ),
      );
      break;
    case "middle":
      parts.push(
        fill(
          changed
            ? pick(MIDDLE_CHANGE, "mid_change")
            : gap < 0.4
              ? pick(DISPUTED, "disputed")
              : pick(MIDDLE_HOLD, "mid"),
        ),
      );
      break;
    case "halfway":
      parts.push(fill(changed ? pick(MIDDLE_CHANGE, "mid_change") : pick(HALFWAY, "halfway")));
      break;
    case "three_out":
      parts.push(
        fill(changed ? pick(THREE_OUT_CHANGE, "three_change") : pick(THREE_OUT_HOLD, "three")),
      );
      break;
    case "two_out":
      parts.push(
        fill(
          changed
            ? pick(TWO_OUT_CHANGE, "two_change")
            : gap < 0.7
              ? pick(TWO_OUT_CLOSE, "two_close")
              : pick(TWO_OUT_CLEAR, "two_clear"),
        ),
      );
      break;
    case "between":
      parts.push(
        fill(
          changed
            ? pick(BETWEEN_CHANGE, "between_change")
            : gap < 0.7
              ? pick(BETWEEN_CLOSE, "between_close")
              : pick(BETWEEN_CLEAR, "between_clear"),
        ),
      );
      break;
    case "furlong":
      parts.push(
        fill(
          changed
            ? pick(FURLONG_CHANGE, "furlong_change")
            : gap < 0.7
              ? pick(FURLONG_CLOSE, "furlong_close")
              : pick(FURLONG_CLEAR, "furlong_clear"),
        ),
      );
      break;
    case "yards":
      parts.push(
        fill(
          changed
            ? pick(YARDS_CHANGE, "yards_change")
            : gap < 0.7
              ? pick(YARDS_CLOSE, "yards_close")
              : pick(YARDS_CLEAR, "yards_clear"),
        ),
      );
      break;
    case "line": {
      const winnerGap = log.result.lengths_behind[1] ?? 0;
      const margin = winnerGap < 0.05 ? "a dead heat" : gapWords(winnerGap);
      const winner = log.result.order[0] ?? lead.runner;
      const runnerUp = log.result.order[1] ?? second.runner;
      const ledAtTwoOut = k >= 2 ? (orderAt(log, k - 2)[0]?.runner ?? winner) === winner : true;
      const ledThroughout = Array.from({ length: k }, (_, j) => orderAt(log, j)[0]?.runner).every(
        (r) => r === winner,
      );
      let pool: readonly string[];
      let poolName: string;
      if (winnerGap < 0.05) {
        pool = ["It's a dead heat between {L} and {S}"];
        poolName = "dead_heat";
      } else if (winnerGap < 0.4) {
        pool = LINE_SHORT;
        poolName = "line_short";
      } else if (ledThroughout && winnerGap >= 1) {
        pool = LINE_MADE_ALL;
        poolName = "line_all";
      } else if (!ledAtTwoOut) {
        pool = LINE_FROM_BEHIND;
        poolName = "line_behind";
      } else if (winnerGap >= 3) {
        pool = LINE_EASY;
        poolName = "line_easy";
      } else {
        pool = LINE_PLAIN;
        poolName = "line_plain";
      }
      const thirdName = log.result.order[2];
      let line = pick(pool, poolName)
        .replace(/\{L\}/g, name(winner))
        .replace(/\{S\}/g, name(runnerUp))
        .replace(/\{G\}/g, margin);
      if (thirdName !== undefined && n >= 4 && rng.next() < 0.6) {
        line += pick(THIRD, "third").replace(/\{T\}/g, name(thirdName));
      }
      parts.push(line);
      return { text: parts.map(sentence).join(" "), extras: [] };
    }
  }

  // 2. Everything else worth saying, by priority; at most two, no horse twice.
  const extras: Candidate[] = [];
  const add = (
    priority: number,
    who: RunnerPosition | null,
    pool: readonly string[],
    poolName: string,
    extra?: (t: string) => string,
  ) => {
    const text = fill(pick(pool, poolName), who ?? undefined);
    extras.push({ priority, runner: who?.runner ?? -1, text: extra ? extra(text) : text });
  };
  const par = energyPar(log, k);
  const energyOf = (i: number) => logCell(log, "energy", i, k);
  const prevEvent = (i: number) => (k > 0 ? logCell(log, "event", i, k - 1) : RACE_EVENT.none);
  const prevEnergy = (i: number) => (k > 0 ? logCell(log, "energy", i, k - 1) : 100);
  const spread = order[n - 1]?.behind ?? 0;

  if (stage === "off") {
    const slow = order.filter((o) => o.event === RACE_EVENT.slow_start);
    if (slow.length > 0) {
      const first = slow[0] as RunnerPosition;
      const list = listNames(slow.slice(0, 3).map((o) => name(o.runner)));
      extras.push({
        priority: 5,
        runner: first.runner,
        text: pick(SLOW_START, "slow").replace(/\{N\}/g, list),
      });
      for (const o of slow) mentioned.add(o.runner);
    }
  }
  if (k === 1 && S >= 5) {
    // The early pace against the race's own middle: the first sectional carries the start.
    const sect = log.result.sectionals_s;
    const perF = sect.map(
      (s, j) =>
        s / Math.max(1e-6, (log.segments[j] ?? 0) - (j > 0 ? (log.segments[j - 1] ?? 0) : 0)),
    );
    const second1 = perF[1] ?? 0;
    const midStart = Math.max(2, Math.floor(S * 0.3));
    const midEnd = Math.max(midStart + 1, S - 3);
    const mid = perF.slice(midStart, midEnd);
    const midMean = mid.length > 0 ? mid.reduce((a, b) => a + b, 0) / mid.length : second1;
    if (second1 > 0 && midMean > 0) {
      if (second1 < midMean * 0.975) add(4, null, PACE_FAST, "pace_fast");
      else if (second1 > midMean * 1.03) add(4, null, PACE_SLOW, "pace_slow");
    }
  }
  if (stage === "halfway") {
    if (spread >= 10)
      add(3, null, SPREAD_WIDE, "spread_wide", (t) => t.replace("{X}", String(Math.round(spread))));
    else if (spread <= 4)
      add(3, null, SPREAD_TIGHT, "spread_tight", (t) =>
        t.replace("{X}", String(Math.max(2, Math.round(spread)))),
      );
  }
  for (const o of order) {
    if (mentioned.has(o.runner)) continue;
    const gained = prevRank.has(o.runner) ? (prevRank.get(o.runner) as number) - o.rank : 0;
    const wasDropping =
      prevEvent(o.runner) === RACE_EVENT.weakened || prevEvent(o.runner) === RACE_EVENT.outpaced;
    const tailedOff = o.behind >= 15;
    const wasTailedOff = (prev?.find((p) => p.runner === o.runner)?.behind ?? 0) >= 15;
    switch (o.event) {
      case RACE_EVENT.blocked:
        if (prevEvent(o.runner) !== RACE_EVENT.blocked) add(5, o, BLOCKED, "blocked");
        break;
      case RACE_EVENT.switched:
        add(5, o, SWITCHED, "switched");
        break;
      case RACE_EVENT.wide:
        if (prevEvent(o.runner) !== RACE_EVENT.wide) add(2, o, WIDE, "wide");
        break;
      case RACE_EVENT.kicked:
        if (o.rank > 1) add(4, o, KICKED, "kicked");
        break;
      case RACE_EVENT.challenged:
        if (o.rank > 1 && energyOf(o.runner) < par && prevEvent(o.runner) !== RACE_EVENT.challenged)
          add(2, o, CHALLENGED, "challenged");
        break;
      case RACE_EVENT.weakened:
      case RACE_EVENT.outpaced:
        if (tailedOff && !wasTailedOff) add(5, o, TAILED_OFF, "tailed");
        else if (!wasDropping) add(5, o, DROPPING, "dropping");
        break;
      default:
        break;
    }
    if (o.event === RACE_EVENT.none || o.event === RACE_EVENT.led) {
      if (tailedOff && !wasTailedOff) add(5, o, TAILED_OFF, "tailed");
      else if (gained <= -3 && k >= 2 && !wasDropping) add(4, o, DROPPING, "dropping");
      else if (gained >= 3 && k >= 2) add(4, o, MOVER, "mover");
      else if (
        stage !== "off" &&
        stage !== "furlong" &&
        stage !== "between" &&
        stage !== "yards" &&
        k >= 2 &&
        o.rank > 1 &&
        energyOf(o.runner) > par + 8 &&
        // Not every segment: a horse already cruising last time waits its turn.
        (!(prevEnergy(o.runner) > energyPar(log, k - 1) + 8 && (prevRank.get(o.runner) ?? 0) > 1) ||
          (k + o.runner) % 3 === 0) &&
        rng.next() < 0.5
      )
        add(3, o, CRUISING, "cruising");
    }
  }
  // Our horse, every other segment or so when nothing else has been said about it.
  for (const i of ours) {
    const me = order.find((o) => o.runner === i);
    if (!me || mentioned.has(i) || extras.some((e) => e.runner === i)) continue;
    if (stage === "off" || stage === "furlong" || stage === "yards") continue;
    if (k % 2 === 1) {
      const e = energyOf(i);
      if (e > par + 8) add(3, me, OURS_WELL, "ours_well");
      else if (e < par - 8) add(3, me, OURS_HARD, "ours_hard");
      else add(3, me, OURS, "ours");
    }
  }
  // The back marker, now and then through the middle.
  if ((stage === "middle" || stage === "halfway") && n >= 6 && rng.next() < 0.25) {
    const last = order[n - 1];
    if (last && !mentioned.has(last.runner) && !extras.some((e) => e.runner === last.runner))
      add(1, last, REAR, "rear");
  }

  // A horse the last line talked about steps back unless it is in trouble or tailed off.
  const prevExtras =
    lookBack && k > 0 ? new Set(compose(log, k - 1, names, ours, false).extras) : new Set<number>();
  for (const c of extras)
    if (c.runner >= 0 && prevExtras.has(c.runner) && c.priority < 5) c.priority -= 2;
  extras.sort((a, b) => b.priority - a.priority);
  const chosen: Candidate[] = [];
  for (const c of extras) {
    if (chosen.length >= 2) break;
    if (c.runner >= 0 && (mentioned.has(c.runner) || chosen.some((d) => d.runner === c.runner)))
      continue;
    chosen.push(c);
    if (c.runner >= 0) mentioned.add(c.runner);
  }
  parts.push(...chosen.map((c) => c.text));

  return { text: parts.map(sentence).join(" "), extras: chosen.map((c) => c.runner) };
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
