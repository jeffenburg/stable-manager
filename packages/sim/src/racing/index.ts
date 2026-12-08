// Racing rules that read the public record: eligibility, weights, entries and
// declarations, and the engine itself.

export {
  ABANDON,
  ABANDON_WORDS,
  type AbandonedEvent,
  type AbandonReason,
  abandonFixtures,
  abandonReason,
} from "./abandon";
export {
  acceptChance,
  answerBookings,
  askJockey,
  BOOKING,
  type Likelihood,
  likelihoodOf,
  officeBookings,
  type RiderOption,
  riderOptions,
  ridesOnHorse,
  standingOf,
} from "./booking";
export {
  type AuctionResult,
  claimRisk,
  clearOrders,
  lodgeOrder,
  type OrderResult,
  orderBlocked,
  orderOn,
  ordersFor,
  SELLER,
  sellerAuction,
  withdrawOrder,
} from "./claims";
export {
  type CommentaryLine,
  commentaryMarks,
  formatLengths,
  marksPassed,
  orderAt,
  type RunnerPosition,
  raceCommentary,
  runnerStatus,
  segmentCommentary,
  trainerAside,
} from "./commentary";
export { courseCharacterWords, drawBiasFor, effectiveStiffness } from "./course";
export { debriefFor, ownerLine } from "./debrief";
export {
  earningsByHorse,
  earningsBySeason,
  horseEarnings,
  runPrize,
  type SeasonEarnings,
  yardEarnings,
} from "./earnings";
export {
  type Eligibility,
  type EligibilityContext,
  eligibilityContext,
  isEligible,
  patternWinnerIds,
  plannedFor,
} from "./eligibility";
export {
  ENGINE,
  errorFactor,
  LENGTH_F,
  parSpeed,
  type RideErrors,
  rideFacts,
  rideLb,
  rollRideErrors,
  simulateRace,
} from "./engine";
export {
  activeEntries,
  ballotOut,
  closeEntries,
  type DayEvent,
  declareRunners,
  ENTRIES,
  type EnterResult,
  enterHorse,
  entriesOpenAt,
  entryFee,
  setupFromEntries,
  type WithdrawResult,
  withdrawEntry,
} from "./entries";
export { type FieldOptions, flatMark, syntheticField, typicalFieldSize } from "./field";
export {
  FOLLOWING,
  type Follow,
  type FollowingRow,
  type FollowOffer,
  follow,
  followedDeclared,
  followedRan,
  followingOf,
  followingRows,
  followOffers,
  isFollowed,
  setFollowNote,
  unfollow,
} from "./following";
export { forecastGoing, type GoingStep } from "./going";
export {
  HANDICAPPER,
  handicapperDay,
  isAssessmentDay,
  lbPerLength,
  type MarksEvent,
  performanceEstimate,
  reassessMarks,
  relativeDelta,
} from "./handicapper";
export {
  hasPlayerRunner,
  type InstructionPatch,
  type Orders,
  pendingRaces,
  rideReading,
  setInstructions,
  setUsualOrders,
  startRace,
  suggestOrders,
} from "./instructions";
export { followedJockeyNews, jockeysTable, rideText, toggleFollowJockey } from "./jockey-news";
export {
  activeJockeys,
  claimForWins,
  JOCKEYS,
  type JockeyRecord,
  jockeyRecord,
  jockeyRecords,
  jockeyStars,
  jockeysNewYear,
  jockeyWeek,
  overallStars,
  type StarredAttribute,
  starsFor,
  unavailableOn,
} from "./jockeys";
export {
  type BuyResult,
  buyHorse,
  claimAfterRace,
  type HorseRow,
  horsesTable,
  isMarketDay,
  MARKET,
  type MarketEvent,
  marketWeek,
  purchase,
  type TrainerRow,
  trainersTable,
  yardMedianMark,
} from "./market";
export {
  inbox,
  markAllRead,
  markMessageRead,
  nextMessageId,
  unreadCount,
  yardVoice,
} from "./messages";
export {
  MOMENT,
  type Moment,
  type MomentReason,
  type MomentTier,
  momentFor,
  TIER_WORDS,
} from "./moment";
export {
  applyResultMorale,
  MOOD_WORDS,
  MORALE,
  type Mood,
  moodLine,
  moodOf,
  moraleWeek,
  shiftMorale,
  yardMood,
} from "./morale";
export {
  favouriteOf,
  formatOdds,
  LADDER,
  ladderPrice,
  type MarketRunner,
  marketFor,
  marketRatings,
  ODDS,
  oddsWords,
  type Price,
} from "./odds";
export {
  ACCEPT_OFFER,
  acceptCounter,
  answerOffers,
  boughtToKeep,
  counterOf,
  makeOffer,
  OFFERS,
  type OfferResult,
  offerBlocked,
  offerGuide,
  ownerPrice,
  POST_SALE,
  postSaleUntil,
} from "./offers";
export { phraseFor } from "./phrases";
export {
  FIT,
  perceivedMark,
  type RaceFit,
  raceFit,
  raceStandard,
  standardQuantile,
} from "./placing";
export { QUIRK, quirkEffects, ridersOrders } from "./quirks";
export {
  abilityAtTrip,
  effectiveRating,
  goingFactor,
  RATING,
  type RatingBreakdown,
  type RatingInput,
  surfaceFamily,
  tripFactor,
} from "./rating";
export {
  applyResultReputation,
  REPUTATION,
  reputationWeek,
  valueGrowth,
  winReputation,
} from "./reputation";
export {
  fatigueFor,
  formFor,
  freshnessCostOf,
  observedStyle,
  type RacePendingEvent,
  type RaceRunEvent,
  RESULT,
  type RunRaceResult,
  runRace,
} from "./results";
export {
  acceptRetainerCounter,
  type Call,
  monthsLeft,
  type OfferAnswer,
  offerRetainer,
  RETAINER,
  releaseRetainer,
  retainedBy,
  retainerBand,
  retainerOptions,
  retainersOf,
} from "./retainers";
export {
  listForSale,
  playerSales,
  SELLING,
  type SellResult,
  saleChance,
  saleWords,
  withdrawListing,
} from "./selling";
export {
  applyStewards,
  fineFor,
  isBanned,
  nonTrierFlag,
  STEWARDS,
  seasonOf,
  troubleCount,
} from "./stewards";
export { JSTEWARDS, rebookUnavailable, ridersAfterRace } from "./suspensions";
export {
  allotWeights,
  baseWeight,
  claimsApply,
  formatWeight,
  markFor,
  penaltyFor,
  WEIGHTS,
  type WeightInput,
  weightForAge,
} from "./weights";
