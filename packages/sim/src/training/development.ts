import { overallAbility } from "../generate/ability";
import { createRng, type Rng } from "../rng";
import type { Horse, IsoDate, Regime, TrueAttributes, World } from "../schema";
import { isoWeekday, yearsOld } from "../time/date";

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
  /**
   * The peak by curve, in years from foaling (4 Dec 2026, brief 6.4: the curve reads the
   * fractional age, not the racing age, so nothing steps on 1 January). Growth tapers to
   * nothing over the `rampYears` before it. The integer racing age had a normal horse growing
   * to the end of the year it turned four, which is about 4¾ from foaling.
   */
  peakAge: { early: 3, normal: 4.75, late: 5.75 } as const,
  /** Decline begins at this age in years from foaling and phases in over `rampYears`. */
  declineFrom: { early: 4.75, normal: 5.75, late: 6.75 } as const,
  rampYears: 0.5,
  /**
   * Growth starts in the spring the horse turns two (4 Dec 2026, the new crop): nothing before
   * `growthFrom` years from foaling, all of it by `growthFrom + growthRamp`, so a yearling made
   * in September reaches the races as the generated two-year-olds did.
   */
  growthFrom: 1.85,
  growthRamp: 0.3,
  /** The two-year-old's fast, noisy growth gives way to the older horse's between these ages. */
  youngUntil: 2.5,
  olderFrom: 3,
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
  /**
   * Soundness lost each week past the peak, per year past it up to `soundnessDriftYears`
   * (brief 6.4): nothing at the peak, about one point over the next year, three over the one
   * after, then about three a year; a normal horse is some six points down at eight, so old
   * horses break down more by the normal injury roll.
   */
  soundnessDrift: 0.02,
  soundnessDriftYears: 3,
  /**
   * Training on (4 Dec 2026, the user: "some amazing 2yos don't train on, some average ones
   * become stars, some unraced 2yos become stars"; and "a star three-year-old is highly
   * unlikely to have been a 60 rater, it's relative"). Over the winter from two to three each
   * horse's potential is re-drawn against the crop: in standard units of the two-year-olds'
   * potential (`centre`, `spread`), the new standing keeps `keep` of the old and adds its own
   * hidden draw from `${seed}/train-on:${id}`, so the crop's spread is unchanged (no ratings
   * inflation) while its order is not. The best two-year-olds stay best about half the time; a
   * good one that was not the best has a real chance to become one; a moderate one almost none.
   * The move lands evenly across the window on the performance attributes and the potential
   * together. Precocious types lean to not training on (`skew`), late types to improving.
   */
  trainOn: {
    from: 2.6,
    to: 3.4,
    centre: 54.4,
    spread: 8,
    keep: 0.8,
    /**
     * Class is permanent (the user, same day: "an absolute star two-year-old can be the best
     * three-year-old still"): the pull toward the centre fades for the best, from `classFrom`
     * standard units above it to nothing at `classFull`. A star still takes its own draw, all
     * of a downward one (it may not train on) and `starLift` of an upward one, so the best can
     * stay the best without the top of the crop climbing.
     */
    classFrom: 1.5,
    classFull: 3,
    /** How much of an upward draw a star (no pull left) still takes; between, it blends. */
    starLift: 0.3,
    skew: { early: -0.3, normal: 0, late: 0.25 },
  },
  /** On 1 January the yard's bands on a horse past its peak widen by this much, to the cap. */
  newYearWiden: 1.5,
  newYearWidenCap: 12,
  /**
   * A growing horse's read loosens each week (7 Dec 2026): the yard knows a young horse is
   * changing, so its bands on the performance attributes widen by this σ a week (added in
   * quadrature), and the next run or gallop moves the read further. By age alone, since the
   * curve and the potential are hidden: `two` up to `youngUntil`, `older` from `olderFrom` to
   * the normal peak, nothing once grown. Without it a two-year-old's band narrowed to ±2–3
   * after a few runs while the horse kept improving, and a quarter of their reads were out by
   * more than two bands by December.
   */
  readDrift: { two: 1.0, older: 0.4 },
  /**
   * And the yard expects a growing horse to improve: the read's mean moves up this much a week,
   * by age as the drift, so a juvenile's read does not trail its growth by a few points all
   * season (the crop's typical growth; the next run corrects any horse that did not grow).
   */
  readGrowth: { two: 0.2, older: 0.05 },
} as const;

/** Where a curve is at a fractional age: growth share, noise, decline and years past the peak. */
export function curveAt(
  curve: keyof typeof DEVELOPMENT.peakAge,
  age: number,
): { growthShare: number; noiseSd: number; decline: number; yearsPastPeak: number } {
  const d = DEVELOPMENT;
  const peak = d.peakAge[curve];
  const youth = clamp((d.olderFrom - age) / (d.olderFrom - d.youngUntil), 0, 1);
  const growing =
    clamp((peak - age) / d.rampYears, 0, 1) * clamp((age - d.growthFrom) / d.growthRamp, 0, 1);
  return {
    growthShare: (d.growthShare + (d.growthShareTwo - d.growthShare) * youth) * growing,
    noiseSd: (d.noiseSd + (d.noiseSdTwo - d.noiseSd) * youth) * growing,
    decline: clamp((age - d.declineFrom[curve]) / d.rampYears, 0, 1),
    yearsPastPeak: Math.max(0, age - peak),
  };
}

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
  turned_out: {},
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
 * A horse's whole train-on, in ability points over its two-to-three winter
 * (`DEVELOPMENT.trainOn`), read at `age` in the window. The potential before the window is
 * recovered from today's (the move so far is the elapsed share of the whole, and only this
 * moves potential), so the answer is the same every week and nothing compounds.
 */
export function trainOnOf(seed: string, horse: Horse, age: number): number {
  const t = DEVELOPMENT.trainOn;
  const a = horse.true_attributes;
  const draw = createRng(`${seed}/train-on:${horse.id}`).normal(t.skew[a.development_curve], 1);
  const fresh = t.spread * Math.sqrt(1 - t.keep ** 2) * draw;
  const elapsed = clamp((age - t.from) / (t.to - t.from), 0, 1);
  // The whole move from the potential before the window: a pull toward the centre, fading for
  // the best, and the horse's own draw.
  const move = (before: number) => {
    const z = (before - t.centre) / t.spread;
    const fade = 1 - clamp((z - t.classFrom) / (t.classFull - t.classFrom), 0, 1);
    // A star keeps its class but does not rocket further: its upward draw is damped as the
    // pull fades; a downward one (not training on) lands in full.
    const own = fresh > 0 ? fresh * (t.starLift + (1 - t.starLift) * fade) : fresh;
    return -(1 - t.keep) * fade * (before - t.centre) + own;
  };
  // Today's potential is the one before plus the elapsed share of the move: solve back for it
  // (the move changes slowly with the potential, so a few steps settle it).
  let before = a.potential;
  for (let i = 0; i < 20; i++) before = a.potential - elapsed * move(before);
  return move(before);
}

/** The share of a horse's train-on that lands in one week at this age: even across the window. */
export function trainOnShare(age: number): number {
  const t = DEVELOPMENT.trainOn;
  return age >= t.from && age < t.to ? 1 / (52 * (t.to - t.from)) : 0;
}

/**
 * One horse's week of development. `age` is its age in years from foaling, fractional
 * (`yearsOld`); `regime` what it is on; `rng` the horse's own fork, used only for the
 * growing horse's noise; `trainOn` its hidden two-to-three shift (`trainOnOf`).
 */
export function developHorse(
  horse: Horse,
  age: number,
  regime: Regime,
  rng: Rng,
  trainOn = 0,
): TrueAttributes {
  const a = horse.true_attributes;
  const d = DEVELOPMENT;
  const at = curveAt(a.development_curve, age);
  const ability = overallAbility(a);
  let speed = a.speed;
  let stamina = a.stamina;
  let acceleration = a.acceleration;
  let cruising = a.cruising;
  let courage = a.courage;
  let gate = a.gate;
  let temperament = a.temperament;
  let optimal_trip = a.optimal_trip;

  let soundness = a.soundness;
  if (at.growthShare > 0) {
    // Growth: close a share of the gap to potential, spread over the performance attributes.
    const gap = a.potential - ability;
    if (gap > 0) {
      const step = gap * at.growthShare;
      speed += step;
      stamina += step;
      acceleration += step;
      cruising += step;
      courage += step * 0.5;
    }
    speed += rng.normal(0, at.noiseSd);
    stamina += rng.normal(0, at.noiseSd);
    acceleration += rng.normal(0, at.noiseSd);
    cruising += rng.normal(0, at.noiseSd);
  }
  if (at.decline > 0) {
    const unsound = a.soundness < 60 ? 1 + (d.declineUnsound * (60 - a.soundness)) / 60 : 1;
    const drop = d.declinePerWeek * unsound * at.decline;
    speed -= drop;
    acceleration -= drop;
    stamina -= drop / 2;
    cruising -= drop / 2;
  }
  // Two to three: this week's share of the horse's train-on, potential with it, so the gap
  // growth closes is unchanged and the horse simply becomes a better or a lesser one.
  let potential = a.potential;
  const shift = trainOn * trainOnShare(age);
  if (shift !== 0) {
    speed += shift;
    stamina += shift;
    acceleration += shift;
    cruising += shift;
    potential += shift;
  }

  // Past the peak the legs go a little each week, more each year (brief 6.4).
  soundness -= d.soundnessDrift * Math.min(at.yearsPastPeak, d.soundnessDriftYears);

  // Trip drift: most horses stay a little further as they mature (two to four, racing age).
  if (age >= 1.75 && age < 4.75 && (hash(horse.id) & 7) < 5) {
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
    soundness: round2(clamp(soundness, 1, 100)),
    potential: round2(clamp(potential, 1, 100)),
    optimal_trip: round2(clamp(optimal_trip, 5, 22)),
  };
}

const AT_REST: Regime = { kind: "box_rest", gallop: null };

/** The performance bands that widen on a horse past its peak each January. */
const WIDEN = ["speed", "stamina", "acceleration", "cruising"] as const;

/**
 * How far a horse of this age may have changed in a week, as the yard sees it: σ on each
 * performance attribute and the typical growth, from the age alone (the curve is hidden). Grows in with the spring the
 * horse turns two, the two-year-old's figure to `youngUntil`, the older one's from `olderFrom`,
 * tapering to nothing at the normal peak.
 */
export function readDriftAt(age: number): { sd: number; growth: number } {
  const d = DEVELOPMENT;
  const youth = clamp((d.olderFrom - age) / (d.olderFrom - d.youngUntil), 0, 1);
  const growing =
    clamp((d.peakAge.normal - age) / d.rampYears, 0, 1) *
    clamp((age - d.growthFrom) / d.growthRamp, 0, 1);
  const by = (x: { two: number; older: number }) => (x.older + (x.two - x.older) * youth) * growing;
  return { sd: by(d.readDrift), growth: by(d.readGrowth) };
}

/**
 * The development day's loosening of the yard's reads on growing horses (7 Dec 2026,
 * `DEVELOPMENT.readDrift`): each performance band widens by the week's drift in quadrature,
 * to the cap, and the mean moves up by the crop's typical growth for the age. No draw.
 */
export function growthBands(world: World, date: IsoDate): World {
  let changed = false;
  const horses = world.horses.map((horse) => {
    if (horse.status === "retired") return horse;
    const { sd: q, growth } = readDriftAt(yearsOld(horse.dob, date));
    if (q <= 0) return horse;
    const p = horse.perceived_attributes;
    const next = { ...p };
    for (const k of WIDEN) {
      const e = p[k];
      const sd = Math.min(DEVELOPMENT.newYearWidenCap, Math.sqrt(e.sd ** 2 + q ** 2));
      next[k] = {
        mean: round2(clamp(e.mean + growth, 1, 100)),
        sd: Math.max(e.sd, round2(sd)),
      };
    }
    changed = true;
    return { ...horse, perceived_attributes: next };
  });
  return changed ? { ...world, horses } : world;
}

/**
 * 1 January (DESIGN.md §5 "Ageing", brief 6.4): the yard's estimates are not reset, but for a
 * horse past its peak its performance bands widen a little ("not sure he's the horse he was"),
 * so a decline has to show itself again in work and races. No draw; any other day, unchanged.
 */
export function newYearAgeing(world: World, date: IsoDate): World {
  if (!date.endsWith("-01-01")) return world;
  const d = DEVELOPMENT;
  let changed = false;
  const horses = world.horses.map((horse) => {
    if (horse.status === "retired") return horse;
    const peak = d.peakAge[horse.true_attributes.development_curve];
    if (yearsOld(horse.dob, date) < peak) return horse;
    const p = horse.perceived_attributes;
    const next = { ...p };
    let widened = false;
    for (const k of WIDEN) {
      const e = p[k];
      if (e.sd >= d.newYearWidenCap) continue;
      next[k] = { mean: e.mean, sd: round2(Math.min(d.newYearWidenCap, e.sd + d.newYearWiden)) };
      widened = true;
    }
    if (!widened) return horse;
    changed = true;
    return { ...horse, perceived_attributes: next };
  });
  return changed ? { ...world, horses } : world;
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
    const age = yearsOld(horse.dob, date);
    const trainOn = trainOnShare(age) > 0 ? trainOnOf(world.seed, horse, age) : 0;
    return {
      ...horse,
      // A yearling does no work, so training pulls nothing (DESIGN.md §11 "The new crop").
      true_attributes: developHorse(
        horse,
        age,
        horse.status === "yearling" ? AT_REST : regimeFor(horse),
        rng.fork(horse.id),
        trainOn,
      ),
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
