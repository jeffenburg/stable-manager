// @stable/sim — pure game logic. Everything here must be deterministic:
// no I/O, no Date.now(), no Math.random(). See CLAUDE.md.
export * from "./content";
export * from "./generate";
export * from "./money";
export * from "./paper";
export * from "./perception";
export * from "./policy";
export * from "./racing";
export * from "./rng";
export * from "./schema";
export * from "./season";
export * from "./staff";
export * from "./start";
export * from "./tick";
export * from "./time/date";
export * from "./training";
export { ECONOMY_VERSION, RATING_SCALE, repairSaved, rescaleMark, upgradeWorld } from "./upgrade";
