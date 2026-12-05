import type { Estimate, Horse, PerceivedAttributes, RunningStyle } from "@stable/sim";

/**
 * Perceived-attribute presentation. Everything here reads
 * `horse.perceived_attributes`; the hidden attributes never reach the app.
 */

export interface AttributeRow {
  key: keyof PerceivedAttributes;
  label: string;
  estimate: Estimate;
}

/** The ten attributes of the profile table, in the mockup's order (left column then right). */
export function attributeRows(p: PerceivedAttributes): AttributeRow[] {
  return [
    { key: "speed", label: "Speed", estimate: p.speed },
    { key: "acceleration", label: "Acceleration", estimate: p.acceleration },
    { key: "cruising", label: "Cruising", estimate: p.cruising },
    { key: "stamina", label: "Stamina", estimate: p.stamina },
    { key: "constitution", label: "Constitution", estimate: p.constitution },
    { key: "gate", label: "Stalls", estimate: p.gate },
    { key: "soundness", label: "Soundness", estimate: p.soundness },
    { key: "courage", label: "Courage", estimate: p.courage },
    { key: "balance", label: "Balance", estimate: p.balance },
    { key: "temperament", label: "Temperament", estimate: p.temperament },
  ];
}

/** "64–78": one standard deviation either side, clamped to the 1–100 scale. */
export function rangeText(e: Estimate): string {
  const lo = Math.max(1, Math.round(e.mean - e.sd));
  const hi = Math.min(100, Math.round(e.mean + e.sd));
  return `${lo}–${hi}`;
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
