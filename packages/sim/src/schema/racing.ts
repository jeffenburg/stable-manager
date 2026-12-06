import { z } from "zod";
import { GoingIndexSchema, IdSchema } from "./common";
import {
  HeadgearSchema,
  HorseStateSchema,
  RunningStyleSchema,
  TrueAttributesSchema,
} from "./horse";
import { JockeyAttributesSchema } from "./person";
import {
  EffortSchema,
  MoreInstructionsSchema,
  RaceSchema,
  RidePositionSchema,
  RunningInstructionSchema,
} from "./race";
import { CourseSchema } from "./track";

/**
 * Input and output of the race engine (DESIGN.md §8).
 *
 * RaceSetup is everything the engine needs and nothing it must look up: the
 * race, the course with its character, the going, and each runner's hidden
 * attributes, state, weight, draw, jockey, style, instructions and headgear.
 * It is the one place true attributes legitimately travel; it never reaches
 * the app's screens.
 *
 * RaceLog is compact: flat row-major arrays (runner × segment) of numbers,
 * no object per segment, so a season of logs stays small and a replay is a
 * few array reads. A 16-runner 7f log serialises under 8 KB.
 */

export const RunnerSetupSchema = z.strictObject({
  horse_id: IdSchema,
  /** Racecard number, 1-based, in the order runners are listed. */
  number: z.number().int().min(1),
  true_attributes: TrueAttributesSchema,
  state: HorseStateSchema,
  /** Weight carried in lb, after allowances. */
  weight_lb: z.number().min(100).max(160),
  /** Stall. 1 is the inside rail on a left-handed course by convention. */
  draw: z.number().int().min(1),
  jockey_id: IdSchema,
  jockey: JockeyAttributesSchema,
  running_style: RunningStyleSchema,
  instructions: RunningInstructionSchema.nullable(),
  effort: EffortSchema,
  position: RidePositionSchema.nullable(),
  headgear: z.array(HeadgearSchema),
  /** More instructions (DESIGN.md §7; 5 Dec 2026). */
  more: MoreInstructionsSchema.optional(),
  /** Rides the jockey has had on this horse before: a rider who knows it errs less (DESIGN.md §7). */
  knows_horse: z.number().int().min(0).optional(),
});
export type RunnerSetup = z.infer<typeof RunnerSetupSchema>;

export const RaceSetupSchema = z.strictObject({
  race: RaceSchema,
  course: CourseSchema,
  going: GoingIndexSchema,
  runners: z.array(RunnerSetupSchema).min(2).max(40),
});
export type RaceSetup = z.infer<typeof RaceSetupSchema>;

/** Event tags stored per runner per segment; 0 is "nothing to report". */
export const RACE_EVENT = {
  none: 0,
  led: 1,
  blocked: 2,
  switched: 3,
  kicked: 4,
  weakened: 5,
  slow_start: 6,
  wide: 7,
  outpaced: 8,
  challenged: 9,
  /** The ride's mistakes (DESIGN.md §8 "How the ride matters"; brief 6.8, 5 Dec 2026). */
  pace_error: 10,
  kicked_early: 11,
  left_late: 12,
  pulled_hard: 13,
  ran_green: 14,
} as const;
export type RaceEvent = (typeof RACE_EVENT)[keyof typeof RACE_EVENT];
const RaceEventSchema = z.number().int().min(0).max(15);

export const LATERAL_SLOTS = 16;

export const RaceResultSchema = z.strictObject({
  /** Runner indexes (into `runners`) in finishing order. */
  order: z.array(z.number().int().min(0)),
  /** Lengths behind the winner for each finishing position; the first is 0. */
  lengths_behind: z.array(z.number().min(0)),
  /** Winner's time in seconds. */
  time_s: z.number().positive(),
  /** Leader's time for each segment, in seconds; they sum to time_s. */
  sectionals_s: z.array(z.number().positive()),
});
export type RaceResult = z.infer<typeof RaceResultSchema>;

export const RaceLogSchema = z
  .strictObject({
    version: z.literal(1),
    race_id: IdSchema,
    seed: z.string().min(1),
    distance_f: z.number().positive(),
    /** Cumulative furlongs at the end of each segment, e.g. [1,2,3,4,5,5.5,6,6.5,7]. */
    segments: z.array(z.number().positive()).min(1),
    /** Horse ids in runner-index order (the racecard order). */
    runners: z.array(IdSchema).min(2),
    /** runner × segment, row-major: furlongs covered at the end of the segment (3 dp). */
    position: z.array(z.number().min(0)),
    /** runner × segment: lateral slot 0..15, 0 is the stands' side. */
    slot: z.array(
      z
        .number()
        .int()
        .min(0)
        .max(LATERAL_SLOTS - 1),
    ),
    /** runner × segment: energy remaining 0..100 (integers). */
    energy: z.array(z.number().int().min(0).max(100)),
    /** runner × segment: RACE_EVENT code. */
    event: z.array(RaceEventSchema),
    result: RaceResultSchema,
    /** One in-running phrase per runner, by runner index. */
    phrases: z.array(z.string()),
  })
  .superRefine((log, ctx) => {
    const n = log.runners.length;
    const s = log.segments.length;
    for (const key of ["position", "slot", "energy", "event"] as const) {
      if (log[key].length !== n * s) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `expected ${n} runners × ${s} segments = ${n * s} cells, got ${log[key].length}`,
        });
      }
    }
    if (log.result.order.length !== n || log.result.lengths_behind.length !== n) {
      ctx.addIssue({
        code: "custom",
        path: ["result"],
        message: "order and lengths_behind must cover every runner",
      });
    }
    if (log.result.sectionals_s.length !== s) {
      ctx.addIssue({
        code: "custom",
        path: ["result", "sectionals_s"],
        message: "one sectional per segment",
      });
    }
    if (log.phrases.length !== n) {
      ctx.addIssue({ code: "custom", path: ["phrases"], message: "one phrase per runner" });
    }
  });
export type RaceLog = z.infer<typeof RaceLogSchema>;

/**
 * Segment boundaries for a distance: whole furlongs until two furlongs
 * remain, then half furlongs to the line (DESIGN.md §8). 7f → nine segments.
 */
export function segmentBoundaries(distance_f: number): number[] {
  const out: number[] = [];
  // Whole furlongs cover everything up to two furlongs out; the rest is halves,
  // so a 10.5f race has eight whole segments and five halves.
  const whole = Math.max(0, Math.floor(distance_f - 2 + 1e-9));
  for (let i = 1; i <= whole; i++) out.push(i);
  let pos = whole;
  while (pos < distance_f - 1e-9) {
    pos = Math.min(pos + 0.5, distance_f);
    out.push(round2(pos));
  }
  return out;
}

/** Read one cell of a runner × segment array. */
export function logCell(
  log: RaceLog,
  key: "position" | "slot" | "energy" | "event",
  runner: number,
  segment: number,
): number {
  return log[key][runner * log.segments.length + segment] ?? 0;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

/** A stored race log, keyed by the race id so the world's ordering invariant holds. */
export const RaceLogRecordSchema = z.strictObject({
  id: IdSchema,
  log: RaceLogSchema,
});
export type RaceLogRecord = z.infer<typeof RaceLogRecordSchema>;
