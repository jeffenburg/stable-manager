import type { MoreInstructions, Quirk } from "@stable/sim";

/**
 * More instructions and quirks in words (DESIGN.md §7 "More instructions"; 5 Dec 2026). Pure.
 */

export const QUIRK_LABEL: Record<Quirk, string> = {
  keen: "Keen",
  idles: "Idles in front",
  hates_kickback: "Hates kickback",
  needs_pace: "Needs a pace",
  dominates: "Likes to dominate",
  lazy: "Lazy",
  hangs_left: "Hangs left",
  hangs_right: "Hangs right",
  slow_to_stride: "Slow to find stride",
};

/** "Keen, idles in front", or a plain word when none are known. */
export function quirkWords(quirks: readonly Quirk[]): string {
  if (quirks.length === 0) return "None known";
  const words = quirks.map((q) => QUIRK_LABEL[q]);
  return words.map((w, i) => (i === 0 ? w : w.toLowerCase())).join(", ");
}

type Row<K extends keyof MoreInstructions> = {
  key: K;
  label: string;
  options: ReadonlyArray<readonly [MoreInstructions[K], string]>;
};

/** The choice rows of More instructions, in the order the panel shows them. */
export const MORE_ROWS: [Row<"move">, Row<"no_pace">, Row<"cover">, Row<"ground">, Row<"boxed">] = [
  {
    key: "move",
    label: "The move",
    options: [
      ["normal", "Normal, 2f"],
      ["early", "Kick early, 3f"],
      ["late", "Late, 1f"],
      ["gap", "Wait for a gap"],
    ],
  },
  {
    key: "no_pace",
    label: "If there's no pace",
    options: [
      ["sit", "Sit and wait"],
      ["make", "Make it"],
    ],
  },
  {
    key: "cover",
    label: "Cover",
    options: [
      ["any", "As it comes"],
      ["get", "Get cover"],
      ["clear", "Keep clear"],
    ],
  },
  {
    key: "ground",
    label: "Ground",
    options: [
      ["any", "As it comes"],
      ["rail", "Stick to the rail"],
      ["wide", "Wide, better ground"],
    ],
  },
  {
    key: "boxed",
    label: "If boxed in",
    options: [
      ["wait", "Wait for a gap"],
      ["switch", "Switch out"],
    ],
  },
];

/** How many of the more instructions differ from plain orders, for the collapsed header. */
export function moreCount(m: MoreInstructions): number {
  return (
    (m.move !== "normal" ? 1 : 0) +
    (m.no_pace !== "sit" ? 1 : 0) +
    (m.cover !== "any" ? 1 : 0) +
    (m.ground !== "any" ? 1 : 0) +
    (m.boxed !== "wait" ? 1 : 0) +
    (m.hold_front ? 1 : 0) +
    (m.education ? 1 : 0)
  );
}

/** "Hold up · get cover, don't hit the front too soon", or "None set". */
export function usualWords(horse: {
  state: { usual?: { instructions: string | null; effort: string; more: MoreInstructions | null } };
}): string {
  const u = horse.state.usual;
  if (!u) return "None set: each race starts from the horse's own style";
  const tactic: Record<string, string> = {
    make_all: "Make all",
    front_run: "Lead",
    prominent: "Prominent",
    mid_division: "Midfield",
    hold_up: "Hold up",
    ride_for_luck: "Ride for luck",
  };
  const parts = [u.instructions ? (tactic[u.instructions] ?? u.instructions) : "Own style"];
  if (u.effort === "all_out") parts.push("all out");
  if (u.effort === "look_after") parts.push("look after");
  const m = u.more;
  if (m) {
    if (m.cover === "get") parts.push("get cover");
    if (m.cover === "clear") parts.push("keep clear");
    if (m.hold_front) parts.push("don't hit the front too soon");
    if (m.no_pace === "make") parts.push("make it if no pace");
    if (m.move === "early") parts.push("kick early");
    if (m.move === "late") parts.push("late run");
    if (m.move === "gap") parts.push("wait for a gap");
    if (m.education) parts.push("education ride");
    if (m.boxed === "switch") parts.push("switch out if boxed in");
    if (m.ground === "wide") parts.push("wide for better ground");
    if (m.ground === "rail") parts.push("stick to the rail");
  }
  return parts.join(" · ");
}
