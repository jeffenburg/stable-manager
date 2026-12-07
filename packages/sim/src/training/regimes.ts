import { updateEstimate } from "../perception/learn";
import { MORALE, moodLine, shiftMorale } from "../racing/morale";
import { perceivedMark } from "../racing/placing";
import type { Rng } from "../rng";
import type {
  Facilities,
  Horse,
  Injury,
  IsoDate,
  Message,
  Plan,
  PlanMode,
  Regime,
  RegimeKind,
  Staff,
  TrainerPersonality,
  TrainingPolicy,
  WorkGallop,
  World,
} from "../schema";
import { isWinter } from "../season/turf";
import { dayNumber, daysBetween, isoWeekday, racingAge } from "../time/date";
import {
  fitnessShift,
  horsemanshipFactor,
  managementShift,
  perceptionScale,
  yardAssistant,
} from "./assistant-effects";
import { injuryOptions, severityWords, treatmentCost } from "./injuries";
import {
  backInTrainingNote,
  INJURY_NEWS,
  injuryEntriesNote,
  injuryMoraleDelta,
} from "./injury-news";
import {
  GALLOP_AWAY,
  GALLOP_SPRINT,
  GALLOP_SUSTAINED,
  GALLOP_UPHILL,
  PULLS,
  pickWork,
  READY,
  RISING,
  ROUTINE,
  STALE_NOTE,
  STAYS,
  TIRED,
  TOE,
  UNFIT,
  UNKNOWN,
  VET_CLOSE,
  VET_OPEN,
  type WorkContext,
} from "./work-words";

/**
 * Training regimes, minimal (DESIGN.md §6, §20). One regime per horse; the
 * day tick applies it: fitness moves toward the regime's ceiling at the
 * table's weekly rate, fatigue recovers by constitution less the regime's
 * load, freshness answers rest and overwork, and an injury is rolled against
 * soundness and fatigue with the regime's multiplier. Work mornings narrow
 * the yard's bands a little and, once a week, the work rider reports. No
 * facilities, group presets or long-term attribute pull yet (Phase 2).
 */

export interface RegimeSpec {
  code: string;
  label: string;
  /** One line for the regime sheet. */
  effect: string;
  /** Fitness the regime builds toward, and the weekly rate up to it and down to it. */
  ceiling: number;
  upPerWeek: number;
  downPerWeek: number;
  /** Fatigue added per day, and how much faster than normal the horse recovers. */
  loadPerDay: number;
  recoveryMult: number;
  freshnessPerDay: number;
  injuryMult: number;
  /** Gallop mornings: the regime counts as work for reports and perception. */
  work: boolean;
}

export const REGIMES: Record<RegimeKind, RegimeSpec> = {
  box_rest: {
    code: "BR",
    label: "Box rest",
    effect: "Loses fitness fast; recovers fatigue fastest; no risk. For injuries.",
    ceiling: 40,
    upPerWeek: 0,
    downPerWeek: 6,
    loadPerDay: 0,
    recoveryMult: 1.5,
    freshnessPerDay: 2,
    injuryMult: 0,
    work: false,
  },
  easy: {
    code: "EA",
    label: "Easy",
    effect: "Hack and walker. Lets a horse down gently; the week after a race.",
    ceiling: 55,
    upPerWeek: 0,
    downPerWeek: 3,
    loadPerDay: 0,
    recoveryMult: 1.25,
    freshnessPerDay: 1.5,
    injuryMult: 0.3,
    work: false,
  },
  routine: {
    code: "RC",
    label: "Routine canters",
    effect: "Ticks over. Holds fitness around three-quarters; low risk.",
    ceiling: 75,
    upPerWeek: 3,
    downPerWeek: 1,
    loadPerDay: 1,
    recoveryMult: 1,
    freshnessPerDay: 0.5,
    injuryMult: 0.5,
    work: false,
  },
  work: {
    code: "WK",
    label: "Work",
    effect: "One gallop a week. Builds to a run; some wear.",
    ceiling: 90,
    upPerWeek: 6,
    downPerWeek: 0.5,
    loadPerDay: 2.5,
    recoveryMult: 1,
    freshnessPerDay: -0.5,
    injuryMult: 1,
    work: true,
  },
  strong_work: {
    code: "SW",
    label: "Strong work",
    effect: "Two gallops a week. Gets a horse fit fast; hard on legs.",
    ceiling: 100,
    upPerWeek: 8,
    downPerWeek: 0,
    loadPerDay: 4.5,
    recoveryMult: 1,
    freshnessPerDay: -1.5,
    injuryMult: 2.2,
    work: true,
  },
  swimming: {
    code: "SM",
    label: "Swimming",
    effect: "Fitness without the pounding. Slow, very safe; for legs.",
    ceiling: 85,
    upPerWeek: 4,
    downPerWeek: 0.5,
    loadPerDay: 1,
    recoveryMult: 1.1,
    freshnessPerDay: 0.5,
    injuryMult: 0.15,
    work: false,
  },
  away_day: {
    code: "AD",
    label: "Away day",
    effect: "Stalls and travel practice. Educates a green horse; some fitness.",
    ceiling: 85,
    upPerWeek: 4,
    downPerWeek: 0.5,
    loadPerDay: 2.5,
    recoveryMult: 1,
    freshnessPerDay: -1,
    injuryMult: 1,
    work: true,
  },
  turned_out: {
    code: "TO",
    label: "Turned out",
    effect: "The winter holiday in a paddock. Fitness goes; body and mind recover.",
    ceiling: 30,
    upPerWeek: 0,
    downPerWeek: 5,
    loadPerDay: 0,
    recoveryMult: 1.6,
    freshnessPerDay: 2.5,
    injuryMult: 0.2,
    work: false,
  },
};

/**
 * The winter holiday (DESIGN.md §6 "Turned out"; 5 Dec 2026): who the chooser turns out
 * between the last turf meeting and February.
 */
export const TURN_OUT = {
  /** A turf horse on the yard's view: its turf preference this far above its all-weather one. */
  turfEdge: 0.1,
  /** One of the yard's better horses: rated this or more on the yard's view. */
  rested: 85,
} as const;

/** Whether the yard would turn a horse out for the winter, all else being equal. */
export function winterHoliday(horse: Horse, yard: YardShape | undefined): boolean {
  if (yard?.personality === "all_weather_specialist") return false;
  const p = horse.perceived_attributes.surface_pref;
  return p.turf.mean - p.aw.mean >= TURN_OUT.turfEdge || perceivedMark(horse) >= TURN_OUT.rested;
}

export const TRAINING = {
  /** Daily injury probability at multiplier 1, soundness 60, no fatigue: about 1.2 % a week (§20). */
  baseDailyInjury: 0.0017,
  /** Fatigue multipliers on the roll: above 40, and above 70 (doubles, §20). */
  fatigueMultHigh: 1.3,
  fatigueMultVeryHigh: 2,
  /** The vet writes when the week's risk is above this. */
  warnWeeklyRiskAbove: 0.05,
  /** Freshness drains when fatigue sits above this. */
  overworkFatigue: 60,
  /** Observation σ of a work morning: a race is 8, a gallop tells far less. */
  workObsSd: 25,
  /** Days between work reports and vet warnings per horse. */
  reportEveryDays: 7,
  /** How long a healed injury's recurrence risk stays on the roll. */
  recurrenceDays: 90,
  /** A healed injury list is kept this long. */
  historyKept: 6,
  /** The head lad writes when a horse's freshness falls below this (DESIGN.md §5, 3 Dec 2026). */
  staleBelow: 40,
} as const;

export const DEFAULT_REGIME: Regime = { kind: "routine", gallop: null };

export function regimeOf(horse: Horse): Regime {
  return horse.state.regime ?? DEFAULT_REGIME;
}

/**
 * Set a horse's regime by hand; a work regime without a gallop type gets a sustained one.
 * Setting a regime takes the horse out of the assistant's hands (DESIGN.md §6).
 */
export function setRegime(world: World, horseId: string, regime: Regime): World {
  // A yearling is being broken in: it has no regime to set (DESIGN.md §11 "The new crop").
  if (world.horses.find((h) => h.id === horseId)?.status === "yearling") return world;
  const gallop: WorkGallop | null =
    regime.kind === "work" || regime.kind === "strong_work" ? (regime.gallop ?? "sustained") : null;
  return {
    ...world,
    horses: world.horses.map((h) =>
      h.id === horseId
        ? {
            ...h,
            state: {
              ...h.state,
              regime: { kind: regime.kind, gallop },
              plan: { ...planOf(h), mode: "manual" },
            },
          }
        : h,
    ),
  };
}

/**
 * Who sets the horse's regime. A horse without a plan is the assistant's, unless a regime
 * was set by hand before plans existed (saves from before 3 Dec 2026), which reads as manual.
 */
export function planOf(horse: Horse): Plan {
  return (
    horse.state.plan ?? { mode: horse.state.regime ? "manual" : "assistant", target_race_id: null }
  );
}

/** Hand a horse to the assistant, or take it into the trainer's hands. */
export function setPlanMode(world: World, horseId: string, mode: PlanMode): World {
  if (world.horses.find((h) => h.id === horseId)?.status === "yearling") return world;
  return {
    ...world,
    horses: world.horses.map((h) =>
      h.id === horseId ? { ...h, state: { ...h.state, plan: { ...planOf(h), mode } } } : h,
    ),
  };
}

/** The player's standing rules for the assistant (DESIGN.md §6). */
export const DEFAULT_POLICY: TrainingPolicy = {
  ease_after_run: true,
  ease_days: 5,
  min_freshness: 35,
  target_fitness: 85,
  strong_work: false,
  forward_idle: true,
};

export function policyOf(
  stable: { training_policy?: TrainingPolicy | null } | undefined,
): TrainingPolicy {
  return stable?.training_policy ?? DEFAULT_POLICY;
}

/** Set the player's standing rules. */
export function setTrainingPolicy(world: World, policy: TrainingPolicy): World {
  return {
    ...world,
    stables: world.stables.map((s) =>
      s.id === world.player_stable_id ? { ...s, training_policy: policy } : s,
    ),
  };
}

/** Daily fatigue recovery before the regime's load (§20). */
export function recoveryPerDay(constitution: number): number {
  return 2 + constitution / 25;
}

/**
 * The state a horse in the trainer's hands takes on the day its last injury heals, when it is
 * still on box rest (7 Dec 2026: it stayed there until the trainer changed it, and its aim's
 * build-up showed months of box rest). With a target it goes to the assistant, whose build-up
 * runs from the target; without one, easy canters, still in the trainer's hands. Else nothing.
 */
export function healedOffBoxRest(
  horse: Horse,
  statusNow: Horse["status"],
): Partial<Horse["state"]> {
  const s = horse.state;
  if (horse.status !== "injured" || statusNow !== "in_training") return {};
  if (planOf(horse).mode !== "manual" || s.regime?.kind !== "box_rest") return {};
  if (s.plan?.target_race_id) return { plan: { ...planOf(horse), mode: "assistant" } };
  return { regime: { kind: "easy", gallop: null } };
}

/** The day's injury probability for a horse on a regime. */
export function dailyInjuryRisk(horse: Horse, regime: Regime, date?: IsoDate): number {
  const spec = REGIMES[regime.kind];
  const soundness = horse.true_attributes.soundness;
  const fatigue = horse.state.fatigue;
  const fatigueMult =
    fatigue > 70 ? TRAINING.fatigueMultVeryHigh : fatigue > 40 ? TRAINING.fatigueMultHigh : 1;
  const recurrence = date ? recurrenceMultiplier(horse, date) : 1;
  return (
    TRAINING.baseDailyInjury * spec.injuryMult * (1.6 - soundness / 100) * fatigueMult * recurrence
  );
}

/**
 * A horse back from an injury carries its recurrence risk for a while (DESIGN.md §5):
 * the daily roll is multiplied by 1 + 2 × the latest healed injury's risk for
 * `recurrenceDays` after it came back.
 */
export function recurrenceMultiplier(horse: Horse, date: IsoDate): number {
  const history = horse.state.injury_history;
  const last = history && history.length > 0 ? history[history.length - 1] : undefined;
  if (!last) return 1;
  const since = daysBetween(last.healed, date);
  if (since < 0 || since > TRAINING.recurrenceDays) return 1;
  return 1 + 2 * last.recurrence_risk;
}

export function weeklyRisk(daily: number): number {
  return 1 - (1 - daily) ** 7;
}

/**
 * How each kind of trainer runs a yard (DESIGN.md §12, built 3 Dec 2026): the regime
 * library is the player's, the choice is the personality's. Days of easy work after a
 * run; the fitness the yard wants a horse at for a run; whether it will use strong work
 * to get there; whether it brings idle horses forward or lets them tick over; how low
 * freshness may fall before the horse gets an easy week.
 */
export const YARD_STYLE: Record<TrainerPersonality, TrainingPolicy> = {
  /** Keeps them short of peak until the handicapper has had his say. */
  plotter: {
    ease_after_run: true,
    ease_days: 6,
    target_fitness: 80,
    strong_work: false,
    forward_idle: false,
    min_freshness: 40,
  },
  /** Patient, well-found, horses looked after. */
  classic_yard: {
    ease_after_run: true,
    ease_days: 6,
    target_fitness: 90,
    strong_work: false,
    forward_idle: true,
    min_freshness: 45,
  },
  /** Keeps a string busy all year. */
  all_weather_specialist: {
    ease_after_run: true,
    ease_days: 4,
    target_fitness: 88,
    strong_work: true,
    forward_idle: true,
    min_freshness: 30,
  },
  /** Everything for the big week: fit when it matters, fresh before it. */
  festival_targeter: {
    ease_after_run: true,
    ease_days: 5,
    target_fitness: 92,
    strong_work: true,
    forward_idle: false,
    min_freshness: 45,
  },
  balanced: DEFAULT_POLICY,
  /** Turns horses over; gets them fit fast and runs them. */
  trader: {
    ease_after_run: true,
    ease_days: 4,
    target_fitness: 88,
    strong_work: true,
    forward_idle: true,
    min_freshness: 30,
  },
};

/** What a yard has to train with, for the AI's choice of gallop and regime. */
export interface YardShape {
  personality: TrainerPersonality;
  facilities: Facilities;
  /** The rules the yard trains by: the personality's, or the player's standing rules. */
  policy: TrainingPolicy;
}

/** Why today's regime is what it is, for the profile and the Yard (DESIGN.md §6, §14). */
export type RegimeReason =
  | "injured"
  | "after_run"
  | "tired"
  | "stale"
  | "building"
  | "ready"
  | "forward"
  | "stalls"
  | "ticking_over"
  | "freshening"
  | "waiting"
  | "wintering"
  | "manual";

export const REASON_WORDS: Record<RegimeReason, string> = {
  injured: "injured",
  after_run: "after a run",
  tired: "tired",
  stale: "needs freshening",
  building: "building for a run",
  ready: "fit for the run",
  forward: "brought forward",
  stalls: "stalls practice",
  ticking_over: "ticking over",
  freshening: "freshening up for the day",
  waiting: "waiting for the build-up",
  wintering: "turned out for the winter",
  manual: "the trainer's choice",
};

export interface RegimeChoice {
  regime: Regime;
  reason: RegimeReason;
}

const BOX_REST: Regime = { kind: "box_rest", gallop: null };
const EASY: Regime = { kind: "easy", gallop: null };

/**
 * The daily chooser shared by the AI yards and the assistant trainer (DESIGN.md §6): box
 * rest when injured; easy after a run, when tired or when stale; with a run inside a
 * fortnight, work toward the yard's target fitness (strong work where the rules allow, a
 * sprint gallop for a sprinter, the hill where there is one); idle horses brought forward
 * where the rules say so, an away day for a green two-year-old where the yard has stalls;
 * routine canters otherwise.
 */
export function chooseRegime(
  horse: Horse,
  yard: YardShape | undefined,
  index: RegimeIndex,
  date: IsoDate,
): RegimeChoice {
  if (horse.status === "injured") return { regime: BOX_REST, reason: "injured" };
  const policy = yard?.policy ?? DEFAULT_POLICY;
  const facilities = yard?.facilities;
  const s = horse.state;
  const lastRun = index.lastRun.get(horse.id);
  if (policy.ease_after_run && lastRun && daysBetween(lastRun, date) <= policy.ease_days)
    return { regime: EASY, reason: "after_run" };
  if (s.fatigue >= 70) return { regime: EASY, reason: "tired" };
  if (s.freshness < policy.min_freshness) return { regime: EASY, reason: "stale" };
  const gallop = gallopFor(horse, facilities);
  const target = index.targets.get(horse.id);
  const built = buildRegime(
    s.fitness,
    s.fatigue,
    target ? target.day - dayNumber(date) : null,
    index.runningSoon.has(horse.id),
    policy,
    gallop,
  );
  if (built) return built;
  // The winter: turf horses and the better ones out in the paddock until February.
  if (index.winter && winterHoliday(horse, yard))
    return { regime: { kind: "turned_out", gallop: null }, reason: "wintering" };
  if (policy.forward_idle && s.fitness < 55 && s.fatigue < 50)
    return { regime: { kind: "work", gallop }, reason: "forward" };
  // A green two-year-old gets an away day for the stalls, once a fortnight, where the yard has them.
  const runs = s.handicap_marks[0]?.runs_count ?? 0;
  if (
    runs === 0 &&
    facilities?.stalls &&
    racingAge(horse.dob, date) === 2 &&
    (dayNumber(date) + hash(horse.id)) % 14 === 0
  ) {
    return { regime: { kind: "away_day", gallop: null }, reason: "stalls" };
  }
  return { regime: DEFAULT_REGIME, reason: "ticking_over" };
}

/** The build-up to a run (DESIGN.md §6 "Aim at"): how far out the assistant starts, and the last days. */
export const TARGET = {
  /** With a target this many days out or less, the horse is trained as if entered. */
  nearDays: 14,
  /** The assistant plans a build-up from this far out. */
  buildDays: 56,
  /** The last days before the race are routine canters once the horse is near enough its target. */
  finalDays: 3,
  finalSlack: 3,
  /** Start working when the days left exceed the days needed by no more than this. */
  slackDays: 7,
  /** The secretary writes this many days before entries close for the target. */
  remindDays: 3,
} as const;

/** Days of work mornings needed to lift fitness to the target at the work regime's rate. */
export function daysOfWorkNeeded(fitness: number, target: number): number {
  if (fitness >= target) return 0;
  return Math.ceil((target - fitness) / (REGIMES.work.upPerWeek / 7));
}

/**
 * The rule for a horse with a run coming: `daysTo` the target race (null when none), or an
 * entry inside the fortnight. Freshen in the last days once near the target; inside the
 * fortnight work (strong work where allowed and far short) until the target is reached;
 * further out, start work when the days left are about the days needed, else wait. Null
 * when no run is in view. Pure in fitness and fatigue, so the build-up strip can project it.
 */
export function buildRegime(
  fitness: number,
  fatigue: number,
  daysTo: number | null,
  enteredSoon: boolean,
  policy: TrainingPolicy,
  gallop: WorkGallop,
): RegimeChoice | null {
  const target = policy.target_fitness;
  if (daysTo !== null && daysTo <= TARGET.finalDays && fitness >= target - TARGET.finalSlack)
    return { regime: DEFAULT_REGIME, reason: "freshening" };
  if (enteredSoon || (daysTo !== null && daysTo <= TARGET.nearDays)) {
    if (policy.strong_work && fitness < target - 15 && fatigue < 40)
      return { regime: { kind: "strong_work", gallop }, reason: "building" };
    return fitness < target
      ? { regime: { kind: "work", gallop }, reason: "building" }
      : { regime: DEFAULT_REGIME, reason: "ready" };
  }
  // The window is the usual eight weeks, or longer for a horse that needs longer: one back
  // from the paddock at 30 needs nine (7 Dec 2026: it came in a week late and was short).
  const need = daysOfWorkNeeded(fitness, target);
  if (
    daysTo !== null &&
    daysTo <= Math.max(TARGET.buildDays, TARGET.finalDays + need + TARGET.slackDays)
  ) {
    return daysTo - TARGET.finalDays - need <= TARGET.slackDays
      ? { regime: { kind: "work", gallop }, reason: "building" }
      : { regime: DEFAULT_REGIME, reason: "waiting" };
  }
  return null;
}

/** The gallop a horse works on: the sprint gallop for a sprinter, the hill where there is one. */
export function gallopFor(horse: Horse, facilities: Facilities | undefined): WorkGallop {
  return horse.perceived_attributes.optimal_trip.mean <= 7
    ? "sprint"
    : facilities?.gallops.includes("uphill")
      ? "uphill"
      : "sustained";
}

/**
 * What a horse does today and why: an AI yard's choice; for ours, the assistant's choice
 * when the horse is in his hands, else the regime the trainer set, except for the easy
 * days after a run while that rule is on.
 */
export function regimeToday(
  horse: Horse,
  world: World,
  date: IsoDate,
  index: RegimeIndex = regimeIndex(world, date),
): RegimeChoice {
  const yard = horse.stable_id ? index.yards.get(horse.stable_id) : undefined;
  const ours = horse.stable_id !== null && horse.stable_id === world.player_stable_id;
  if (!ours || planOf(horse).mode === "assistant") return chooseRegime(horse, yard, index, date);
  const policy = yard?.policy ?? DEFAULT_POLICY;
  const lastRun = index.lastRun.get(horse.id);
  if (policy.ease_after_run && lastRun && daysBetween(lastRun, date) <= policy.ease_days)
    return { regime: EASY, reason: "after_run" };
  return { regime: regimeOf(horse), reason: "manual" };
}

/** Today's regime for any horse in the world (the tick's view). */
export function regimeFor(
  horse: Horse,
  world: World,
  date: IsoDate,
  index: RegimeIndex = regimeIndex(world, date),
): Regime {
  return regimeToday(horse, world, date, index).regime;
}

/** An AI yard's choice, by its trainer's personality. */
export function aiRegime(
  horse: Horse,
  world: World,
  date: IsoDate,
  index: RegimeIndex = regimeIndex(world, date),
): Regime {
  const yard = horse.stable_id ? index.yards.get(horse.stable_id) : undefined;
  return chooseRegime(horse, yard, index, date).regime;
}

/** What `aiRegime` reads of the world, built once per tick rather than once per horse. */
export interface RegimeIndex {
  /** Each horse's latest run date. */
  lastRun: Map<string, IsoDate>;
  /** Horses with a live entry in the next fortnight. */
  runningSoon: Set<string>;
  /** Each horse's target race, by day number (DESIGN.md §6 "Aim at"), while it is still ahead. */
  targets: Map<string, { race_id: string; day: number }>;
  /** Each stable's trainer personality and facilities. */
  yards: Map<string, YardShape>;
  /** The day is in the winter: after the last turf meeting, to 31 January. */
  winter: boolean;
}

export function regimeIndex(world: World, date: IsoDate): RegimeIndex {
  const lastRun = new Map<string, IsoDate>();
  for (const r of world.runs) {
    const latest = lastRun.get(r.horse_id);
    if (latest === undefined || r.date > latest) lastRun.set(r.horse_id, r.date);
  }
  const today = dayNumber(date);
  const fixtureDay = new Map(world.fixtures.map((f) => [f.id, dayNumber(f.date)]));
  const raceDay = new Map(world.races.map((r) => [r.id, fixtureDay.get(r.fixture_id)]));
  const runningSoon = new Set<string>();
  for (const e of world.entries) {
    if (e.withdrawn_reason !== null) continue;
    const d = raceDay.get(e.race_id);
    if (d !== undefined && d >= today && d - today <= 14) runningSoon.add(e.horse_id);
  }
  const targets = new Map<string, { race_id: string; day: number }>();
  for (const h of world.horses) {
    const target = h.state.plan?.target_race_id ?? null;
    if (!target) continue;
    const d = raceDay.get(target);
    if (d !== undefined && d >= today) targets.set(h.id, { race_id: target, day: d });
  }
  const trainers = new Map(
    world.people.flatMap((p) => (p.role === "trainer" ? [[p.id, p.attributes.personality]] : [])),
  );
  const yards = new Map<string, YardShape>(
    world.stables.map((s) => {
      const personality = trainers.get(s.trainer_person) ?? "balanced";
      const policy = s.id === world.player_stable_id ? policyOf(s) : YARD_STYLE[personality];
      return [s.id, { personality, facilities: s.facilities, policy }];
    }),
  );
  return { lastRun, runningSoon, targets, yards, winter: isWinter(world, date) };
}

export interface TrainingDay {
  horse: Horse;
  /** A new injury today, if the roll went against the horse. */
  injury: Injury | null;
  /** The week's injury risk on this regime, for the vet. */
  weekly_risk: number;
  /** The horse worked a gallop morning today (for reports and perception). */
  worked: boolean;
}

/** One day of a regime on one horse. Healing runs here too. */
export function trainHorse(
  horse: Horse,
  regime: Regime,
  date: IsoDate,
  rng: Rng,
  /** The day's injury risk × this: an assistant's horsemanship heads some off (brief 6.8 part B). */
  riskMult = 1,
  /** A delegated horse's fitness: the ceiling moved and the climb scaled by the assistant (5 Dec 2026). */
  fitnessShift: { ceiling: number; rate: number } = { ceiling: 0, rate: 1 },
): TrainingDay {
  const spec = REGIMES[regime.kind];
  const a = horse.true_attributes;
  const s = horse.state;

  // Fitness toward the ceiling.
  let fitness = s.fitness;
  const ceiling = Math.max(0, Math.min(100, spec.ceiling + fitnessShift.ceiling));
  if (fitness < ceiling)
    fitness = Math.min(ceiling, fitness + (spec.upPerWeek / 7) * fitnessShift.rate);
  else if (fitness > ceiling)
    fitness = Math.max(ceiling, fitness - (spec.downPerWeek / 7) * (2 - fitnessShift.rate));

  const fatigue = clamp(
    s.fatigue - recoveryPerDay(a.constitution) * spec.recoveryMult + spec.loadPerDay,
    0,
    100,
  );
  const overwork = s.fatigue > TRAINING.overworkFatigue ? -1 : 0;
  const freshness = clamp(s.freshness + spec.freshnessPerDay + overwork, 0, 100);

  // Healing: a day off every injury; the horse comes back when the last one is gone.
  const ticked = s.injuries.map((i) => ({ ...i, days_out: Math.max(0, i.days_out - 1) }));
  const injuries = ticked.filter((i) => i.days_out > 0);
  const healedToday = ticked.filter((i) => i.days_out === 0).map((i) => ({ ...i, healed: date }));
  const history =
    healedToday.length > 0
      ? [...(s.injury_history ?? []), ...healedToday].slice(-TRAINING.historyKept)
      : s.injury_history;
  let status = horse.status;
  if (status === "injured" && injuries.length === 0) status = "in_training";

  // The roll.
  const daily = dailyInjuryRisk(horse, regime, date) * riskMult;
  let injury: Injury | null = null;
  let trueAttributes = a;
  if (status === "in_training" && daily > 0 && rng.fork("injury").next() < daily) {
    injury = rollInjury(rng.fork("kind"), date, regime);
    injuries.push(injury);
    status = "injured";
    // Permanent damage lands at once; the yard learns of it the slow way.
    const effects = Object.entries(injury.permanent_effects);
    if (effects.length > 0) {
      const next = { ...a } as Record<string, unknown>;
      for (const [key, delta] of effects) {
        const cur = next[key];
        if (typeof cur === "number" && typeof delta === "number")
          next[key] = clamp(cur + delta, 1, 100);
      }
      trueAttributes = next as typeof a;
    }
  }

  // Wellbeing (DESIGN.md §5 `condition`): an injury knocks it and the fitness down at once;
  // it creeps back while the horse is hurt and recovers properly once it is sound.
  let condition = s.condition;
  if (injury) {
    fitness = Math.max(
      0,
      fitness - (INJURY_HIT.fitnessBase + INJURY_HIT.fitnessPerSeverity * injury.severity),
    );
    condition = Math.max(
      INJURY_HIT.conditionFloor,
      condition -
        (INJURY_HIT.conditionBase +
          INJURY_HIT.conditionPerSeverity * injury.severity +
          (injury.type === "illness" ? INJURY_HIT.conditionIllnessExtra : 0)),
    );
  } else if (status === "injured") {
    if (condition < INJURY_HIT.conditionHurtCeiling)
      condition = Math.min(
        INJURY_HIT.conditionHurtCeiling,
        condition + INJURY_HIT.conditionHurtPerDay,
      );
  } else if (condition < INJURY_HIT.conditionSound) {
    condition = Math.min(INJURY_HIT.conditionSound, condition + INJURY_HIT.conditionSoundPerDay);
  }

  return {
    horse: {
      ...horse,
      status,
      true_attributes: trueAttributes,
      state: {
        ...s,
        fitness: round1(fitness),
        condition: round1(condition),
        fatigue: round1(fatigue),
        freshness: round1(freshness),
        injuries,
        ...(history !== s.injury_history ? { injury_history: history } : {}),
        regime: injury ? { kind: "box_rest", gallop: null } : (s.regime ?? regime),
        // Sound again (7 Dec 2026): a horse in the trainer's hands comes off the box rest the
        // injury put it on: to the assistant for its target's build-up, else easy canters.
        ...healedOffBoxRest(horse, status),
      },
    },
    injury,
    weekly_risk: weeklyRisk(daily),
    worked: spec.work && status !== "injured",
  };
}

/**
 * The diagnoses (DESIGN.md §6 "Injuries"; widened 4 Dec 2026 from eight kinds to the yard's
 * own words): the kind, the name, the weight, and the severity range. Minor knocks and
 * muscle trouble are the everyday run; tendons, fractures and bleeding the ones that matter.
 */
export const DIAGNOSES: ReadonlyArray<[Injury["type"], string, number, number, number]> = [
  // kind, name, weight, min severity, max severity
  ["knock", "a knock on a joint", 12, 1, 1],
  ["knock", "a cut leg", 8, 1, 2],
  ["knock", "a kick at exercise", 5, 1, 2],
  ["knock", "a night cast in the box", 5, 1, 2],
  ["muscle", "a pulled muscle", 10, 1, 2],
  ["muscle", "a sore back", 8, 1, 2],
  ["muscle", "tying up after work", 6, 1, 2],
  ["joint", "a sore joint", 6, 1, 2],
  ["joint", "heat in a knee", 5, 1, 3],
  ["joint", "a chip in a knee", 3, 3, 4],
  ["foot", "a bruised foot", 5, 1, 2],
  ["foot", "a stone bruise", 4, 1, 2],
  ["foot", "an abscess in a foot", 3, 1, 2],
  ["foot", "a cracked heel", 2, 1, 1],
  ["other", "sore shins", 4, 1, 2],
  ["tendon", "heat in a tendon", 6, 3, 3],
  ["tendon", "a tendon strain", 3, 3, 4],
  ["tendon", "a bowed tendon", 1, 4, 5],
  ["ligament", "a strained suspensory", 4, 2, 3],
  ["ligament", "a check ligament strain", 1, 2, 3],
  ["respiratory", "a bit of a cough", 3, 1, 1],
  ["respiratory", "mucus on the scope", 2, 1, 2],
  ["respiratory", "a nosebleed after work", 1, 2, 3],
  ["illness", "a temperature", 3, 1, 1],
  ["illness", "a virus", 3, 1, 2],
  ["illness", "a bout of colic", 1, 2, 3],
  ["illness", "ringworm", 1, 1, 1],
  ["fracture", "a hairline fracture", 2, 3, 4],
  ["fracture", "a fractured pastern", 1, 4, 5],
  ["fracture", "a pelvic stress fracture", 0.5, 4, 5],
];

/** What an injury does to the horse on the day (4 Dec 2026, when one out for a week read fitness 89 and wellbeing 100). */
export const INJURY_HIT = {
  /** Fitness lost at once, per point of severity, on top of a base. */
  fitnessBase: 4,
  fitnessPerSeverity: 4,
  /** Wellbeing lost at once, likewise; an illness takes more. */
  conditionBase: 12,
  conditionPerSeverity: 8,
  conditionIllnessExtra: 10,
  conditionFloor: 20,
  /** Wellbeing drifts back: toward this while hurt, this when sound, at these rates a day. */
  conditionHurtCeiling: 75,
  conditionSound: 90,
  conditionHurtPerDay: 0.4,
  conditionSoundPerDay: 1.2,
} as const;
/** Permanent damage: the chance by severity, and what a bad injury takes. */
const PERMANENT = {
  chance: { 3: 0.5, 4: 0.8, 5: 1 } as Record<number, number>,
  soundness: [2, 6] as const,
  speed: [0, 2] as const,
} as const;
/**
 * What can happen to a horse out in the paddock (7 Dec 2026; the user's filly, turned out for the
 * winter and doing no work at all, drew "a strained suspensory" and 109 days off). A horse in a
 * field gets kicked, cuts itself, bruises a foot, picks up an abscess, a temperature or colic;
 * the fast-work injuries (tendons, ligaments, sore shins, tying up, bleeding) are not on this
 * list. Mostly short; a kick that cracks a splint bone is the rare bad one.
 */
export const PADDOCK_DIAGNOSES: ReadonlyArray<[Injury["type"], string, number, number, number]> = [
  ["knock", "a kick in the paddock", 10, 1, 2],
  ["knock", "a cut leg on the fence", 6, 1, 2],
  ["knock", "a knock on a joint", 6, 1, 1],
  ["foot", "a bruised foot", 6, 1, 2],
  ["foot", "an abscess in a foot", 5, 1, 2],
  ["foot", "a lost shoe and a sore foot", 3, 1, 1],
  ["muscle", "a pulled muscle", 3, 1, 2],
  ["illness", "a temperature", 3, 1, 1],
  ["illness", "a virus", 2, 1, 2],
  ["illness", "ringworm", 1, 1, 1],
  ["illness", "a bout of colic", 1, 2, 3],
  ["fracture", "a kick that cracked a splint bone", 0.4, 3, 3],
];

const DAYS_OUT: Record<number, [number, number]> = {
  1: [7, 14],
  2: [14, 35],
  3: [60, 120],
  4: [150, 240],
  5: [240, 365],
};

export function rollInjury(rng: Rng, date: IsoDate, regime: Regime): Injury {
  // Out in the paddock, the paddock's own list (7 Dec 2026).
  const table = regime.kind === "turned_out" ? PADDOCK_DIAGNOSES : DIAGNOSES;
  const total = table.reduce((n, k) => n + k[2], 0);
  let r = rng.next() * total;
  let picked = table[0] as (typeof table)[number];
  for (const k of table) {
    r -= k[2];
    if (r < 0) {
      picked = k;
      break;
    }
  }
  const [type, name, , lo, hi] = picked;
  // Strong work pushes severities up a notch.
  const severity = Math.min(
    5,
    rng.int(lo, hi) + (regime.kind === "strong_work" && rng.next() < 0.3 ? 1 : 0),
  );
  const [dMin, dMax] = DAYS_OUT[severity] ?? [14, 35];
  const permanent_effects: Injury["permanent_effects"] = {};
  if (rng.fork("permanent").next() < (PERMANENT.chance[severity] ?? 0)) {
    permanent_effects.soundness = -rng.int(PERMANENT.soundness[0], PERMANENT.soundness[1]);
    const speed = rng.int(PERMANENT.speed[0], PERMANENT.speed[1]);
    if (speed > 0) permanent_effects.speed = -speed;
  }
  return {
    type,
    name,
    severity,
    started: date,
    days_out: rng.int(dMin, dMax),
    recurrence_risk: Math.min(0.6, 0.1 * severity),
    permanent_effects,
  };
}

/** Whether today is this horse's work-report day: once a week, spread across the week by id. */
export function isReportDay(horse: Horse, date: IsoDate): boolean {
  const last = horse.state.last_work_report;
  if (last && daysBetween(last, date) < TRAINING.reportEveryDays) return false;
  return (hash(horse.id) % 7) + 1 === isoWeekday(date);
}

/** A gallop morning narrows the yard's bands a little; the gallop type decides what it shows. */
export function learnFromWork(
  horse: Horse,
  regime: Regime,
  rng: Rng,
  /** The assistant's hand (brief 6.8 part B): the spread × scale, and their blind spot. */
  opts: { scale?: number; bias?: { speed: number; stamina: number } } = {},
): Horse {
  const t = horse.true_attributes;
  const p = horse.perceived_attributes;
  const sd = TRAINING.workObsSd * (opts.scale ?? 1);
  const next = { ...p };
  const keys: Array<"speed" | "stamina" | "cruising" | "gate" | "acceleration"> =
    regime.kind === "away_day"
      ? ["gate", "cruising"]
      : regime.gallop === "sprint"
        ? ["speed", "acceleration", "cruising"]
        : regime.gallop === "uphill"
          ? ["stamina", "cruising"]
          : ["stamina", "cruising", "speed"];
  for (const key of keys) {
    const lean = key === "speed" || key === "stamina" ? (opts.bias?.[key] ?? 0) : 0;
    next[key] = updateEstimate(p[key], t[key] + lean, sd, rng.fork(key), 3, 1, 100);
  }
  return { ...horse, perceived_attributes: next };
}

/** The work rider's report, in the §12 template style, from the horse's state and the yard's beliefs. */
export function workReport(
  horse: Horse,
  regime: Regime,
  rider: Staff | undefined,
  rng: Rng,
): string {
  const she = horse.sex === "filly" || horse.sex === "mare";
  const he = she ? "she" : "he";
  const him = she ? "her" : "him";
  const p = horse.perceived_attributes;
  const s = horse.state;
  const pick = <T>(xs: readonly T[]): T => xs[rng.int(0, xs.length - 1)] as T;
  const c: WorkContext = {
    he,
    He: cap(he),
    him,
    his: she ? "her" : "his",
    name: horse.name,
    fitness: s.fitness,
    fatigue: s.fatigue,
  };
  const gallop = pick(
    regime.kind === "away_day"
      ? GALLOP_AWAY
      : regime.gallop === "sprint"
        ? GALLOP_SPRINT
        : regime.gallop === "uphill"
          ? GALLOP_UPHILL
          : GALLOP_SUSTAINED,
  );
  const lines: string[] = [`${horse.name} ${gallop} this morning.`];
  // The yard's mood shows for a few days after a big day or a bad one (DESIGN.md §9).
  const mood = rider ? moodLine(rider.morale, rng.fork("mood")) : null;
  if (mood) lines.unshift(mood);

  // How it went: fitness and fatigue, with the regime's trend.
  const rising = s.yesterday ? s.fitness > s.yesterday.fitness : true;
  lines.push(
    pickWork(
      rng,
      s.fatigue > 65
        ? TIRED
        : s.fitness < 60
          ? UNFIT
          : s.fitness >= 85
            ? READY
            : rising
              ? RISING
              : ROUTINE,
      c,
    ),
  );

  // What the yard thinks it saw.
  if (p.speed.sd < 10 && p.speed.mean >= 70) lines.push(pickWork(rng, TOE, c));
  else if (p.stamina.sd < 10 && p.stamina.mean >= 65 && regime.gallop !== "sprint")
    lines.push(pickWork(rng, STAYS, c));
  else if (p.speed.sd >= 12 || p.stamina.sd >= 12) lines.push(pickWork(rng, UNKNOWN, c));
  if (p.temperament.sd < 10 && p.temperament.mean < 45) lines.push(pickWork(rng, PULLS, c));
  if (regime.kind === "away_day" && p.gate.sd < 12)
    lines.push(
      p.gate.mean >= 60
        ? pick(["Good as gold in the stalls.", "Walked into the stalls like an old hand."])
        : pick(["Still not keen on the stalls.", "Sticky at the stalls again; more practice."]),
    );

  const who = rider ? `${rider.first_name}` : "the work rider";
  return `${lines.join(" ")} — ${who}`;
}

/** The vet's warning, from what drives the risk; the rng only chooses the words. */
export function vetWarning(horse: Horse, regime: Regime, weekly: number, rng?: Rng): string {
  const she = horse.sex === "filly" || horse.sex === "mare";
  const his = she ? "her" : "his";
  const reasons: string[] = [];
  if (horse.state.fatigue > 70) reasons.push(`fatigue is up at ${Math.round(horse.state.fatigue)}`);
  else if (horse.state.fatigue > 40) reasons.push(`${she ? "she" : "he"}'s carrying fatigue`);
  if (horse.perceived_attributes.soundness.mean < 50)
    reasons.push(`${his} legs have never been the strongest`);
  const regimeText = REGIMES[regime.kind].label.toLowerCase();
  const why = reasons.length > 0 ? ` ${cap(reasons.join(" and "))}.` : "";
  const c: WorkContext = {
    he: she ? "she" : "he",
    He: she ? "She" : "He",
    him: she ? "her" : "him",
    his,
    name: horse.name,
    fitness: horse.state.fitness,
    fatigue: horse.state.fatigue,
  };
  const open = rng ? pickWork(rng, VET_OPEN, c) : (VET_OPEN[0] as (x: WorkContext) => string)(c);
  const close = rng
    ? (VET_CLOSE[rng.int(0, VET_CLOSE.length - 1)] as string)
    : (VET_CLOSE[0] as string);
  return `${open} on ${regimeText}.${why} I'd put the risk of breaking down this week at about ${Math.max(1, Math.round(weekly * 100))} in a hundred. ${close}`;
}

export function injuryWords(horse: Horse, injury: Injury): string {
  const she = horse.sex === "filly" || horse.sex === "mare";
  const he = she ? "she" : "he";
  const what: Record<Injury["type"], string> = {
    tendon: "heat in a tendon",
    ligament: "a strained suspensory",
    fracture: "a fracture",
    muscle: "a pulled muscle",
    joint: "a sore joint",
    foot: "a bruised foot",
    respiratory: "a bit of a cough",
    knock: "a knock",
    illness: "a temperature",
    other: "a problem",
  };
  const weeks = Math.max(1, Math.round(injury.days_out / 7));
  const back =
    weeks <= 2
      ? `${weeks === 1 ? "A week" : "A fortnight"} in the box and ${he}'ll be fine.`
      : `${cap(he)}'s off for ${weeks} weeks. Box rest from today.`;
  return `${horse.name} came in with ${injury.name ?? what[injury.type]}. ${back}`;
}

/** The vet's note: the diagnosis, how serious, how long, and the choices if there are any. */
export function vetNote(horse: Horse, injury: Injury): string {
  const options = injuryOptions(injury);
  const choice =
    options.length === 0
      ? ""
      : ` It is ${severityWords(injury.severity)}. We can rest it, treat it for about £${treatmentCost(injury).toLocaleString("en-GB")} and have ${horse.sex === "filly" || horse.sex === "mare" ? "her" : "him"} back sooner with less chance of it going again, or call it a day.`;
  return `${injuryWords(horse, injury)}${choice}`;
}

export type TrainingEvent = {
  type: "training";
  date: IsoDate;
  /** The player's horses that worked a gallop today. */
  worked: number;
  /** The player's horses hurt today. */
  injured_horse_ids: string[];
};

/**
 * The tick's training step: every horse not racing today does its regime's
 * day; the player's horses get messages for injuries, vet warnings and the
 * weekly work report.
 */
export function applyTraining(
  world: World,
  date: IsoDate,
  rng: Rng,
  racingToday: ReadonlySet<string>,
): { world: World; event: TrainingEvent } {
  const playerId = world.player_stable_id;
  const staff = world.people.filter(
    (p): p is Staff => p.role === "staff" && p.stable_id === playerId,
  );
  const rider = staff.find((p) => p.attributes.staff_role === "work_rider");
  const headLad = staff.find((p) => p.attributes.staff_role === "head_lad");
  const vet = staff.find((p) => p.attributes.staff_role === "vet");
  const messages: Message[] = [];
  let msgNo = world.messages.length;
  let moraleHit = 0;
  const injured: string[] = [];
  let worked = 0;

  const index = regimeIndex(world, date);
  // The yard's assistant (or the head lad standing in), for our horses (brief 6.8 part B).
  const asst = yardAssistant(world);
  const horses = world.horses.map((horse) => {
    if (
      horse.stable_id === null ||
      horse.status === "retired" ||
      horse.status === "yearling" ||
      racingToday.has(horse.id)
    )
      return horse;
    const ours = horse.stable_id === playerId;
    const regime = regimeFor(horse, world, date, index);
    const hrng = rng.fork(horse.id);
    const delegated = ours && planOf(horse).mode === "assistant";
    const day = trainHorse(
      horse,
      regime,
      date,
      hrng,
      ours ? horsemanshipFactor(asst) : 1,
      delegated ? fitnessShift(asst) : undefined,
    );
    let next = day.horse;
    // A delegated horse of ours: the assistant's management in its day (brief 6.8 part B).
    if (delegated && next.status === "in_training") {
      const shift = managementShift(asst);
      next = {
        ...next,
        state: {
          ...next.state,
          fatigue: Math.max(0, Math.min(100, next.state.fatigue + shift.fatigue)),
          freshness: Math.max(0, Math.min(100, next.state.freshness + shift.freshness)),
        },
      };
    }

    // Gone stale: the head lad says so, once, the morning the line is crossed.
    if (
      ours &&
      horse.state.freshness >= TRAINING.staleBelow &&
      next.state.freshness < TRAINING.staleBelow
    ) {
      const she = horse.sex === "filly" || horse.sex === "mare";
      messages.push({
        id: `msg_${String(++msgNo).padStart(6, "0")}`,
        stable_id: playerId as string,
        date,
        kind: "yard_note",
        from_person: headLad?.id ?? null,
        subject: `${horse.name} has gone stale`,
        body: pickWork(hrng.fork("stale"), STALE_NOTE, {
          he: she ? "she" : "he",
          He: she ? "She" : "He",
          him: she ? "her" : "him",
          his: she ? "her" : "his",
          name: horse.name,
          fitness: next.state.fitness,
          fatigue: next.state.fatigue,
        }),
        race_id: null,
        horse_id: horse.id,
        actions: [],
        read_at: null,
      });
    }

    if (day.worked && isReportDay(horse, date)) {
      next = learnFromWork(
        next,
        regime,
        hrng.fork("work"),
        ours && asst ? { scale: perceptionScale(asst), bias: asst.bias } : {},
      );
      next = { ...next, state: { ...next.state, last_work_report: date } };
      if (ours) {
        messages.push({
          id: `msg_${String(++msgNo).padStart(6, "0")}`,
          stable_id: playerId as string,
          date,
          kind: "work_report",
          from_person: rider?.id ?? headLad?.id ?? null,
          subject: `${horse.name}: work report`,
          body: workReport(next, regime, rider, hrng.fork("report")),
          race_id: null,
          horse_id: horse.id,
          actions: [],
          read_at: null,
        });
      }
    }
    if (ours && day.worked) {
      worked++;
      // The morning's work, for View gallops (DESIGN.md §6, 5 Dec 2026).
      next = {
        ...next,
        state: { ...next.state, worked: { date, kind: regime.kind, gallop: regime.gallop } },
      };
    }

    if (ours && day.injury) {
      injured.push(horse.id);
      messages.push({
        id: `msg_${String(++msgNo).padStart(6, "0")}`,
        stable_id: playerId as string,
        date,
        kind: "injury",
        from_person: vet?.id ?? headLad?.id ?? null,
        subject: `${horse.name}: ${injuryWords(horse, day.injury).split(" came in with ")[1]?.split(".")[0] ?? "injured"}`,
        body: vetNote(horse, day.injury),
        race_id: null,
        horse_id: horse.id,
        actions: injuryOptions(day.injury),
        read_at: null,
      });
      // The assistant on what it costs: the entries and target in doubt (DESIGN.md §6).
      const entriesNote = injuryEntriesNote(
        { ...world, messages: [...world.messages, ...messages] },
        horse,
        day.injury,
        date,
      );
      if (entriesNote)
        messages.push({ ...entriesNote, id: `msg_${String(++msgNo).padStart(6, "0")}` });
      moraleHit += injuryMoraleDelta(world, horse, day.injury, date);
    } else if (ours && horse.status === "injured" && next.status === "in_training") {
      const back = backInTrainingNote(world, next, date);
      if (back) messages.push({ ...back, id: `msg_${String(++msgNo).padStart(6, "0")}` });
    } else if (ours && day.weekly_risk > TRAINING.warnWeeklyRiskAbove * horsemanshipFactor(asst)) {
      const last = horse.state.last_vet_warning;
      if (!last || daysBetween(last, date) >= TRAINING.reportEveryDays) {
        next = { ...next, state: { ...next.state, last_vet_warning: date } };
        messages.push({
          id: `msg_${String(++msgNo).padStart(6, "0")}`,
          stable_id: playerId as string,
          date,
          kind: "vet_warning",
          from_person: vet?.id ?? null,
          subject: `The vet on ${horse.name}`,
          body: vetWarning(horse, regime, day.weekly_risk, hrng.fork("vet")),
          race_id: null,
          horse_id: horse.id,
          actions: [],
          read_at: null,
        });
      }
    }
    return next;
  });

  // A serious injury to the yard's best horse flattens the staff (DESIGN.md §9).
  let next: World = { ...world, horses, messages: [...world.messages, ...messages] };
  if (injured.length > 0 && playerId !== null) {
    const ours = horses.filter((h) => h.stable_id === playerId);
    const markOf = (h: Horse) => h.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? -1;
    const bestMark = Math.max(...ours.map(markOf));
    const bestHurt = injured.some((id) => {
      const h = horses.find((x) => x.id === id);
      const latest = h?.state.injuries[h.state.injuries.length - 1];
      return !!h && markOf(h) === bestMark && (latest?.severity ?? 0) >= 3;
    });
    if (bestHurt) next = shiftMorale(next, MORALE.bestHorseInjured);
  }
  // The injuries themselves weigh on the staff, more when a big race goes with them.
  if (moraleHit < 0) next = shiftMorale(next, Math.max(INJURY_NEWS.moraleFloor, moraleHit));
  return {
    world: next,
    event: { type: "training", date, worked, injured_horse_ids: injured },
  };
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function cap(s: string): string {
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
}
