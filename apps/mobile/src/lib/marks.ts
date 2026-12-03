import { daysBetween, type Horse, type MarkChange } from "@stable/sim";

/**
 * Reading a horse's mark history (DESIGN.md §7 "Handicapper") for the screens: the move
 * that followed a given run, and the latest move still worth an arrow.
 */

/** The flat mark's history, oldest first. */
export function markHistory(horse: Horse): readonly MarkChange[] {
  return horse.state.handicap_marks.find((m) => m.code === "flat")?.history ?? [];
}

/** The mark change the handicapper made on the back of this race, if any. */
export function markChangeAfter(horse: Horse, raceId: string): MarkChange | null {
  const history = markHistory(horse);
  for (let i = history.length - 1; i >= 0; i--) {
    const c = history[i] as MarkChange;
    if (c.race_id === raceId) return c;
  }
  return null;
}

/** The latest change within `days` of `today`, for a trend arrow; null when the mark is settled. */
export function recentMarkChange(horse: Horse, today: string, days = 30): MarkChange | null {
  const history = markHistory(horse);
  const last = history[history.length - 1];
  if (!last) return null;
  return daysBetween(last.date, today) <= days ? last : null;
}

/** How far the mark moved in its latest change: positive up, negative down, 0 for a first mark or none. */
export function markDelta(change: MarkChange | null): number {
  if (!change || change.from === null) return 0;
  return change.to - change.from;
}

/** "▲6", "▼2", "" for the arrow beside a mark. */
export function markArrow(change: MarkChange | null): string {
  const d = markDelta(change);
  if (d === 0) return "";
  return `${d > 0 ? "▲" : "▼"}${Math.abs(d)}`;
}
