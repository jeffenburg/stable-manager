import { emptyFlow, type MoneyFlow, raceMoney } from "../money/money";
import { learnFromRace, raceNote } from "../perception/learn";
import { createRng } from "../rng";
import type {
  Horse,
  IsoDate,
  Message,
  Quirk,
  Race,
  RaceLog,
  Run,
  RunningStyle,
  World,
} from "../schema";
import { logCell } from "../schema";
import { sortById } from "../schema/ordering";
import { perceptionScale, yardAssistant } from "../training/assistant-effects";
import { relationshipAfterRace } from "./booking";
import { clearOrders, sellerAuction } from "./claims";
import { debriefFor, ownerLine, quirkText } from "./debrief";
import { rideFacts, simulateRace } from "./engine";
import { setupFromEntries } from "./entries";
import { followedRan } from "./following";
import { rideText } from "./jockey-news";
import { claimAfterRace } from "./market";
import { yardVoice } from "./messages";
import { type MomentTier, momentFor } from "./moment";
import { applyResultMorale } from "./morale";
import { marketFor } from "./odds";
import { surfaceFamily } from "./rating";
import { applyResultReputation } from "./reputation";
import { applyStewards, nonTrierFlag } from "./stewards";
import { ridersAfterRace } from "./suspensions";

/**
 * Running a race and writing the result back (DESIGN.md §8 "Outputs"): the
 * log is stored, every runner gets a form line, fatigue and freshness move,
 * the running style is confirmed, the record's run and win counts tick up,
 * and each holding yard learns from what it saw. Prize money, the handicapper
 * and injuries come with Phase 2.
 *
 * Deterministic: the race seed is `${world.seed}/run`, and the engine folds
 * the race id in. Running the same world twice gives the same results.
 */

export const RESULT = {
  /** Fatigue added: a base plus so much per furlong, scaled by constitution. */
  fatigueBase: 18,
  fatiguePerFurlong: 1.5,
  /** At constitution 100 the race costs three quarters of the standard amount; at 0, five quarters. */
  constitutionScale: 0.25,
  /** Freshness a run costs: a base plus so much per point of fatigue it added (3 Dec 2026). */
  freshnessBase: 5,
  /** A horse with fewer runs than this is green; a rider's green_horses moves its race's tiredness and the yard's read. */
  greenRuns: 3,
  greenFatigue: 0.2,
  greenLearning: 0.15,
  /** An education ride asked for: this much more, whoever rides. */
  educationBonus: 0.5,
  /** A quirk that shows in a race is learned with this chance (DESIGN.md §7; 5 Dec 2026). */
  quirkLearn: 0.6,
  freshnessPerFatigue: 0.25,
  /** A race closes this share of the gap to full fitness. */
  fitnessGain: 0.1,
  /** Effort scales the fatigue a race adds (DESIGN.md §7). */
  effortFatigue: { look_after: 0.7, normal: 1, all_out: 1.3 },
} as const;

/** The freshness a run takes out of a horse, from the fatigue it added. */
export function freshnessCostOf(fatigueAdded: number): number {
  return RESULT.freshnessBase + fatigueAdded * RESULT.freshnessPerFatigue;
}

export type RaceRunEvent = {
  type: "race_run";
  race_id: string;
  date: IsoDate;
  runners: number;
  winner_horse_id: string;
  /** The player's horses in the race, in finishing order. */
  our_horse_ids: string[];
  /** The moment's weight of each of ours (DESIGN.md §12), for the overlay. */
  our_moments?: { horse_id: string; tier: MomentTier; blow: number }[];
};

/** A race on today's card with a runner of the player's, left for the pre-race screen. */
export type RacePendingEvent = {
  type: "race_pending";
  race_id: string;
  date: IsoDate;
  our_horse_ids: string[];
};

export interface RunRaceResult {
  world: World;
  log: RaceLog;
  event: RaceRunEvent;
}

export function fatigueFor(
  distance_f: number,
  constitution: number,
  effort: keyof typeof RESULT.effortFatigue = "normal",
): number {
  const standard = RESULT.fatigueBase + RESULT.fatiguePerFurlong * distance_f;
  return round1(
    standard *
      (1 - (RESULT.constitutionScale * (constitution - 50)) / 50) *
      RESULT.effortFatigue[effort],
  );
}

/** The style the log shows: where the horse raced over the first two furlongs. */
export function observedStyle(log: RaceLog, runner: number): RunningStyle {
  const k = Math.min(1, log.segments.length - 1);
  const mine = logCell(log, "position", runner, k);
  let rank = 0;
  for (let j = 0; j < log.runners.length; j++) {
    if (j !== runner && logCell(log, "position", j, k) > mine) rank++;
  }
  const n = log.runners.length;
  if (rank === 0) return "front_runner";
  if (rank < Math.max(2, Math.ceil(n * 0.3))) return "prominent";
  if (rank < n * 0.65) return "mid_division";
  return "hold_up";
}

/**
 * Run a declared race and write everything back. `date` is the tick's date for the
 * event; the form line carries the race's own date. Null when there is no field.
 */
export function runRace(
  world: World,
  race: Race,
  date: IsoDate,
  flow?: MoneyFlow,
): RunRaceResult | null {
  const setup = setupFromEntries(world, race);
  if (!setup) return null;
  const log = simulateRace(setup, `${world.seed}/run`);
  // What each ride did beyond the log: the orders ridden, the quirks that showed (DESIGN.md §7).
  const facts = rideFacts(setup, `${world.seed}/run`);
  // The yard's assistant: what we learn from our runs (brief 6.8 part B).
  const asst = yardAssistant(world);
  // The market at the off: the starting price each runner is returned at.
  const spByHorse = new Map(
    marketFor(
      world,
      race,
      setup.course,
      setup.going,
      setup.runners.map((r) => ({
        horse_id: r.horse_id,
        weight_lb: r.weight_lb,
        jockey_id: r.jockey_id,
      })),
    ).map((p) => [p.horse_id, p.decimal]),
  );
  const rng = createRng(`${world.seed}/learn:${race.id}`);
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  const track = world.tracks.find((t) => t.id === race.track_id);
  if (!fixture || !track) return null;
  const surface = surfaceFamily(setup.course);
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const entriesByHorse = new Map(
    world.entries.filter((e) => e.race_id === race.id && e.declared).map((e) => [e.horse_id, e]),
  );

  const updated = new Map<string, Horse>();
  const runs: Run[] = [];
  let runNo = world.runs.length;
  const ourIds: string[] = [];
  /** Quirks learned in this race, by horse, for the debrief. */
  const newQuirks = new Map<string, Quirk[]>();

  for (const [place, runnerIndex] of log.result.order.entries()) {
    const runner = setup.runners[runnerIndex];
    const horse = runner ? horses.get(runner.horse_id) : undefined;
    const entry = runner ? entriesByHorse.get(runner.horse_id) : undefined;
    if (!runner || !horse || !entry) continue;

    // A green horse well educated (DESIGN.md §8 "How the ride matters"; 5 Dec 2026): a rider good
    // with green horses takes some of the race's tiredness off one with under three runs, and
    // the yard learns more from the run; a poor one the reverse.
    const runsBefore =
      horse.state.handicap_marks.find((m) => m.code === race.code)?.runs_count ?? 0;
    // An education ride asked for doubles it, and adds a little whoever rides (DESIGN.md §7).
    const fact = facts[runnerIndex];
    const educated =
      runsBefore < RESULT.greenRuns
        ? ((runner.jockey.green_horses - 50) / 50) * (fact?.orders.education ? 2 : 1) +
          (fact?.orders.education ? RESULT.educationBonus : 0)
        : 0;
    const fatigueAdded = round1(
      fatigueFor(race.distance_f, horse.true_attributes.constitution, runner.effort) *
        (1 - RESULT.greenFatigue * educated),
    );
    const learned = learnFromRace(
      horse,
      {
        distance_f: race.distance_f,
        going: setup.going,
        surface,
        obsScale:
          (1 - RESULT.greenLearning * educated) *
          (runner && entry.stable_id === world.player_stable_id ? perceptionScale(asst) : 1),
        ...(entry.stable_id === world.player_stable_id && asst ? { bias: asst.bias } : {}),
      },
      rng.fork(horse.id),
    );
    const note = raceNote(horse, learned.changes, fatigueAdded);
    const won = place === 0;
    const fitnessAfter = round1(
      Math.min(100, horse.state.fitness + (100 - horse.state.fitness) * RESULT.fitnessGain),
    );

    const marks = horse.state.handicap_marks.map((m) =>
      m.code === race.code
        ? {
            ...m,
            runs_count: m.runs_count + 1,
            wins: m.wins + (won ? 1 : 0),
            pattern_wins:
              won && race.pattern_level
                ? {
                    ...m.pattern_wins,
                    [race.pattern_level]: m.pattern_wins[race.pattern_level] + 1,
                  }
                : m.pattern_wins,
          }
        : m,
    );
    // Quirks that showed are learned, more often than not (DESIGN.md §7 "More instructions").
    const known = learned.perceived.quirks ?? [];
    const learnedQuirks = (fact?.shown ?? []).filter(
      (q) => !known.includes(q) && rng.fork(`quirk:${horse.id}:${q}`).next() < RESULT.quirkLearn,
    );
    if (learnedQuirks.length > 0) newQuirks.set(horse.id, learnedQuirks);
    updated.set(horse.id, {
      ...horse,
      perceived_attributes: {
        ...learned.perceived,
        quirks: learnedQuirks.length > 0 ? [...known, ...learnedQuirks].sort() : known,
      },
      running_style:
        horse.running_style === "unknown" ? observedStyle(log, runnerIndex) : horse.running_style,
      state: {
        ...horse.state,
        fatigue: round1(Math.min(100, horse.state.fatigue + fatigueAdded)),
        freshness: round1(Math.max(0, horse.state.freshness - freshnessCostOf(fatigueAdded))),
        fitness: fitnessAfter,
        handicap_marks: marks,
      },
    });
    runs.push({
      id: `run_${String(++runNo).padStart(6, "0")}`,
      race_id: race.id,
      horse_id: horse.id,
      stable_id: entry.stable_id,
      jockey_person: runner.jockey_id,
      date: fixture.date,
      track_id: track.id,
      course_id: setup.course.id,
      distance_f: race.distance_f,
      going: setup.going,
      surface,
      class: race.class,
      race_type: race.race_type,
      pattern_level: race.pattern_level,
      position: place + 1,
      runners: log.runners.length,
      lengths_behind: log.result.lengths_behind[place] ?? 0,
      weight_lb: runner.weight_lb,
      phrase: log.phrases[runnerIndex] ?? "",
      fatigue_added: fatigueAdded,
      fitness_change: round1(fitnessAfter - horse.state.fitness),
      staff_note: note,
      stewards_flag: false,
      sp: spByHorse.get(horse.id),
    });
    if (world.player_stable_id !== null && entry.stable_id === world.player_stable_id) {
      ourIds.push(horse.id);
    }
  }

  // The stewards watch our runners: a flag for a run far below the yard's own estimate
  // while fit, well placed and unhampered (DESIGN.md §9).
  const markBefore = (id: string) =>
    horses.get(id)?.state.handicap_marks.find((m) => m.code === race.code)?.mark ?? null;
  const flagged: Run[] = [];
  if (world.player_stable_id !== null) {
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i] as Run;
      if (r.stable_id !== world.player_stable_id) continue;
      const horse = horses.get(r.horse_id);
      const runnerIndex = log.runners.indexOf(r.horse_id);
      const runner = setup.runners[runnerIndex];
      if (!horse || !runner || runnerIndex < 0) continue;
      const flag = nonTrierFlag({
        horse,
        fitnessAtOff: horse.state.fitness,
        race,
        course: setup.course,
        going: setup.going,
        weight_lb: runner.weight_lb,
        run: r,
        runsInRace: runs,
        log,
        runnerIndex,
        markOf: markBefore,
      });
      if (flag) {
        runs[i] = { ...r, stewards_flag: true };
        flagged.push(runs[i] as Run);
      }
    }
  }

  // The debrief: one message per runner of ours, from the assistant, with the owner's line.
  const messages: Message[] = [];
  const ourMoments: NonNullable<RaceRunEvent["our_moments"]> = [];
  if (world.player_stable_id !== null && ourIds.length > 0) {
    const assistant = yardVoice(world);
    let msgNo = world.messages.length;
    for (const horseId of ourIds) {
      const horse = horses.get(horseId);
      const run = runs.find((r) => r.horse_id === horseId);
      const runnerIndex = log.runners.indexOf(horseId);
      if (!horse || !run || runnerIndex < 0) continue;
      const drng = createRng(`${world.seed}/debrief:${race.id}:${horseId}`);
      const owner = world.people.find((p) => p.id === horse.owner_id);
      // The moment's weight (DESIGN.md §12): weighed once, kept on the run, read by every voice.
      const moment = momentFor({
        world,
        race,
        run,
        runsInRace: runs,
        horsesBefore: horses,
        trackPrestige: track.prestige,
        prizeDistribution:
          world.jurisdictions.find((j) => j.code === track.jurisdiction)?.rules
            .prize_distribution ?? [],
      });
      run.moment = moment;
      ourMoments.push({ horse_id: horseId, tier: moment.tier, blow: moment.blow });
      const winnerRun = runs.find((r) => r.position === 1);
      const debrief = debriefFor({
        log,
        runner: runnerIndex,
        horse,
        run,
        trackName: track.name,
        going: setup.going,
        rng: drng.fork("assistant"),
        moment,
        winnerName:
          winnerRun && winnerRun.horse_id !== horse.id
            ? horses.get(winnerRun.horse_id)?.name
            : undefined,
      });
      const ownerText =
        owner?.role === "owner"
          ? `\n\n${owner.first_name} ${owner.last_name}: "${ownerLine(owner, horse, run, drng.fork("owner"), moment)}"`
          : "";
      messages.push({
        id: `msg_${String(++msgNo).padStart(6, "0")}`,
        stable_id: world.player_stable_id,
        date,
        kind: "race_debrief",
        from_person: assistant?.id ?? null,
        subject: `${horse.name}: ${run.position === 1 ? "won" : `${ordinalWord(run.position)} of ${run.runners}`} at ${track.name}`,
        body: `${debrief}${rideText(world, run, log, runnerIndex)}${quirkText(horse, newQuirks.get(horseId) ?? [])}${ownerText}`,
        race_id: race.id,
        horse_id: horseId,
        actions: [],
        read_at: null,
      });
    }
  }

  // Horses the player follows that ran today: a line each from the office (DESIGN.md §12).
  messages.push(
    ...followedRan(
      { ...world, messages: [...world.messages, ...messages] },
      race,
      runs,
      track.name,
      date,
    ),
  );
  const winnerIndex = log.result.order[0] ?? 0;
  const written: World = {
    ...world,
    horses: world.horses.map((h) => updated.get(h.id) ?? h),
    races: world.races.map((r) => (r.id === race.id ? { ...r, status: "run" as const } : r)),
    runs: [...world.runs, ...runs],
    // Off-time order across a day's meetings is not id order; the World keeps logs sorted by id.
    race_logs: sortById([...world.race_logs, { id: race.id, log }]),
    messages: [...world.messages, ...messages],
  };
  const theFlow = flow ?? emptyFlow();
  const paid = raceMoney(written, race, log, [...entriesByHorse.values()], date, theFlow);
  const stewards = applyStewards(paid, flagged, date, theFlow);
  const afterStewards: World = {
    ...stewards.world,
    messages: [...stewards.world.messages, ...stewards.messages],
  };
  // A claiming race: the AI yards may take any runner at the price.
  const claims = claimAfterRace(
    afterStewards,
    race,
    log,
    date,
    createRng(`${world.seed}/claim:${race.id}`),
    theFlow,
  );
  // A selling race: the winner goes under the hammer. Then the player's orders on the race go.
  // Each step numbers its messages after the ones before it, so they are written in as they go.
  const auction = sellerAuction(
    { ...claims.world, messages: [...claims.world.messages, ...claims.messages] },
    race,
    log,
    date,
    createRng(`${world.seed}/auction:${race.id}`),
    theFlow,
  );
  const settled = clearOrders(
    { ...auction.world, messages: [...auction.world.messages, ...auction.messages] },
    race.id,
  );
  // What the result does to names: the yards' reputation and the horses' value.
  const reputed = ridersAfterRace(
    relationshipAfterRace(applyResultReputation(settled, race, runs), runs),
    race,
    runs,
    date,
  );
  // The yard's morale moves with the day's weight (DESIGN.md §9, brief 6.3b §6).
  const cheered = applyResultMorale(reputed, ourMoments);
  return {
    world: cheered,
    log,
    event: {
      type: "race_run",
      race_id: race.id,
      date,
      runners: log.runners.length,
      winner_horse_id: log.runners[winnerIndex] ?? "",
      our_horse_ids: ourIds,
      our_moments: ourMoments,
    },
  };
}

/** Form lines for one horse, latest first. */
export function formFor(world: World, horseId: string): Run[] {
  return world.runs
    .filter((r) => r.horse_id === horseId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

function ordinalWord(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  const s = n % 10;
  return `${n}${s === 1 ? "st" : s === 2 ? "nd" : s === 3 ? "rd" : "th"}`;
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}
