import type { PerceivedAttributes } from "../schema";

/**
 * The short type code shown in the Yard (DESIGN-NOTES.md "Rules"). It is
 * read from *perceived* attributes only, never from the archetype: the
 * player sees what their staff believe, and a horse they know nothing about
 * is "?" until work mornings or racing narrow the trip estimate.
 */

export const TYPE_CODES = ["SP", "SM", "M", "MD", "ST", "AW", "?"] as const;
export type TypeCode = (typeof TYPE_CODES)[number];

export const TYPE_CODE_LABEL: Record<TypeCode, string> = {
  SP: "Sprinter",
  SM: "Sprinter-miler",
  M: "Miler",
  MD: "Middle-distance",
  ST: "Stayer",
  AW: "All-weather",
  "?": "Unknown",
};

/** Perceived trip sd (furlongs) at or above which the type is unknown. */
export const TYPE_UNKNOWN_TRIP_SD = 1.3;

/** Perceived all-weather edge over turf (0–1) that marks an AW specialist. */
export const TYPE_AW_MARGIN = 0.2;

export function horseTypeCode(p: PerceivedAttributes): TypeCode {
  if (p.optimal_trip.sd >= TYPE_UNKNOWN_TRIP_SD) return "?";
  const awEdge = p.surface_pref.aw.mean - p.surface_pref.turf.mean;
  if (awEdge >= TYPE_AW_MARGIN && p.surface_pref.aw.sd < 0.2) return "AW";
  const trip = p.optimal_trip.mean;
  if (trip < 6.5) return "SP";
  if (trip < 7.75) return "SM";
  if (trip < 9.5) return "M";
  if (trip < 13) return "MD";
  return "ST";
}

/** "6f – 7f": the perceived trip as a range the player can read. */
export function describeTrip(p: PerceivedAttributes): string {
  if (p.optimal_trip.sd >= TYPE_UNKNOWN_TRIP_SD) return "Unknown";
  const lo = Math.max(5, Math.round(p.optimal_trip.mean - p.optimal_trip.sd));
  const hi = Math.min(20, Math.round(p.optimal_trip.mean + p.optimal_trip.sd));
  return lo === hi ? furlongs(lo) : `${furlongs(lo)} – ${furlongs(hi)}`;
}

/** "Good or faster", "Soft or slower", "Any", "Unknown" from the perceived going preference. */
export function describeGoing(p: PerceivedAttributes): string {
  if (p.going_pref.sd >= 1.2) return "Unknown";
  if (p.going_tolerance.mean >= 65) return "Any";
  const g = p.going_pref.mean;
  if (g <= 3) return "Good or faster";
  if (g >= 5) return "Soft or slower";
  return "Good";
}

/** 5 → "5f", 8 → "1m", 10 → "1m2f". */
export function furlongWords(f: number): string {
  return furlongs(f);
}

function furlongs(f: number): string {
  const miles = Math.floor(f / 8);
  const rest = f - miles * 8;
  if (miles === 0) return `${rest}f`;
  return rest === 0 ? `${miles}m` : `${miles}m${rest}f`;
}
