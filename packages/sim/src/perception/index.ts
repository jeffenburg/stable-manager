// What the player sees. Everything here reads perceived attributes only.
export { pointEstimate } from "./estimate";
export {
  EFFORT,
  effortWords,
  LEARN,
  type Learned,
  learnFromRace,
  type PerceptionChange,
  type RaceObservation,
  raceNote,
  updateEstimate,
  updateWithReading,
} from "./learn";
export {
  MAKEUP,
  MAKEUP_LABEL,
  type MakeUp,
  type MakeUpRow,
  makeUp,
  makeUpLine,
} from "./makeup";
export { confidenceDots, type StaffOpinion, staffOpinion } from "./opinion";
export { impliedMark, PRESS, pressEstimate, SHAPE } from "./press";
export {
  describeGoing,
  describeTrip,
  horseTypeCode,
  TYPE_AW_MARGIN,
  TYPE_CODE_LABEL,
  TYPE_CODES,
  TYPE_UNKNOWN_TRIP_SD,
  type TypeCode,
} from "./type-code";
