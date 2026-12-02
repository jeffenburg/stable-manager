import type { Fixture, Track } from "../schema";

/**
 * Going for a fixture from the track's going model and the fixture's weather
 * (DESIGN.md §4 "going"): the forecast at entry time and, until a weather
 * model exists, the official going announced at declaration. Deterministic,
 * no random draw: the weather already carries the randomness.
 */
export type GoingStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Index change per mm of rain above the average week, on a track that drains nothing. */
const RAIN_PER_MM = 0.25;
const AVERAGE_RAIN_MM = 1.5;

export function forecastGoing(track: Track, fixture: Fixture): GoingStep {
  const { typical_going, drainage } = track.going_model;
  const g =
    typical_going + (fixture.weather.rainfall_mm - AVERAGE_RAIN_MM) * RAIN_PER_MM * (1 - drainage);
  return Math.max(1, Math.min(7, Math.round(g))) as GoingStep;
}
