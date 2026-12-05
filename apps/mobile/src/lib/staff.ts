import { type World, yardVoice } from "@stable/sim";

/**
 * Who does the assistant's job (DESIGN.md §14 "Who the assistant is", 5 Dec 2026): the
 * assistant trainer, or in a yard without one the head lad, standing in.
 */
export interface YardHand {
  /** "Lucy" */
  first: string;
  /** "Lucy Smith" */
  full: string;
  /** "assistant trainer" or "head lad" */
  role: string;
  standingIn: boolean;
}

export function yardHand(world: World): YardHand | null {
  const v = yardVoice(world);
  if (!v) return null;
  const standingIn = v.attributes.staff_role !== "assistant_trainer";
  return {
    first: v.first_name,
    full: `${v.first_name} ${v.last_name}`,
    role: standingIn ? "head lad" : "assistant trainer",
    standingIn,
  };
}

/** "Lucy Smith, head lad, standing in until you take on an assistant trainer" */
export function yardHandLine(hand: YardHand): string {
  return hand.standingIn
    ? `${hand.full}, head lad, standing in until you take on an assistant trainer`
    : `${hand.full}, assistant trainer`;
}
