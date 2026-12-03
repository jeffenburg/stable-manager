// Drizzle schema for the Phase 0 subset (DESIGN.md §16). Every table except
// `world` is world-scoped: composite (world_id, id) keys and ON DELETE CASCADE
// from world, so a save is one row to delete. See common.ts for conventions.
export { horse } from "./horse";
export { transaction } from "./money";
export { person } from "./person";
export { entry, fixture, message, race, raceLog, run } from "./racing";
export { stable } from "./stable";
export { course, track } from "./track";
export { world } from "./world";
