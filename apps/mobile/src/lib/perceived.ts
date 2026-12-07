import { type Horse, makeUp, type PerceivedAttributes, type RunningStyle } from "@stable/sim";

/**
 * Perceived-attribute presentation. Everything here reads
 * `horse.perceived_attributes`; the hidden attributes never reach the app.
 */

/** One running attribute's make-up bar (−1 to 1 against the horse's own level), null when unknown. */
export function makeUpOf(
  p: PerceivedAttributes,
  key: "speed" | "acceleration" | "cruising" | "stamina",
): number | null {
  return makeUp(p).running.find((r) => r.key === key)?.value ?? null;
}

/** "Turf · AW": surfaces the staff think the horse handles (perceived mean ≥ 0.6). */
export function describeSurfaces(p: PerceivedAttributes): string {
  const names: Array<[string, number]> = [
    ["Turf", p.surface_pref.turf.mean],
    ["AW", p.surface_pref.aw.mean],
  ];
  const liked = names.filter(([, v]) => v >= 0.6).map(([n]) => n);
  if (liked.length > 0) return liked.join(" · ");
  const best = names.sort((a, b) => b[1] - a[1])[0];
  return best ? `${best[0]}?` : "Unknown";
}

export const STYLE_LABEL: Record<RunningStyle, string> = {
  front_runner: "Front-runner",
  prominent: "Prominent",
  mid_division: "Mid-division",
  hold_up: "Hold-up",
  unknown: "Unknown",
};

export const STATUS_LABEL: Record<Horse["status"], string> = {
  in_training: "In training",
  injured: "Injured",
  retired: "Retired",
  for_sale: "For sale",
  yearling: "Yearling",
};
