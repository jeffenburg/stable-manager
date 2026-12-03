import { overallAbility } from "../generate/ability";
import type { Rng } from "../rng";
import type { Horse, IsoDate, Regime, TrueAttributes, World } from "../schema";
import { isoWeekday, racingAge } from "../time/date";

/**
 * Development and ageing (DESIGN.md §5, §6; built 3 Dec 2026, Phase 6.3). Once a week,
 * on the Monday, every horse moves along its development curve: before its peak age the
 * performance attributes grow toward the ability its `potential` allows, fast and noisily
 * at two, steadily after; a year and a half past the peak they decline, faster for an
 * unsound horse; trip preference drifts out a little as most horses mature. Training adds
 * its small long-term pull for horses in work, within the band potential allows, so good
 * training makes a horse the best version of itself but never a different horse. True
 * attributes only; what the yard believes catches up through work and racing.
 */
export const DEVELOPMENT = {
  weekday: 1,
  /** Peak racing age by curve. */
  peakAge: { early: 3, normal: 4.5, late: 5.5 } as const,
  /** Decline begins this many years after the peak. */
  declineAfterYears: 1.5,
  /** Weekly growth as a share of the gap between ability and potential. */
  growthShareTwo: 0.035,
  growthShare: 0.018,
  /** Weekly noise on each performance attribute: two-year-olds change unpredictably. */
  noiseSdTwo: 0.6,
  noiseSd: 0.15,
  /** Weekly decline in speed and acceleration past the peak (half for stamina and cruising). */
  declinePerWeek: 0.12,
  /** How much faster an unsound horse declines: ×(1 + this × (60 − soundness) / 60) below 60. */
  declineUnsound: 0.8,
  /** Trip preference drifts out this many furlongs a week from two to four (about a furlong a season). */
  tripDriftPerWeek: 0.02,
  /** Training may carry ability this far past potential and no further. */
  pullHeadroom: 3,
} as const;

/** The long-term pull of each regime: attribute gains per week, before the headroom cap. */
export const PULL: Record<
  Regime["kind"],
  Partial<Record<"speed" | "stamina" | "cruising" | "gate" | "temperament", number>>
> = {
  box_rest: {},
  easy: {},
  routine: { cruising: 0.06 },
  work: {},
  strong_work: {},
  swimming: { stamina: 0.05 },
  away_day: { gate: 0.1, temperament: 0.1 },
};
/** Work's pull depends on the gallop; strong work is this much more of it. */
export const GALLOP_PULL = {
  sprint: { speed: 0.08 },
  sustained: { stamina: 0.08 },
  uphill: { stamina: 0.06, cruising: 0.03 },
} as const;
export const STRONG_WORK_FACTOR = 1.6;

export interface DevelopmentEvent {
  type: "development";
  date: IsoDate;
  horses: number;
}

export function isDevelopmentDay(date: IsoDate): boolean {
  return isoWeekday(date) === DEVELOPMENT.weekday;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

/** The regime's weekly pull, resolved for its gallop. */
export function pullOf(
  regime: Regime,
): Partial<
  Record<keyof typeof PULL.routine | "speed" | "stamina" | "gate" | "temperament", number>
> {
  if (regime.kind === "work" || regime.kind === "strong_work") {
    const base = GALLOP_PULL[regime.gallop ?? "sustained"];
    const factor = regime.kind === "strong_work" ? STRONG_WORK_FACTOR : 1;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(base)) out[k] = v * factor;
    return out;
  }
  return PULL[regime.kind];
}

/**
 * One horse's week of development. `age` is its racing age; `regime` what it is on;
 * `rng` the horse's own fork, used only for the young horse's noise.
 */
export function developHorse(horse: Horse, age: number, regime: Regime, rng: Rng): TrueAttributes {
  const a = horse.true_attributes;
  const d = DEVELOPMENT;
  const peak = d.peakAge[a.development_curve];
  const ability = overallAbility(a);
  let speed = a.speed;
  let stamina = a.stamina;
  let acceleration = a.acceleration;
  let cruising = a.cruising;
  let courage = a.courage;
  let gate = a.gate;
  let temperament = a.temperament;
  let optimal_trip = a.optimal_trip;

  if (age < peak) {
    // Growth: close a share of the gap to potential, spread over the performance attributes.
    const gap = a.potential - ability;
    if (gap > 0) {
      const share = age <= 2 ? d.growthShareTwo : d.growthShare;
      const step = gap * share;
      speed += step;
      stamina += step;
      acceleration += step;
      cruising += step;
      courage += step * 0.5;
    }
    const sd = age <= 2 ? d.noiseSdTwo : d.noiseSd;
    speed += rng.normal(0, sd);
    stamina += rng.normal(0, sd);
    acceleration += rng.normal(0, sd);
    cruising += rng.normal(0, sd);
  } else if (age >= peak + d.declineAfterYears) {
    const unsound = a.soundness < 60 ? 1 + (d.declineUnsound * (60 - a.soundness)) / 60 : 1;
    const drop = d.declinePerWeek * unsound;
    speed -= drop;
    acceleration -= drop;
    stamina -= drop / 2;
    cruising -= drop / 2;
  }

  // Trip drift: most horses stay a little further as they mature.
  if (age >= 2 && age <= 4 && (hash(horse.id) & 7) < 5) {
    optimal_trip = Math.min(optimal_trip + d.tripDriftPerWeek, 22);
  }

  // Training's pull, within the band potential allows.
  const pull = pullOf(regime);
  const headroom = a.potential + d.pullHeadroom - ability;
  if (headroom > 0) {
    const k = Math.min(1, headroom / d.pullHeadroom);
    speed += (pull.speed ?? 0) * k;
    stamina += (pull.stamina ?? 0) * k;
    cruising += (pull.cruising ?? 0) * k;
    gate += (pull.gate ?? 0) * k;
    temperament += (pull.temperament ?? 0) * k;
  }

  return {
    ...a,
    speed: round2(clamp(speed, 1, 100)),
    stamina: round2(clamp(stamina, 1, 100)),
    acceleration: round2(clamp(acceleration, 1, 100)),
    cruising: round2(clamp(cruising, 1, 100)),
    courage: round2(clamp(courage, 1, 100)),
    gate: round2(clamp(gate, 1, 100)),
    temperament: round2(clamp(temperament, 1, 100)),
    optimal_trip: round2(clamp(optimal_trip, 5, 22)),
  };
}

/**
 * The weekly pass over the world. `regimeFor` says what each horse is on; the player's
 * from its state, the AI's from its yard's choice. Pure and deterministic from `rng`.
 */
export function developWorld(
  world: World,
  date: IsoDate,
  rng: Rng,
  regimeFor: (horse: Horse) => Regime,
): { world: World; event: DevelopmentEvent } {
  let n = 0;
  const horses = world.horses.map((horse) => {
    if (horse.status === "retired") return horse;
    n++;
    const age = racingAge(horse.dob, date);
    return {
      ...horse,
      true_attributes: developHorse(horse, age, regimeFor(horse), rng.fork(horse.id)),
    };
  });
  return { world: { ...world, horses }, event: { type: "development", date, horses: n } };
}

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}
