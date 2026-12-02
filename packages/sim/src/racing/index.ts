// Racing rules that read the public record: eligibility now, weights and
// balloting with Phase 2, the engine itself in Phase 1.
export { courseCharacterWords, drawBiasFor, effectiveStiffness } from "./course";
export { type Eligibility, type EligibilityContext, isEligible } from "./eligibility";
export { ENGINE, LENGTH_F, parSpeed, simulateRace } from "./engine";
export { ALLOWANCES, allotWeight, type FieldOptions, syntheticField } from "./field";
export { phraseFor } from "./phrases";
export {
  abilityAtTrip,
  effectiveRating,
  goingFactor,
  RATING,
  type RatingBreakdown,
  surfaceFamily,
  tripFactor,
} from "./rating";
