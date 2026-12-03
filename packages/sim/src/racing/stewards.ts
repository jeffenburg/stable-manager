import { emptyFlow, type MoneyFlow, move } from "../money/money";
import type {
  Course,
  GoingIndex,
  Horse,
  IsoDate,
  Message,
  Race,
  RaceLog,
  Run,
  World,
} from "../schema";
import { logCell, RACE_EVENT } from "../schema";
import { addDays } from "../time/date";
import { performanceEstimate } from "./handicapper";
import { FIT, perceivedMark, raceFit } from "./placing";

/**
 * The stewards (DESIGN.md §9 "Reputation and integrity", §7; decided 3 Dec 2026). A run
 * of ours is flagged when the horse finishes markedly below the yard's own estimate while
 * it was fit and well placed and met no trouble: the stewards note it. Three flags in a
 * season bring an enquiry and a fine; a fourth a short ban on the horse. Each flag costs
 * the stable integrity. The stewards read the public record and the yard's own belief,
 * never true ability, so a horse the yard overrates is the yard's problem.
 */
export const STEWARDS = {
  /** Markedly below: the performance read from the result is at least this far under the yard's mark for it. */
  belowLb: 10,
  /** And beaten at least this far, so a close finish is never a flag. */
  minBeatenLengths: 6,
  /** Fit: fitness at the off at least this. */
  minFitness: 70,
  /** Well placed: the yard's own trip, going and surface fit clear the entry thresholds. */
  /** Trouble in running excuses it: this many or more blocked, switched or slow-start segments. */
  troubleExcuses: 2,
  flagsForEnquiry: 3,
  flagsForBan: 4,
  /** The fine at an enquiry, by the race's class: £3,500 in Class 1 down to £500 in Class 7. */
  finePerClassStep: 500,
  banDays: 21,
  integrityPerFlag: 3,
  integrityEnquiry: 10,
  integrityBan: 15,
} as const;

export interface FlagInput {
  horse: Horse;
  /** The horse's state at the off, before the race's own changes. */
  fitnessAtOff: number;
  race: Race;
  course: Course;
  going: GoingIndex;
  weight_lb: number;
  run: Run;
  /** Every run in the race, for the winner and the margins. */
  runsInRace: readonly Run[];
  log: RaceLog;
  runnerIndex: number;
  /** The mark of any horse, as the stewards know it. */
  markOf: (horseId: string) => number | null;
}

/** How many segments the runner was blocked, switched or slow away. */
export function troubleCount(log: RaceLog, runnerIndex: number): number {
  let n = 0;
  for (let k = 0; k < log.segments.length; k++) {
    const e = logCell(log, "event", runnerIndex, k);
    if (e === RACE_EVENT.blocked || e === RACE_EVENT.switched || e === RACE_EVENT.slow_start) n++;
  }
  return n;
}

/** Whether a run earns the stewards' flag. */
export function nonTrierFlag(input: FlagInput): boolean {
  const { horse, run, race, course, going } = input;
  if (run.lengths_behind < STEWARDS.minBeatenLengths) return false;
  if (input.fitnessAtOff < STEWARDS.minFitness) return false;
  if (troubleCount(input.log, input.runnerIndex) >= STEWARDS.troubleExcuses) return false;
  const fit = raceFit(horse, race, course, going, input.weight_lb);
  if (fit.trip < FIT.minTrip || fit.going < FIT.minGoing || fit.surface < FIT.minSurface)
    return false;
  const expected = perceivedMark(horse);
  const achieved = performanceEstimate(run, race, input.runsInRace, input.markOf);
  return achieved <= expected - STEWARDS.belowLb;
}

/** The fine at an enquiry for a race of this class. */
export function fineFor(raceClass: number): number {
  return STEWARDS.finePerClassStep * Math.max(1, 8 - raceClass);
}

/** The season a run belongs to: the calendar year of its date. */
export function seasonOf(date: IsoDate): string {
  return date.slice(0, 4);
}

export interface StewardsOutcome {
  world: World;
  messages: Message[];
}

/**
 * The consequences of newly flagged runs of the player's: a note for each, the enquiry
 * and fine at the third flag of the season, the ban at the fourth, and the integrity
 * cost of all of them. `flagged` are runs already carrying the flag and already in
 * `world.runs`; messages are numbered after the world's.
 */
export function applyStewards(
  world: World,
  flagged: readonly Run[],
  date: IsoDate,
  flow: MoneyFlow = emptyFlow(),
): StewardsOutcome {
  const playerId = world.player_stable_id;
  if (playerId === null || flagged.length === 0) return { world, messages: [] };
  const season = seasonOf(date);
  const priorFlags = world.runs.filter(
    (r) =>
      r.stable_id === playerId &&
      r.stewards_flag &&
      seasonOf(r.date) === season &&
      !flagged.some((f) => f.id === r.id),
  ).length;
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const races = new Map(world.races.map((r) => [r.id, r]));
  let w = world;
  const messages: Message[] = [];
  let msgNo = w.messages.length;
  const say = (kind: "stewards", subject: string, body: string, run: Run) =>
    messages.push({
      id: `msg_${String(++msgNo).padStart(6, "0")}`,
      stable_id: playerId,
      date,
      kind,
      from_person: null,
      subject,
      body,
      race_id: run.race_id,
      horse_id: run.horse_id,
      actions: [],
      read_at: null,
    });
  let integrityCost = 0;
  let count = priorFlags;
  for (const run of flagged) {
    count++;
    const horse = horses.get(run.horse_id);
    const name = horse?.name ?? "the horse";
    const track = tracks.get(run.track_id)?.name ?? "the track";
    integrityCost += STEWARDS.integrityPerFlag;
    if (count < STEWARDS.flagsForEnquiry) {
      say(
        "stewards",
        `Stewards' note: ${name}`,
        `The stewards noted the running of ${name} at ${track} and asked for an explanation. ${
          count === STEWARDS.flagsForEnquiry - 1
            ? "That is the second this season; a third means an enquiry."
            : "No action taken."
        }`,
        run,
      );
    } else if (count === STEWARDS.flagsForEnquiry) {
      const raceClass = races.get(run.race_id)?.class ?? run.class;
      const fine = fineFor(raceClass);
      integrityCost += STEWARDS.integrityEnquiry;
      w = move(
        w,
        {
          stable_id: playerId,
          date,
          category: "fine",
          amount: -fine,
          note: `Stewards' enquiry: the running of ${name} at ${track}`,
        },
        flow,
      );
      say(
        "stewards",
        `Stewards' enquiry: ${name}, fined £${fine.toLocaleString("en-GB")}`,
        `After the running of ${name} at ${track}, the third of the season to be noted, the stewards held an enquiry and found the horse had not been given every chance. The yard is fined £${fine.toLocaleString("en-GB")}. One more this season and the horse will be banned.`,
        run,
      );
    } else {
      integrityCost += STEWARDS.integrityBan;
      const until = addDays(date, STEWARDS.banDays);
      w = {
        ...w,
        horses: w.horses.map((h) =>
          h.id === run.horse_id ? { ...h, state: { ...h.state, banned_until: until } } : h,
        ),
      };
      say(
        "stewards",
        `${name} banned for ${STEWARDS.banDays} days`,
        `The stewards found ${name} had again run below its form at ${track} without excuse. The horse may not run until ${until}, and the yard's record is marked.`,
        run,
      );
    }
  }
  w = {
    ...w,
    stables: w.stables.map((s) =>
      s.id === playerId ? { ...s, integrity: Math.max(0, s.integrity - integrityCost) } : s,
    ),
  };
  return { world: w, messages };
}

/** Whether the horse is under a stewards' ban on this date. */
export function isBanned(horse: Horse, date: IsoDate): boolean {
  const until = horse.state.banned_until;
  return until !== null && until !== undefined && date <= until;
}
