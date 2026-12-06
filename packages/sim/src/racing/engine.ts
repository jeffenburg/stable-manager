import { createRng, type Rng } from "../rng";
import {
  LATERAL_SLOTS,
  type MoreInstructions,
  PLAIN_ORDERS,
  type Quirk,
  RACE_EVENT,
  type RaceLog,
  type RaceSetup,
  type RunnerSetup,
  segmentBoundaries,
} from "../schema";
import { drawBiasFor, effectiveStiffness } from "./course";
import { phraseFor } from "./phrases";
import { QUIRK, quirkEffects, ridersOrders } from "./quirks";
import { effectiveRating, RATING, surfaceFamily } from "./rating";

/**
 * simulateRace(setup, seed) → RaceLog (DESIGN.md §8).
 *
 * Deterministic and pure: every random draw comes from forks of the race
 * seed, one fork per runner and per concern, so adding a draw to one place
 * never shuffles another. Positions are integrated segment by segment
 * (whole furlongs, then halves over the last two); the log is the only
 * output, and commentary, sectionals and replay are rendered from it.
 *
 * Units: furlongs, seconds, lb. One length is LENGTH_F furlongs. A lb is
 * worth ENGINE.lbSpeed of speed, which makes 1 lb ≈ distance/12 lengths over
 * the race, as §20 asks.
 */

/** Furlongs per length (8 ft over a 660 ft furlong). */
export const LENGTH_F = 8 / 660;

export const ENGINE = {
  /** Speed fraction per lb of rating; 10 lb ≈ 1 % speed ≈ d/12 lengths × 10. */
  lbSpeed: LENGTH_F / 12,
  /** The rating that runs at par pace. */
  parRating: 70,
  /**
   * Par cruising seconds per furlong at 5f on good turf, and how it lengthens
   * with distance. With the standing start and the final-furlong fade this gives
   * course-standard times: 5f ~59.5 s, 7f ~84 s turf / ~87.5 s all-weather, 1m ~97 s,
   * 1m4f ~2:29, 2m ~3:25.
   */
  parSecondsPerFurlong: 11.5,
  parPerFurlongBeyond5: 0.1,
  /** All-weather and dirt surfaces are slower than turf, in seconds per furlong. */
  surfaceSecondsPerFurlong: { turf: 0, aw: 0.4, dirt: 0.2 },
  /** Standing start: the first furlong is run at this fraction of race speed. */
  startFactor: 0.85,
  /** The final furlong is run at this fraction: horses decelerate to the line. */
  finalFurlongFactor: 0.975,
  /** Going: seconds per furlong added per index above 4 (slower) and removed below 4. */
  goingSlowPerIndex: 0.12,
  goingFastPerIndex: 0.06,

  /** Energy: 100 at the start; an even-paced horse at its cruising speed keeps this much. */
  evenPaceReserve: 0.25,
  /**
   * Cost grows with (speed / cruising speed)^(energyBetaPerFurlong × distance): over-pacing
   * is cheap in a sprint and ruinous over 1m4f, so front-runners are rewarded at 5f and
   * punished at 12f (TUNING.md step 5 change 3).
   */
  energyBetaPerFurlong: 1,
  /** ±5 % energy cost at stamina 100 / 0 (trip suitability is already in the rating). */
  staminaCostScale: 0.001,
  /**
   * Finish speed per 10 energy points above or below the even-pace par at that
   * point. This is what makes early speed cost something: a horse that burned
   * its reserve early finishes slower than one that waited.
   */
  energyKick: 0.03,
  /** Cruising speed sits this fraction above race speed per 50 points of `cruising`. */
  cruisingScale: 0.015,
  /**
   * Horses covered up (not in the first two) save this fraction of the energy per furlong
   * of race distance while covered: 7 % at 5f, 11 % at 1m, 17 % at 1m4f, so sitting in
   * behind is worth more the further they go (TUNING.md step 5 change 4).
   */
  draftingSavingPerFurlong: 0.014,
  /** How far above its cruising speed a horse can hold the gallop before dropping away. */
  maxOverCruise: 0.06,

  /** Pace pressure above cruising for a lone leader, and per extra horse that wants the lead. */
  pressureBase: 0.012,
  pressurePerExtraLeader: 0.008,
  /** Share of the pressure each style runs at early; hold-ups go slower than par. */
  styleIntent: { front_runner: 1, prominent: 0.6, mid_division: 0, hold_up: -0.25, unknown: 0.2 },
  /** Jockey pace error: σ of the leader's pressure as a fraction, at pace_judgement 0. */
  paceErrorAtZero: 0.012,
  /**
   * Early positions come from par pace, style and gate speed; only this share of the
   * class difference shows in the first two furlongs. Class tells in the finish and in
   * whether a horse can hold the gallop (TUNING.md step 5, model change).
   */
  earlyClassShare: 0,
  /** Early speed per 50 points of `gate`, as a fraction. */
  gateEarlySpeed: 0.005,
  /**
   * Settling (DESIGN.md §8, 3 Dec 2026): the early phase lasts this fraction of the trip
   * (at least two furlongs), and over it horses not setting the pace drop back by this much
   * speed per furlong of trip beyond 5f per unit of intent below the pace-setter's, so a
   * 1m4f field strings out where a sprint stays within five lengths. Through the middle of
   * the race they creep back what they gave away, so the field closes up again toward the
   * three-furlong pole and the finish is decided as before.
   */
  settleShare: 0.25,
  settleSlowPerFurlong: 0.003,
  /** The share of the settling lag crept back before the three-furlong pole; the rest is for the finish. */
  settleRecover: 1,

  /** Finish-phase cost per stiffness point above 3; soft-ground cost per index above 4, × sensitivity/3. */
  stiffnessCostPerPoint: 0.06,
  softCostPerIndex: 0.04,
  /**
   * Wide in running on a turning course (DESIGN.md §8 "Wide in running", 4 Dec 2026): on the
   * bends, every slot off the rail beyond `wideFreeSlots` costs this much ground per furlong
   * and this share of the furlong's energy, times the course's wide key (its inside draw bias
   * for the trip plus half its turns beyond two, over three: Chester 1.2–1.5, Beverley 1.3,
   * Wolverhampton 1, Chelmsford 0.7, a tight course with no inside bias 0.3). Nothing on a
   * straight course, in the home straight, or for the two slots nearest the rail.
   */
  wideFreeSlots: 2,
  wideGroundPerSlotFurlong: 0.02,
  wideEnergyPerSlot: 0.003,
  /** Leaders' energy cost × (1 − paceBiasCost × pace_bias): front-runners are cheaper where the course favours them. */
  paceBiasCost: 0.08,

  /** Speed falls away as energy runs out below this, up to weakenMaxDrop at zero. */
  weakenBelow: 20,
  weakenMaxDrop: 0.06,
  /** The kick: acceleration in the first kick segment, speed thereafter, both as speed fractions at 100. */
  kickAccel: 0.012,
  kickSpeed: 0.008,
  /** Jockey strength bonus in the last two segments, per 50 points. */
  jockeyStrength: 0.005,
  /**
   * How the ride matters (DESIGN.md §8, brief 6.8; 5 Dec 2026). The ride's worth in lb per 50
   * points of the rider's composite skill above or below 50, from strength, timing, tactics,
   * pace judgement and starts, the mix leaning to starts in a sprint and to pace over a trip.
   */
  rideLbPer50: 3,
  /** Above 50 the gain curves upward (the elite find most); below 50 the cost is steeper and straight. */
  rideLbCurve: 1.4,
  rideLbPer50Below: 4.4,
  /**
   * Mistakes: each is rolled once a ride at its base chance for a rider of 50 in the relevant
   * attribute, times ((100 − attribute) / 50) ^ errorExp, so a rider of 85 errs about a tenth
   * as often and one of 30 nearly twice as often.
   */
  errorExp: 2,
  errorBase: { pace: 0.03, kick: 0.035, settle: 0.035, wide: 0.02 },
  /** Big-race nerves: in pattern races, every chance × (1 + this × (50 − temperament) / 50), at least half. */
  nervesScale: 0.8,
  /** Too fast early: the early energy cost × (1 + this); too slow: lengths given away and not recovered. */
  paceFastCost: 0.35,
  paceSlowLengths: 2.5,
  /** Kicked too soon: the kick from this many furlongs out; left it too late: from this. */
  kickEarlyAt: 4,
  kickLateAt: 1,
  /** Failing to settle a keen horse: the early energy cost × (1 + this). The chance × (100 − temperament) / 50. */
  settleCost: 0.45,
  /** Caught wide on a turning course: this many slots further out through the bends. */
  wideErrorSlots: 4,
  /** Running green: the chance by runs before (0, 1, 2), and the lengths lost in the finish, × the rider's skill with green horses. */
  greenChance: [0.55, 0.3, 0.15],
  greenLengths: 2.5,
  /** A rider who has ridden the horse before makes this share of the mistakes. */
  knowsHorse: 0.85,
  /** The rider's starts move the slow-start roll: × (1 + this × (50 − starts) / 50). */
  startsScale: 0.5,
  /** Courage: speed bonus (or penalty) when within a length of another horse in the last two furlongs. */
  courageScale: 0.004,

  /** Gate: head start in lengths per 50 points of `gate`, and the slow-start roll. */
  gateLengthsPer50: 0.4,
  /** A horse misses the break with probability (100 − gate) / slowStartDivisor (4 Dec 2026: 400 → 300). */
  slowStartDivisor: 300,
  /** A missed break costs this many lengths plus up to this many more (4 Dec 2026: a flat 1.5 before). */
  slowStartLengths: 1.5,
  slowStartExtraLengths: 1.5,
  /** Every start is a little ragged: a normal draw of this many lengths on each horse (4 Dec 2026). */
  startJitterLengths: 0.3,
  /** Draw bias: lb per strength point (§17 wants 1–3 lb at biased tracks). */
  drawLbPerStrength: 0.2,
  /** Traffic in the last three segments for horses in the back half. */
  blockBase: 0.05,
  blockLengths: 0.6,
  blockPaceBiasExtra: 0.5,
  switchLengths: 0.2,
  /** Per-segment jitter, lb. */
  segmentJitterLb: 0.4,
  /** σ of the speed drift while holding station in the middle of the race. */
  midDrift: 0.003,

  /** Effort (DESIGN.md §7): looked after costs a few lb, all out finds one. */
  effortLb: { look_after: -3, normal: 0, all_out: 1 },
  /**
   * Riding against the horse's style: extra energy cost per unit of difference between
   * the instructed and natural intent, scaled by temperament (a placid horse half of
   * this, a quirky one one and a half times).
   */
  styleClashCost: 0.06,
  /** Position instructions clamp the starting slot: inside at most this, wide at least that. */
  insideMaxSlot: 3,
  wideMinSlot: 12,
  /** Lateral model (DESIGN.md §8): runners want the rail from this segment on. */
  railDriftFromSegment: 1,
  /** Two runners within this many lengths cannot hold the same slot. */
  alongsideLengths: 1.5,
  /** Within this many lengths they are abreast: a boxed-in horse must leave a lane shared with one. */
  abreastLengths: 1,
  /** A horse this close ahead in the same lane is pulled out around before it is reached. */
  pullOutLengths: 3,
  /** The most a runner moves across the track in one furlong (about twelve seconds), in slots. */
  maxLateralPerFurlong: 4,
} as const;

interface RunnerState {
  setup: RunnerSetup;
  rating: number;
  /** Race speed in furlongs per second at an even pace. */
  v: number;
  vCruise: number;
  intent: number;
  /** |instructed intent − natural intent|, 0 when ridden to style. */
  clash: number;
  energy: number;
  time: number;
  slot: number;
  blockedCount: number;
  lastSpeed: number;
  /** Furlongs given away while settling, to be crept back through the middle of the race. */
  settleLag: number;
  jitter: Rng;
  traffic: Rng;
  kickStartAt: number;
  /** The ride's mistakes this race, rolled at the off (DESIGN.md §8 "How the ride matters"). */
  errors: RideErrors;
  /** The orders the rider rides to (DESIGN.md §7 "More instructions"): those given, unless ignored. */
  orders: MoreInstructions;
  /** The quirks that showed on this ride (DESIGN.md §7). */
  shown: Quirk[];
}

/** What went wrong in a ride: each is rolled once, before the off. */
export interface RideErrors {
  pace: "fast" | "slow" | null;
  kick: "early" | "late" | null;
  settle: boolean;
  wide: boolean;
  /** Lengths lost running green (0 for none). */
  green: number;
}

/** The chance multiplier for an attribute: 1 at 50, ((100 − a) / 50) ^ errorExp. */
export function errorFactor(attribute: number): number {
  return ((100 - Math.max(0, Math.min(100, attribute))) / 50) ** ENGINE.errorExp;
}

/** The ride's worth in lb from the rider's skill and how it suits the trip (DESIGN.md §8). */
export function rideLb(j: RunnerSetup["jockey"], distance_f: number): number {
  const sprint = distance_f <= 6 ? 0.1 : 0;
  const staying = distance_f >= 12 ? 0.1 : 0;
  const skill =
    0.3 * j.strength +
    0.2 * j.timing +
    (0.15 - sprint / 2) * j.tactics +
    (0.15 + staying) * j.pace_judgement +
    (0.2 + sprint / 2 - staying) * j.starts;
  const x = (skill - 50) / 50;
  return x >= 0 ? ENGINE.rideLbPer50 * x ** ENGINE.rideLbCurve : ENGINE.rideLbPer50Below * x;
}

/** Roll a ride's mistakes (DESIGN.md §8): each against the rider's attribute, nerves in a big race. */
export function rollRideErrors(
  r: RunnerSetup,
  setup: RaceSetup,
  rng: Rng,
  orders: MoreInstructions = PLAIN_ORDERS,
): RideErrors {
  // A keen horse pulls unless covered up, less often for a rider who settles one (DESIGN.md §7).
  const keen = (r.true_attributes.quirks ?? []).includes("keen")
    ? (orders.cover === "get" ? QUIRK.keenCovered : QUIRK.keenUncovered) *
      Math.sqrt(errorFactor(r.jockey.horse_handling))
    : 0;
  const j = r.jockey;
  const a = r.true_attributes;
  const big = setup.race.pattern_level !== null;
  const nerves = big
    ? Math.max(0.5, 1 + (ENGINE.nervesScale * (50 - j.big_race_temperament)) / 50)
    : 1;
  // A rider who knows the horse makes fewer mistakes on it (DESIGN.md §7 "Booking a jockey").
  const knows = (r.knows_horse ?? 0) > 0 ? ENGINE.knowsHorse : 1;
  const chance = (base: number, attr: number) => base * errorFactor(attr) * nerves * knows;
  const runs = r.state.handicap_marks.find((m) => m.code === "flat")?.runs_count ?? 0;
  const style = r.instructions ?? null;
  const paceWeight = style === "make_all" || style === "hold_up" ? 1.5 : 1;
  const pace =
    rng.fork("pace").next() < chance(ENGINE.errorBase.pace * paceWeight, j.pace_judgement)
      ? intentFor(r) >= 0.6
        ? ("fast" as const)
        : ("slow" as const)
      : null;
  const kickRoll = rng.fork("kick");
  const kick =
    kickRoll.next() < chance(ENGINE.errorBase.kick, j.timing)
      ? kickRoll.next() < 0.5
        ? ("early" as const)
        : ("late" as const)
      : null;
  const settle =
    rng.fork("settle").next() <
    Math.max(
      chance(ENGINE.errorBase.settle, j.horse_handling) * ((100 - a.temperament) / 50),
      keen,
    );
  const wide =
    setup.course.handedness !== "straight" &&
    rng.fork("wide").next() <
      chance(ENGINE.errorBase.wide, j.tactics) * (setup.course.tightness / 3);
  const greenRoll = rng.fork("green");
  const greenBase = (ENGINE.greenChance[runs] ?? 0) * (orders.education ? QUIRK.educationGreen : 1);
  const green =
    greenBase > 0 && greenRoll.next() < greenBase * Math.sqrt(errorFactor(j.green_horses))
      ? Math.round(
          ENGINE.greenLengths *
            (0.5 + greenRoll.next()) *
            Math.sqrt(errorFactor(j.green_horses)) *
            100,
        ) / 100
      : 0;
  return { pace, kick, settle, wide, green };
}

/**
 * What each ride did beyond the log (DESIGN.md §7, §8): the orders the rider rode to, the
 * mistakes rolled and the quirks that showed, from the same forks as `simulateRace` with the
 * same seed, so the results and the debrief agree with the race exactly.
 */
export function rideFacts(
  setup: RaceSetup,
  seed: string,
): Array<{ orders: MoreInstructions; errors: RideErrors; shown: Quirk[] }> {
  const rng = createRng(`${seed}/race:${setup.race.id}`);
  const rides = setup.runners.map((r) => {
    const horse = rng.fork(`runner:${r.horse_id}`);
    const orders = ridersOrders(
      r,
      horse.fork("orders"),
      errorFactor((r.jockey.tactics + r.jockey.timing) / 2),
    );
    return {
      r,
      orders,
      errors: rollRideErrors(r, setup, horse.fork("ride"), orders),
      intent: intentFor(r),
    };
  });
  const leadersBefore = rides.filter((x) => x.intent >= 1).length;
  return rides.map((x) => {
    const intent = leadersBefore === 0 && x.orders.no_pace === "make" ? 1 : x.intent;
    const shown = quirkEffects(x.r, setup, x.orders, intent, leadersBefore).shown;
    if (x.errors.settle && (x.r.true_attributes.quirks ?? []).includes("keen")) shown.push("keen");
    return { orders: x.orders, errors: x.errors, shown };
  });
}

export function simulateRace(setup: RaceSetup, seed: string): RaceLog {
  const rng = createRng(`${seed}/race:${setup.race.id}`);
  const d = setup.race.distance_f;
  const segments = segmentBoundaries(d);
  const S = segments.length;
  const n = setup.runners.length;
  const course = setup.course;
  const going = setup.going;
  const stiffness = effectiveStiffness(course, going);

  const vPar = parSpeed(d, going, surfaceFamily(course));
  const runners: RunnerState[] = setup.runners.map((r) => {
    const horse = rng.fork(`runner:${r.horse_id}`);
    const day = horse.fork("day").normal(0, 1);
    const breakdown = effectiveRating(r, course, going, d, day);
    const orders = ridersOrders(
      r,
      horse.fork("orders"),
      errorFactor((r.jockey.tactics + r.jockey.timing) / 2),
    );
    // An education ride is hands and heels: it costs what looking after him costs.
    const effortLb = orders.education ? ENGINE.effortLb.look_after : ENGINE.effortLb[r.effort];
    const ride = rideLb(r.jockey, d);
    const v = vPar * (1 + ENGINE.lbSpeed * (breakdown.rating + effortLb + ride - ENGINE.parRating));
    const a = r.true_attributes;
    const errors = rollRideErrors(r, setup, horse.fork("ride"), orders);
    // The move: when to ask; holding a horse that idles waits to the last furlong.
    const ask =
      orders.move === "early"
        ? 3
        : orders.move === "late" || orders.move === "gap" || orders.hold_front
          ? 1
          : 2;
    return {
      setup: r,
      rating: breakdown.rating,
      v,
      vCruise: v * (1 + (ENGINE.cruisingScale * (a.cruising - 50)) / 50),
      intent: intentFor(r),
      clash:
        r.instructions === null ? 0 : Math.abs(intentFor(r) - ENGINE.styleIntent[r.running_style]),
      energy: 100,
      time: 0,
      slot: positionedSlot(slotFromDraw(r.draw, n), r.position),
      blockedCount: 0,
      lastSpeed: v,
      settleLag: 0,
      jitter: horse.fork("jitter"),
      traffic: horse.fork("traffic"),
      kickStartAt:
        errors.kick === "early"
          ? ENGINE.kickEarlyAt
          : errors.kick === "late"
            ? ENGINE.kickLateAt
            : ask,
      errors,
      orders,
      shown: [],
    };
  });

  // Pace: who wants the lead, and how hard the leader's jockey goes. With nobody wanting it, a
  // rider told to make it if there's no pace goes on (DESIGN.md §7 "More instructions").
  const leadersBefore = runners.filter((r) => r.intent >= 1).length;
  if (leadersBefore === 0) for (const r of runners) if (r.orders.no_pace === "make") r.intent = 1;
  // The quirks (DESIGN.md §7): what each costs or gains on this ride, in speed.
  for (const r of runners) {
    const q = quirkEffects(r.setup, setup, r.orders, r.intent, leadersBefore);
    if (q.lb !== 0) {
      const f = 1 + ENGINE.lbSpeed * q.lb;
      r.v *= f;
      r.vCruise *= f;
      r.lastSpeed = r.v;
    }
    r.shown = q.shown;
  }
  const leaders = runners.filter((r) => r.intent >= 1);
  const nFront = leaders.length;
  const paceRng = rng.fork("pace");
  const leaderJockey = (leaders[0] ?? runners[0])?.setup.jockey.pace_judgement ?? 50;
  const paceError = paceRng.normal(0, ENGINE.paceErrorAtZero * ((100 - leaderJockey) / 100));
  const pressure =
    nFront === 0
      ? ENGINE.pressureBase * 0.5
      : ENGINE.pressureBase + ENGINE.pressurePerExtraLeader * (nFront - 1) + paceError;

  // Starts: gate head starts, slow starts, and the draw.
  const bias = drawBiasFor(course, d, going);
  // How much the course punishes a wide trip in running: its inside bias and its turns.
  const wideKey =
    course.handedness === "straight"
      ? 0
      : ((bias?.favoured === "low" ? bias.strength : 0) + 0.5 * Math.max(0, course.tightness - 2)) /
        3;
  const bendEnd = d - course.straight_length_f;
  const paceSide = averageSide(leaders.length > 0 ? leaders : runners, n);
  for (const r of runners) {
    const a = r.setup.true_attributes;
    let headLengths = (ENGINE.gateLengthsPer50 * (a.gate - 50)) / 50;
    const start = r.jitter.fork("start");
    const startsMult = Math.max(0.3, 1 + (ENGINE.startsScale * (50 - r.setup.jockey.starts)) / 50);
    if (start.next() < ((100 - a.gate) / ENGINE.slowStartDivisor) * startsMult) {
      headLengths -= ENGINE.slowStartLengths + start.next() * ENGINE.slowStartExtraLengths;
      r.blockedCount = -1; // marks a slow start for the first segment's event
    }
    headLengths += start.normal(0, ENGINE.startJitterLengths);
    if ((a.quirks ?? []).includes("slow_to_stride")) headLengths -= QUIRK.slowStrideLengths;
    if (bias && bias.strength > 0) {
      const side = normalisedDraw(r.setup.draw, n);
      const factor =
        bias.favoured === "low"
          ? 1 - 2 * side
          : bias.favoured === "high"
            ? 2 * side - 1
            : 1 - 2 * Math.abs(side - paceSide);
      const lb = ENGINE.drawLbPerStrength * bias.strength * factor;
      headLengths += (lb * d) / 12;
    }
    r.time = (-headLengths * LENGTH_F) / r.v;
  }

  // Early speed: par pace plus style, gate and a share of class. The keenest sets the gallop.
  const keenest = Math.max(...runners.map((r) => r.intent));
  const settleSlow = ENGINE.settleSlowPerFurlong * Math.max(0, d - 5);
  const settleSegments = Math.max(2, Math.round(ENGINE.settleShare * d));
  const midFurlongs = Math.max(1, d - 3 - settleSegments);
  const earlySpeed = (r: RunnerState) =>
    vPar *
    (1 +
      pressure * r.intent -
      settleSlow * (keenest - r.intent) +
      (ENGINE.gateEarlySpeed * (r.setup.true_attributes.gate - 50)) / 50 +
      ENGINE.earlyClassShare * ENGINE.lbSpeed * (r.rating - ENGINE.parRating));
  const paceSpeed = Math.max(...runners.map(earlySpeed));
  const baseCostPerFurlong = (100 * (1 - ENGINE.evenPaceReserve)) / d;
  const energyBeta = ENGINE.energyBetaPerFurlong * d;
  const draftingMult = 1 - ENGINE.draftingSavingPerFurlong * d;
  const softMult =
    1 + ENGINE.softCostPerIndex * Math.max(0, going - 4) * (course.ground_sensitivity / 3);

  const position = new Array<number>(n * S).fill(0);
  const slot = new Array<number>(n * S).fill(0);
  const energy = new Array<number>(n * S).fill(0);
  const event = new Array<number>(n * S).fill(RACE_EVENT.none);
  const leaderTime = new Array<number>(S).fill(0);
  const ranks = new Array<number>(n).fill(0);

  let prevBoundary = 0;
  for (let k = 0; k < S; k++) {
    const boundary = segments[k] ?? d;
    const segLen = boundary - prevBoundary;
    const furlongsLeft = d - prevBoundary;
    const phase: "early" | "mid" | "finish" =
      furlongsLeft <= 3 ? "finish" : k < settleSegments ? "early" : "mid";
    rankByTime(runners, ranks);
    const timesAtStart = runners.map((r) => r.time);

    for (let i = 0; i < n; i++) {
      const r = runners[i] as RunnerState;
      const a = r.setup.true_attributes;
      const rank = ranks[i] ?? 0;
      let mult = 1 + ENGINE.lbSpeed * r.jitter.normal(0, ENGINE.segmentJitterLb);
      if (k === 0) mult *= ENGINE.startFactor;
      if (furlongsLeft <= 1 + 1e-9) mult *= ENGINE.finalFurlongFactor;
      let tag: number = RACE_EVENT.none;
      let penaltyLengths = 0;
      // Wide on the bends: ground lost for every slot off the rail beyond the free two.
      const bendSlot =
        r.slot +
        (r.errors.wide ? ENGINE.wideErrorSlots : 0) +
        (r.orders.cover === "clear" ? QUIRK.clearSlots : 0) +
        (r.orders.ground === "wide" && going >= 5 ? QUIRK.groundSlots : 0);
      const wideSlots =
        wideKey > 0 && boundary <= bendEnd + 1e-9
          ? Math.max(0, bendSlot - ENGINE.wideFreeSlots)
          : 0;
      if (r.errors.wide && wideSlots > 0 && k === 1) tag = RACE_EVENT.wide;
      if (wideSlots > 0)
        penaltyLengths += ENGINE.wideGroundPerSlotFurlong * segLen * wideKey * wideSlots;

      if (phase === "early") {
        mult *= earlySpeed(r) / r.v;
        r.settleLag += settleSlow * (keenest - r.intent) * segLen;
        if (k === 0 && r.blockedCount === -1) {
          tag = RACE_EVENT.slow_start;
          r.blockedCount = 0;
        } else if (k === 1 && r.errors.settle) tag = RACE_EVENT.pulled_hard;
        else if (k === 1 && r.errors.pace) tag = RACE_EVENT.pace_error;
        // Too slow early: ground given away that the middle of the race does not give back.
        if (r.errors.pace === "slow" && k === 1) penaltyLengths += ENGINE.paceSlowLengths;
      } else if (phase === "mid") {
        // Hold station at the gallop, creeping back what settling gave away, unless the
        // horse cannot live with it.
        const creep = 1 + (ENGINE.settleRecover * r.settleLag) / midFurlongs;
        const target = Math.min(paceSpeed * creep, r.vCruise * (1 + ENGINE.maxOverCruise));
        // Station-keeping is not exact: a little drift either way each furlong.
        mult *= (target / r.v) * (1 + r.jitter.normal(0, ENGINE.midDrift));
        if (target < paceSpeed - 1e-9) tag = RACE_EVENT.outpaced;
      } else {
        // Energy relative to the even-pace par at this point decides the finish.
        const ePar = 100 - 100 * (1 - ENGINE.evenPaceReserve) * (prevBoundary / d);
        mult *= 1 + (ENGINE.energyKick * (r.energy - ePar)) / 10;
        const kicking = furlongsLeft <= r.kickStartAt + 1e-9;
        if (kicking) {
          const firstKick = furlongsLeft > r.kickStartAt - segLen + 1e-9;
          mult *= 1 + ((ENGINE.kickAccel * a.acceleration) / 100) * (firstKick ? 1 : 0.4);
          mult *= 1 + (ENGINE.kickSpeed * a.speed) / 100;
          if (firstKick && rank > 0) tag = RACE_EVENT.kicked;
          if (firstKick && r.errors.kick === "early") tag = RACE_EVENT.kicked_early;
          if (firstKick && r.errors.kick === "late") tag = RACE_EVENT.left_late;
        }
        // Running green in the last two furlongs: hanging, wandering, not knowing what's asked.
        if (r.errors.green > 0 && furlongsLeft <= 2 + 1e-9) {
          penaltyLengths += (r.errors.green * segLen) / 2;
          if (tag === RACE_EVENT.none || tag === RACE_EVENT.challenged) tag = RACE_EVENT.ran_green;
        }
        if (furlongsLeft <= 2 + 1e-9) {
          mult *= 1 + (ENGINE.jockeyStrength * (r.setup.jockey.strength - 50)) / 50;
          if (nearAnother(i, timesAtStart, runners)) {
            mult *= 1 + (ENGINE.courageScale * (a.courage - 50)) / 50;
            if (tag === RACE_EVENT.none) tag = RACE_EVENT.challenged;
          }
        }
        // Traffic for the back half of the field over the last three segments.
        if (k >= S - 3 && rank >= n / 2 && r.blockedCount < 2) {
          const p =
            ENGINE.blockBase *
            (n / 12) *
            (course.traffic_risk / 3) *
            (0.5 + 0.5 * errorFactor(r.setup.jockey.tactics)) *
            (r.orders.cover === "get"
              ? QUIRK.coverTraffic
              : r.orders.cover === "clear"
                ? QUIRK.clearTraffic
                : 1) *
            (r.orders.move === "gap" ? QUIRK.gapTraffic : 1);
          const hit = r.traffic.next() < p;
          if (hit && r.orders.boxed === "switch") {
            // Told to switch out if boxed in: ground given up at once, never stuck.
            penaltyLengths += ENGINE.switchLengths * 2;
            r.slot = Math.min(LATERAL_SLOTS - 1, r.slot + 3);
            r.blockedCount = 2;
            tag = RACE_EVENT.switched;
          } else if (hit) {
            penaltyLengths +=
              ENGINE.blockLengths *
              (1 + ENGINE.blockPaceBiasExtra * Math.max(0, -course.pace_bias));
            r.blockedCount++;
            tag = RACE_EVENT.blocked;
          } else if (r.blockedCount > 0 && r.traffic.next() < 0.5) {
            penaltyLengths += ENGINE.switchLengths;
            r.slot = Math.min(LATERAL_SLOTS - 1, r.slot + 3);
            r.blockedCount = 2; // one switch is enough
            tag = RACE_EVENT.switched;
          }
        }
      }

      // Fading as the tank empties.
      if (r.energy < ENGINE.weakenBelow) {
        mult *= 1 - ENGINE.weakenMaxDrop * ((ENGINE.weakenBelow - r.energy) / ENGINE.weakenBelow);
        if (tag === RACE_EVENT.none) tag = RACE_EVENT.weakened;
      }

      const speed = r.v * mult;
      const segTime = segLen / speed + (penaltyLengths * LENGTH_F) / speed;
      r.time += segTime;
      r.lastSpeed = speed;

      // Energy.
      const ratio = speed / r.vCruise;
      let cost = baseCostPerFurlong * segLen * ratio ** energyBeta;
      cost *= 1 - ENGINE.staminaCostScale * (a.stamina - 50);
      cost *= softMult;
      if (r.clash > 0) cost *= 1 + ENGINE.styleClashCost * r.clash * (1.5 - a.temperament / 100);
      if (phase === "finish") cost *= 1 + ENGINE.stiffnessCostPerPoint * (stiffness - 3);
      if (phase === "early") {
        if (r.errors.pace === "fast") cost *= 1 + ENGINE.paceFastCost;
        if (r.errors.settle) cost *= 1 + ENGINE.settleCost;
      }
      if (phase !== "finish") {
        if (rank >= 2) cost *= draftingMult;
        else cost *= 1 - ENGINE.paceBiasCost * course.pace_bias;
        if (wideSlots > 0) cost *= 1 + ENGINE.wideEnergyPerSlot * wideKey * wideSlots;
      }
      r.energy = Math.max(0, r.energy - cost);

      event[i * S + k] = tag;
      energy[i * S + k] = Math.round(r.energy);
    }

    // Lateral (DESIGN.md §8 "Lateral model"): from the third furlong every runner wants the
    // rail. Placed leader first, each takes the lowest slot no runner alongside it already
    // holds, at most two slots a furlong, so the field strings out along the rail with the
    // rest fanned outside it and never two abreast in one slot.
    // Positions relative to the leader at this boundary.
    let tMin = Number.POSITIVE_INFINITY;
    for (const r of runners) tMin = Math.min(tMin, r.time);
    leaderTime[k] = tMin;
    for (let i = 0; i < n; i++) {
      const r = runners[i] as RunnerState;
      const behind = (r.time - tMin) * r.lastSpeed;
      const prev = k > 0 ? (position[i * S + k - 1] ?? 0) : 0;
      position[i * S + k] = round3(Math.max(prev, Math.min(boundary, boundary - behind)));
      if (r.time === tMin && event[i * S + k] === RACE_EVENT.none)
        event[i * S + k] = RACE_EVENT.led;
    }

    // The lateral pass works on the logged positions, which are what the replay shows (a
    // horse's distance behind the leader is measured at its own speed), never on raw times.
    if (k >= ENGINE.railDriftFromSegment) {
      const posNow = (i: number) => position[i * S + k] ?? 0;
      const posBefore = (i: number) => (k > 0 ? (position[i * S + k - 1] ?? 0) : 0);
      const slotBefore = (i: number) =>
        k > 0
          ? (slot[i * S + k - 1] ?? (runners[i] as RunnerState).slot)
          : (runners[i] as RunnerState).slot;
      // Placed in the order the field held at the START of the furlong, so the horse in
      // front keeps its slot and one coming past must take the slot outside it: nobody
      // passes through a horse, and the passed horse is not the one that moves.
      const order = runners.map((_, i) => i).sort((x, y) => posBefore(y) - posBefore(x) || x - y);
      // Runners blocked or switching this furlong hold their ground and are placed first, so
      // nobody takes the slot they keep.
      const holds = (i: number) => {
        const tag = event[i * S + k];
        return tag === RACE_EVENT.blocked || tag === RACE_EVENT.switched;
      };
      const placed: number[] = order.filter(holds);
      const isPlaced = new Set<number>(placed);
      for (const i of order) {
        const r = runners[i] as RunnerState;
        if (!holds(i)) {
          const held = new Set<number>();
          /** Held slots whose holder is abreast (within a length) or went past this horse. */
          const heldClose = new Set<number>();
          // Nobody moves across a horse alongside it (4 Dec 2026): the slot of every runner
          // alongside, placed this furlong or not, is a wall on its side of this one. A horse
          // wanting the rail with another on its inside stops outside that horse. Alongside
          // means at any point in the furlong, since the replay draws the straight line
          // between the boundaries: a pair that was close at the start, or whose order swapped
          // (a pass), was alongside somewhere in between, and a horse behind and outside at one
          // boundary and ahead and inside at the next would have cut straight through.
          let wallIn = -1;
          let wallOut = LATERAL_SLOTS;
          for (let j = 0; j < n; j++) {
            if (j === i) continue;
            const o = runners[j] as RunnerState;
            const alongside = Math.abs(posNow(i) - posNow(j)) / LENGTH_F <= ENGINE.alongsideLengths;
            const swapped =
              (posBefore(j) > posBefore(i) && posNow(j) < posNow(i)) ||
              (posBefore(j) < posBefore(i) && posNow(j) > posNow(i));
            const alongsideInFurlong =
              alongside ||
              swapped ||
              Math.abs(posBefore(i) - posBefore(j)) / LENGTH_F <= ENGINE.alongsideLengths;
            if (alongsideInFurlong) {
              if (o.slot < r.slot) wallIn = Math.max(wallIn, o.slot);
              else if (o.slot > r.slot) wallOut = Math.min(wallOut, o.slot);
            }
            // A horse up to a few lengths ahead in this lane: pull out of it now, before the
            // pass, as a jockey would, rather than run up its heels (4 Dec 2026).
            if (
              o.slot === r.slot &&
              posNow(j) > posNow(i) &&
              (posNow(j) - posNow(i)) / LENGTH_F <= ENGINE.pullOutLengths
            )
              held.add(o.slot);
            if (!isPlaced.has(j)) continue;
            // One went past the other this furlong (either way round: a blocked or switching
            // horse placed first may have come past this one). They cannot end in the same
            // slot if the pass began in one lane, since the replay would run one through the
            // other; a horse passed from another lane and now clear may share it (4 Dec 2026:
            // counting every passed horse as holding its lane boxed passers in and squeezed
            // them out across the horses beside them).
            const passed = swapped && slotBefore(j) === slotBefore(i);
            if (alongside || passed) held.add(o.slot);
            if (passed || Math.abs(posNow(i) - posNow(j)) / LENGTH_F <= ENGINE.abreastLengths)
              heldClose.add(o.slot);
          }
          // The lowest free slot inside the walls; boxed in, the horse holds its line.
          let target = wallIn + 1;
          while (held.has(target) && target < wallOut) target++;
          if (target >= wallOut) target = r.slot;
          const step = Math.max(
            -ENGINE.maxLateralPerFurlong,
            Math.min(ENGINE.maxLateralPerFurlong, target - r.slot),
          );
          const wobble = r.jitter.int(-1, 1);
          let next = Math.max(wallIn + 1, Math.min(wallOut - 1, r.slot + step + wobble));
          if (held.has(next)) {
            // The nearest free slot between the walls, inside first; with none, the horse
            // squeezes out past the one outside it, as it did before the walls.
            let found = -1;
            for (let d = 1; d < LATERAL_SLOTS && found < 0; d++) {
              if (next - d > wallIn && !held.has(next - d)) found = next - d;
              else if (next + d < wallOut && !held.has(next + d)) found = next + d;
            }
            if (found < 0) {
              // Boxed in with every slot between the walls held. If this horse's own slot is
              // held by one abreast of it, or by one it passed, it squeezes out past the horse
              // outside it (as it did before the walls); a holder more than a length ahead or
              // behind is nose to tail with it, and it holds its line in the same lane.
              if (heldClose.has(r.slot)) {
                found = wallOut;
                while (held.has(found) && found < LATERAL_SLOTS - 1) found++;
              } else found = r.slot;
            }
            next = found;
          }
          r.slot = Math.max(0, Math.min(LATERAL_SLOTS - 1, next));
        }
        placed.push(i);
        isPlaced.add(i);
      }
    }
    for (let i = 0; i < n; i++) slot[i * S + k] = (runners[i] as RunnerState).slot;

    prevBoundary = boundary;
  }

  // Result.
  const order = runners
    .map((_, i) => i)
    .sort((x, y) => {
      const a = runners[x] as RunnerState;
      const b = runners[y] as RunnerState;
      return a.time - b.time || x - y;
    });
  const winner = runners[order[0] ?? 0] as RunnerState;
  const lengths_behind = order.map((i) =>
    round2((((runners[i] as RunnerState).time - winner.time) * winner.lastSpeed) / LENGTH_F),
  );
  const sectionals_s = leaderTime.map((t, k) => round2(t - (k > 0 ? (leaderTime[k - 1] ?? 0) : 0)));
  const time_s = round2(sectionals_s.reduce((a, b) => a + b, 0));

  const log: RaceLog = {
    version: 1,
    race_id: setup.race.id,
    seed,
    distance_f: d,
    segments,
    runners: setup.runners.map((r) => r.horse_id),
    position,
    slot,
    energy,
    event,
    result: { order, lengths_behind, time_s, sectionals_s },
    phrases: [],
  };
  log.phrases = setup.runners.map((_, i) => phraseFor(log, i));
  return log;
}

// ---------------------------------------------------------------------------

/** Par cruising speed in furlongs per second for the distance, going and surface. */
export function parSpeed(
  distance_f: number,
  going: number,
  surface: "turf" | "aw" | "dirt" = "turf",
): number {
  let secondsPerFurlong =
    ENGINE.parSecondsPerFurlong +
    ENGINE.parPerFurlongBeyond5 * Math.max(0, distance_f - 5) +
    ENGINE.surfaceSecondsPerFurlong[surface];
  secondsPerFurlong +=
    going > 4 ? ENGINE.goingSlowPerIndex * (going - 4) : -ENGINE.goingFastPerIndex * (4 - going);
  return 1 / secondsPerFurlong;
}

function intentFor(r: RunnerSetup): number {
  switch (r.instructions) {
    case "front_run":
    case "make_all":
      return 1;
    case "prominent":
      return 0.6;
    case "mid_division":
      return 0;
    case "hold_up":
      return -0.5;
    case "ride_for_luck":
      return -0.3;
    default:
      return ENGINE.styleIntent[r.running_style];
  }
}

/**
 * The lane a stall starts in (4 Dec 2026): the stalls are fixed-width bays filled from the
 * rail, one lane each, so a four-runner field starts in the four lanes nearest the rail rather
 * than spread across the track; a field larger than the track's lanes is squeezed to fit.
 */
function slotFromDraw(draw: number, n: number): number {
  if (n <= LATERAL_SLOTS) return Math.max(0, Math.min(LATERAL_SLOTS - 1, draw - 1));
  return Math.round(((draw - 1) / Math.max(1, n - 1)) * (LATERAL_SLOTS - 1));
}

/** The jockey's lateral instruction applied to the draw's slot. */
function positionedSlot(slot: number, position: RunnerSetup["position"]): number {
  switch (position) {
    case "inside":
      return Math.min(slot, ENGINE.insideMaxSlot);
    case "middle":
      return Math.max(LATERAL_SLOTS / 2 - 2, Math.min(LATERAL_SLOTS / 2 + 1, slot));
    case "wide":
      return Math.max(slot, ENGINE.wideMinSlot);
    default:
      return slot;
  }
}

/** 0 for the lowest stall, 1 for the highest. */
function normalisedDraw(draw: number, n: number): number {
  return n <= 1 ? 0.5 : Math.max(0, Math.min(1, (draw - 1) / (n - 1)));
}

function averageSide(rs: readonly RunnerState[], n: number): number {
  if (rs.length === 0) return 0.5;
  return rs.reduce((s, r) => s + normalisedDraw(r.setup.draw, n), 0) / rs.length;
}

function rankByTime(runners: readonly RunnerState[], out: number[]): void {
  const idx = runners
    .map((_, i) => i)
    .sort((x, y) => {
      const a = runners[x] as RunnerState;
      const b = runners[y] as RunnerState;
      return a.time - b.time || x - y;
    });
  idx.forEach((i, rank) => {
    out[i] = rank;
  });
}

function nearAnother(
  i: number,
  times: readonly number[],
  runners: readonly RunnerState[],
): boolean {
  const r = runners[i] as RunnerState;
  const window = LENGTH_F / r.v; // one length, in seconds
  const t = times[i] ?? 0;
  for (let j = 0; j < times.length; j++) {
    if (j !== i && Math.abs((times[j] ?? 0) - t) <= window) return true;
  }
  return false;
}

function round2(x: number): number {
  const r = Math.round(x * 100) / 100;
  return r === 0 ? 0 : r;
}

/** Positions keep three decimals of a furlong (about a twelfth of a length). */
function round3(x: number): number {
  const r = Math.round(x * 1000) / 1000;
  return r === 0 ? 0 : r;
}

export { RATING };
