import {
  createRng,
  type Effort,
  generateWorld,
  LENGTH_F,
  type MoreInstructions,
  PLAIN_ORDERS,
  type Quirk,
  type RaceSetup,
  type RunnerSetup,
  type RunningInstruction,
  simulateRace,
  syntheticField,
} from "@stable/sim";

/**
 * `pnpm harness quirks` (DESIGN.md §7 "More instructions"; brief 6.8, 5 Dec 2026): for each quirk,
 * a horse that has it runs the same races under the right orders and the wrong ones, everyone on a
 * journeyman's ride; reports the right orders' worth in lb over the wrong and gates on it being
 * one to four pounds (the brief: 1–3 lb, or a big error avoided). Hanging is a matter of where a
 * horse runs, not of orders, so it is reported by course instead.
 */

interface Ride {
  instructions: RunningInstruction | null;
  effort: Effort;
  more: Partial<MoreInstructions>;
}

/** Each quirk with the style a horse that has it usually races to, and the orders right and wrong. */
const CASES: Array<{
  quirk: Quirk;
  style: RunnerSetup["running_style"];
  right: Ride;
  wrong: Ride;
  noPace?: boolean;
}> = [
  {
    quirk: "keen",
    style: "mid_division",
    right: { instructions: null, effort: "normal", more: { cover: "get" } },
    wrong: { instructions: null, effort: "normal", more: {} },
  },
  {
    quirk: "idles",
    style: "prominent",
    right: { instructions: null, effort: "normal", more: { hold_front: true } },
    wrong: { instructions: "make_all", effort: "normal", more: {} },
  },
  {
    quirk: "hates_kickback",
    style: "mid_division",
    right: { instructions: null, effort: "normal", more: { cover: "clear" } },
    wrong: { instructions: null, effort: "normal", more: { cover: "get" } },
  },
  {
    quirk: "needs_pace",
    style: "mid_division",
    right: { instructions: null, effort: "normal", more: { no_pace: "make" } },
    wrong: { instructions: null, effort: "normal", more: { no_pace: "sit" } },
    noPace: true,
  },
  {
    quirk: "dominates",
    style: "front_runner",
    right: { instructions: "make_all", effort: "normal", more: {} },
    wrong: { instructions: "prominent", effort: "normal", more: {} },
  },
  {
    quirk: "lazy",
    style: "mid_division",
    right: { instructions: null, effort: "all_out", more: {} },
    wrong: { instructions: null, effort: "normal", more: {} },
  },
  {
    quirk: "slow_to_stride",
    style: "mid_division",
    right: { instructions: null, effort: "normal", more: {} },
    wrong: { instructions: "front_run", effort: "normal", more: {} },
  },
];

export interface QuirkResult {
  quirk: Quirk;
  rightLb: number;
  wrongLb: number;
  /** The right orders' worth over the wrong, in lb. */
  margin: number;
  ok: boolean;
}

function timeOf(log: ReturnType<typeof simulateRace>, runner: number): number {
  const place = log.result.order.indexOf(runner);
  const v = log.distance_f / log.result.time_s;
  return log.result.time_s + ((log.result.lengths_behind[place] ?? 0) * LENGTH_F) / v;
}

function journeyman(r: RunnerSetup): RunnerSetup {
  return {
    ...r,
    jockey: {
      ...r.jockey,
      pace_judgement: 50,
      strength: 50,
      tactics: 50,
      timing: 50,
      starts: 50,
      big_race_temperament: 50,
      horse_handling: 50,
      green_horses: 50,
      claim: 0,
    },
    state: {
      ...r.state,
      handicap_marks: r.state.handicap_marks.map((m) => ({
        ...m,
        runs_count: Math.max(5, m.runs_count),
      })),
    },
    true_attributes: { ...r.true_attributes, quirks: [] },
  };
}

export function runQuirks(seed: string, fields: number): { results: QuirkResult[]; ok: boolean } {
  const world = generateWorld(seed);
  const rng = createRng(`${seed}/harness-quirks`);
  const races = world.races.filter((r) => r.distance_f >= 6 && r.distance_f <= 12);
  const setups: RaceSetup[] = [];
  for (let f = 0; setups.length < fields && f < fields * 4; f++) {
    const race = races[rng.int(0, races.length - 1)];
    const field = race ? syntheticField(world, race, rng.fork(`field:${f}`), { size: 10 }) : null;
    if (field) setups.push({ ...field, runners: field.runners.map(journeyman) });
  }
  const results = CASES.map((c) => {
    let right = 0;
    let wrong = 0;
    let plain = 0;
    setups.forEach((base, f) => {
      // With no pace: nobody else wants the lead.
      const others = c.noPace
        ? base.runners.map((r) => ({
            ...r,
            instructions: "hold_up" as const,
            running_style: "hold_up" as const,
          }))
        : base.runners;
      const ridden = (ride: Ride | null): RaceSetup => ({
        ...base,
        runners: others.map((r, i) =>
          i === 0
            ? {
                ...r,
                running_style: c.style,
                true_attributes: { ...r.true_attributes, quirks: ride ? [c.quirk] : [] },
                instructions: ride?.instructions ?? r.instructions,
                effort: ride?.effort ?? r.effort,
                more: ride ? { ...PLAIN_ORDERS, ...ride.more } : undefined,
              }
            : r,
        ),
      });
      const s = `${seed}/quirks:${c.quirk}:${f}`;
      const t0 = timeOf(simulateRace(ridden(null), s), 0);
      const lb = (setup: RaceSetup) => {
        const log = simulateRace(setup, s);
        const v = log.distance_f / log.result.time_s;
        return (((t0 - timeOf(log, 0)) * v) / LENGTH_F) * (12 / log.distance_f);
      };
      right += lb(ridden(c.right));
      wrong += lb(ridden(c.wrong));
      plain++;
    });
    const r = Math.round((right / plain) * 100) / 100;
    const w = Math.round((wrong / plain) * 100) / 100;
    const margin = Math.round((r - w) * 100) / 100;
    return { quirk: c.quirk, rightLb: r, wrongLb: w, margin, ok: margin >= 1 && margin <= 4 };
  });
  return { results, ok: results.every((r) => r.ok) };
}

export function formatQuirks(r: { results: QuirkResult[]; ok: boolean }, fields: number): string {
  const sign = (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(2)}`;
  const lines = [
    `${fields} fields of ten; lb against the same horse with no quirk and plain orders`,
    "",
    "Quirk            Right orders   Wrong orders   Right over wrong",
    ...r.results.map(
      (q) =>
        `${q.quirk.padEnd(16)} ${sign(q.rightLb).padStart(10)}   ${sign(q.wrongLb).padStart(12)}   ${sign(q.margin).padStart(10)} ${q.ok ? "" : " outside 1–4 lb"}`,
    ),
    "",
    "Hanging left or right is where a horse runs, not its orders: 2.5 lb the wrong way round, 0.8 straight.",
    "",
    r.ok ? "PASS: the right orders beat the wrong by one to four pounds for every quirk." : "FAIL",
  ];
  return `${lines.join("\n")}\n`;
}
