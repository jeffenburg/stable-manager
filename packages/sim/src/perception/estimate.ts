import type { PerceivedAttributes, TrueAttributes } from "../schema";

/**
 * A perceived block collapsed to its means, in the shape the rating arithmetic
 * reads. This is what an AI stable (or the race finder) "thinks" a horse is:
 * the same formulas as the engine, fed with beliefs instead of truth. The
 * uncertainty (sd) is deliberately dropped here; callers that want it read the
 * perceived block directly.
 */
const ESTIMATES = new WeakMap<PerceivedAttributes, TrueAttributes>();

export function pointEstimate(p: PerceivedAttributes): TrueAttributes {
  const hit = ESTIMATES.get(p);
  if (hit) return hit;
  const estimate = computeEstimate(p);
  ESTIMATES.set(p, estimate);
  return estimate;
}

function computeEstimate(p: PerceivedAttributes): TrueAttributes {
  const curves = Object.entries(p.development_curve) as Array<
    [TrueAttributes["development_curve"], number]
  >;
  curves.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    quirks: p.quirks ?? [],
    speed: clampAttr(p.speed.mean),
    stamina: clampAttr(p.stamina.mean),
    acceleration: clampAttr(p.acceleration.mean),
    cruising: clampAttr(p.cruising.mean),
    gate: clampAttr(p.gate.mean),
    balance: clampAttr(p.balance.mean),
    temperament: clampAttr(p.temperament.mean),
    courage: clampAttr(p.courage.mean),
    soundness: clampAttr(p.soundness.mean),
    constitution: clampAttr(p.constitution.mean),
    trainability: clampAttr(p.trainability.mean),
    optimal_trip: Math.min(40, Math.max(4, p.optimal_trip.mean)),
    trip_tolerance: clampAttr(p.trip_tolerance.mean),
    going_pref: Math.min(7, Math.max(1, p.going_pref.mean)),
    going_tolerance: clampAttr(p.going_tolerance.mean),
    surface_pref: {
      turf: unit(p.surface_pref.turf.mean),
      aw: unit(p.surface_pref.aw.mean),
      dirt: unit(p.surface_pref.dirt.mean),
    },
    handedness_pref: Math.min(1, Math.max(-1, p.handedness_pref.mean)),
    potential: clampAttr(p.potential.mean),
    development_curve: curves[0]?.[0] ?? "normal",
  };
}

function clampAttr(x: number): number {
  return Math.min(100, Math.max(1, x));
}

function unit(x: number): number {
  return Math.min(1, Math.max(0, x));
}
