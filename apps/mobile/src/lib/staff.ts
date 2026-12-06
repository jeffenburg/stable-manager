import {
  ageOf,
  MOOD_WORDS,
  moodOf,
  ourStaff,
  STAFF_ROLE_LABEL,
  type World,
  yardVoice,
} from "@stable/sim";
import { formatMoney } from "./format";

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

/** A row on the staff page (DESIGN.md §9 "The staff page, hiring…"; 5 Dec 2026). */
export interface StaffRow {
  id: string;
  name: string;
  /** "Assistant trainer, 41 · £3,400 a month · to Dec 2027" */
  subtitle: string;
  /** "steady 71" */
  morale: string;
}

export function staffRows(world: World): StaffRow[] {
  return ourStaff(world).map((p) => {
    const wage = p.contract ? `${formatMoney(p.contract.wage_per_month)} a month` : "no contract";
    const ends = p.contract ? ` · to ${formatMonthYear(p.contract.ends)}` : "";
    const morale = Math.round(p.morale);
    return {
      id: p.id,
      name: `${p.first_name} ${p.last_name}`,
      subtitle: `${STAFF_ROLE_LABEL[p.attributes.staff_role]}, ${ageOf(p, world.current_date)} · ${wage}${ends}`,
      morale: `${MOOD_WORDS[moodOf(morale)]} ${morale}`,
    };
  });
}

/** "Dec 2027" */
export function formatMonthYear(iso: string): string {
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${m[Number(iso.slice(5, 7)) - 1] ?? ""} ${iso.slice(0, 4)}`;
}

/** The wages an offer can be made at: 10% under the expectation, at it, 10% and 20% over. */
export function offerWages(expects: number): number[] {
  return [0.9, 1, 1.1, 1.2].map((k) => Math.round((expects * k) / 50) * 50);
}

/** "4.5" or "3–4.5": a band of stars in words, for accessibility and captions. */
export function starsWords(lo: number, hi: number): string {
  return lo === hi ? `${lo}` : `${lo}–${hi}`;
}
