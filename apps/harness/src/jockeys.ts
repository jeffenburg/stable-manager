import {
  createRng,
  generateWorld,
  type JockeyAttributes,
  LENGTH_F,
  RACE_EVENT,
  type RaceSetup,
  simulateRace,
  syntheticField,
} from "@stable/sim";

/**
 * `pnpm harness jockeys` (DESIGN.md §8 "How the ride matters"; brief 6.8, 5 Dec 2026): the same
 * fields run again and again with one runner's rider swapped through the tiers, everyone else on
 * a median journeyman. Reports each tier's average effect in lb against the journeyman, its
 * error rate per ride, and the win share an elite rider gives an otherwise equal horse; gates on
 * the brief's table.
 */

export type Tier = "elite" | "good" | "journeyman" | "poor" | "claimer";

/** A rider with every skill at one value. */
function rider(base: JockeyAttributes, v: number, claim: 0 | 3 | 5 | 7 = 0): JockeyAttributes {
  return {
    ...base,
    pace_judgement: v,
    strength: v,
    tactics: v,
    timing: v,
    starts: v,
    big_race_temperament: v,
    horse_handling: v,
    green_horses: v,
    claim,
  };
}

const TIERS: Record<Tier, { value: number; claim: 0 | 7 }> = {
  elite: { value: 88, claim: 0 },
  good: { value: 73, claim: 0 },
  journeyman: { value: 50, claim: 0 },
  poor: { value: 32, claim: 0 },
  claimer: { value: 40, claim: 7 },
};

/** The brief's table: lb against the journeyman, and errors per ride. */
export const GATES = {
  elite: { lb: [3, 4] as const, errorsBelow: 0.05 },
  good: { lb: [1.5, 2] as const },
  poor: { lb: [-3, -2] as const, errors: [0.15, 0.25] as const },
} as const;

const ERRORS = new Set<number>([
  RACE_EVENT.pace_error,
  RACE_EVENT.kicked_early,
  RACE_EVENT.left_late,
  RACE_EVENT.pulled_hard,
  RACE_EVENT.ran_green,
  RACE_EVENT.wide,
]);

export interface TierResult {
  tier: Tier;
  rides: number;
  /** Mean effect in lb against the journeyman on the same horse in the same race. */
  lb: number;
  errorRate: number;
  wins: number;
}

export interface JockeysReport {
  fields: number;
  races: number;
  tiers: TierResult[];
  /** Win share of the test runner with an elite rider and with a journeyman. */
  eliteWinShare: number;
  journeymanWinShare: number;
  ok: boolean;
  failures: string[];
  ms: number;
}

/** The test runner's finishing time in a log, from the winner's time and its lengths behind. */
function timeOf(log: ReturnType<typeof simulateRace>, runner: number): number {
  const place = log.result.order.indexOf(runner);
  const v = log.distance_f / log.result.time_s;
  return log.result.time_s + ((log.result.lengths_behind[place] ?? 0) * LENGTH_F) / v;
}

export function runJockeys(seed: string, fields: number): JockeysReport {
  const t0 = performance.now();
  const world = generateWorld(seed);
  const rng = createRng(`${seed}/harness-jockeys`);
  const races = world.races.filter((r) => r.distance_f >= 5 && r.distance_f <= 16);
  const out: Record<Tier, { rides: number; lb: number; errors: number; wins: number }> = {
    elite: { rides: 0, lb: 0, errors: 0, wins: 0 },
    good: { rides: 0, lb: 0, errors: 0, wins: 0 },
    journeyman: { rides: 0, lb: 0, errors: 0, wins: 0 },
    poor: { rides: 0, lb: 0, errors: 0, wins: 0 },
    claimer: { rides: 0, lb: 0, errors: 0, wins: 0 },
  };
  let made = 0;
  let sims = 0;
  for (let f = 0; made < fields && f < fields * 4; f++) {
    const race = races[rng.int(0, races.length - 1)];
    if (!race) continue;
    const field = syntheticField(world, race, rng.fork(`field:${f}`), { size: 10 });
    if (!field) continue;
    // Experienced horses, so running green does not muddle the tiers' numbers.
    const base: RaceSetup = {
      ...field,
      runners: field.runners.map((r) => ({
        ...r,
        jockey: rider(r.jockey, 50),
        state: {
          ...r.state,
          handicap_marks: r.state.handicap_marks.map((m) => ({
            ...m,
            runs_count: Math.max(5, m.runs_count),
          })),
        },
      })),
    };
    made++;
    const raceSeed = `${seed}/jockeys:${f}`;
    const ridden = (tier: Tier): RaceSetup => {
      const t = TIERS[tier];
      return {
        ...base,
        runners: base.runners.map((r, i) =>
          i === 0
            ? {
                ...r,
                jockey: rider(r.jockey, t.value, t.claim),
                weight_lb: r.weight_lb - t.claim,
              }
            : r,
        ),
      };
    };
    const journeyLog = simulateRace(ridden("journeyman"), raceSeed);
    sims++;
    const tJourney = timeOf(journeyLog, 0);
    for (const tier of Object.keys(TIERS) as Tier[]) {
      const log = tier === "journeyman" ? journeyLog : simulateRace(ridden(tier), raceSeed);
      if (tier !== "journeyman") sims++;
      const S = log.segments.length;
      const t = timeOf(log, 0);
      const v = log.distance_f / log.result.time_s;
      const lengths = ((tJourney - t) * v) / LENGTH_F;
      const o = out[tier];
      o.rides++;
      o.lb += (lengths * 12) / log.distance_f;
      if (log.event.slice(0, S).some((e) => ERRORS.has(e))) o.errors++;
      if (log.result.order[0] === 0) o.wins++;
    }
  }
  const tiers = (Object.keys(TIERS) as Tier[]).map((tier) => {
    const o = out[tier];
    return {
      tier,
      rides: o.rides,
      lb: Math.round((o.lb / Math.max(1, o.rides)) * 100) / 100,
      errorRate: Math.round((o.errors / Math.max(1, o.rides)) * 1000) / 1000,
      wins: o.wins,
    };
  });
  const get = (t: Tier) => tiers.find((x) => x.tier === t) as TierResult;
  const failures: string[] = [];
  const inRange = (x: number, [lo, hi]: readonly [number, number]) => x >= lo && x <= hi;
  if (!inRange(get("elite").lb, GATES.elite.lb)) failures.push(`elite ${get("elite").lb} lb`);
  if (get("elite").errorRate >= GATES.elite.errorsBelow)
    failures.push(`elite errors ${get("elite").errorRate}`);
  if (!inRange(get("good").lb, GATES.good.lb)) failures.push(`good ${get("good").lb} lb`);
  if (!inRange(get("poor").lb, GATES.poor.lb)) failures.push(`poor ${get("poor").lb} lb`);
  if (!inRange(get("poor").errorRate, GATES.poor.errors))
    failures.push(`poor errors ${get("poor").errorRate}`);
  return {
    fields: made,
    races: sims,
    tiers,
    eliteWinShare: get("elite").wins / Math.max(1, get("elite").rides),
    journeymanWinShare: get("journeyman").wins / Math.max(1, get("journeyman").rides),
    ok: failures.length === 0,
    failures,
    ms: Math.round(performance.now() - t0),
  };
}

export function formatJockeys(r: JockeysReport): string {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const lines = [
    `${r.fields} fields of ten, ${r.races} races, in ${(r.ms / 1000).toFixed(1)} s`,
    "",
    "Tier         Rides   lb vs journeyman   Errors/ride   Won",
    ...r.tiers.map(
      (t) =>
        `${t.tier.padEnd(12)} ${String(t.rides).padStart(5)}   ${(t.lb >= 0 ? "+" : "") + t.lb.toFixed(2)}`.padEnd(
          38,
        ) + `${pct(t.errorRate).padStart(8)}      ${pct(t.wins / Math.max(1, t.rides))}`,
    ),
    "",
    `An otherwise equal horse wins ${pct(r.eliteWinShare)} of the time with an elite rider, ${pct(r.journeymanWinShare)} with a journeyman.`,
    "",
    r.ok ? "PASS: inside the brief's table." : `FAIL: ${r.failures.join("; ")}`,
  ];
  return `${lines.join("\n")}\n`;
}
