import type { Course, Effort, RidePosition, RunningInstruction, RunningStyle } from "@stable/sim";

/**
 * The instruction controls' options and the one-line reading of what a set of
 * instructions means on a course (DESIGN.md §7, §14 "Pre-race screen"). Pure.
 */

export const TACTICS: ReadonlyArray<{ key: RunningInstruction; label: string }> = [
  { key: "make_all", label: "Make all" },
  { key: "front_run", label: "Lead" },
  { key: "prominent", label: "Prominent" },
  { key: "mid_division", label: "Mid-division" },
  { key: "hold_up", label: "Hold up" },
  { key: "ride_for_luck", label: "Ride for luck" },
];

export const EFFORTS: ReadonlyArray<{ key: Effort; label: string; hint: string }> = [
  {
    key: "look_after",
    label: "Look after",
    hint: "No knocking about. Less fatigue, costs a few lb.",
  },
  { key: "normal", label: "Normal", hint: "Ridden to win, nothing silly." },
  { key: "all_out", label: "All out", hint: "Everything. More fatigue, a slight injury risk." },
];

export const POSITIONS: ReadonlyArray<{ key: RidePosition; label: string }> = [
  { key: "inside", label: "Inside" },
  { key: "middle", label: "Middle" },
  { key: "wide", label: "Wide" },
];

/** The tactic a horse runs to when none is set: its known style. */
export function defaultTactic(style: RunningStyle): RunningInstruction {
  switch (style) {
    case "front_runner":
      return "front_run";
    case "prominent":
      return "prominent";
    case "hold_up":
      return "hold_up";
    default:
      return "mid_division";
  }
}

/** The position the draw gives by default: low third inside, high third wide. */
export function defaultPosition(draw: number | null, fieldSize: number): RidePosition {
  if (draw === null || fieldSize < 3) return "middle";
  if (draw <= fieldSize / 3) return "inside";
  if (draw > (2 * fieldSize) / 3) return "wide";
  return "middle";
}

/** One line on what these instructions mean on this course, from its character. */
export function instructionReading(
  course: Course,
  trackName: string,
  tactic: RunningInstruction,
  position: RidePosition,
  style: RunningStyle,
): string {
  const front = tactic === "make_all" || tactic === "front_run";
  const held = tactic === "hold_up" || tactic === "ride_for_luck";
  const parts: string[] = [];

  if (held && course.traffic_risk >= 4) parts.push(`Holding up at ${trackName} means needing luck`);
  else if (held && course.traffic_risk >= 3)
    parts.push("Held up here, a clear run is not guaranteed");
  else if (held && course.pace_bias <= -1) parts.push("They come from behind here; patience pays");
  if (front && course.pace_bias >= 1)
    parts.push(`Front-runners are hard to peg back at ${trackName}`);
  else if (front && course.pace_bias <= -1)
    parts.push("Leaders get caught here more often than not");
  else if (front && course.stiffness >= 4) parts.push("Making all up this finish takes a stayer");
  if (position === "wide" && course.tightness >= 3)
    parts.push("wide round these bends costs ground");
  if (position === "inside" && course.traffic_risk >= 3 && held)
    parts.push("inside and held up is the risky line");

  const natural = defaultTactic(style);
  const against =
    (front && (style === "hold_up" || style === "mid_division")) ||
    (held && (style === "front_runner" || style === "prominent"));
  if (against)
    parts.push(
      `against ${natural === "front_run" ? "a front-runner's" : "the horse's"} nature, which costs energy`,
    );

  if (parts.length === 0) return "Nothing about the course argues with that.";
  const text = parts.join("; ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}
