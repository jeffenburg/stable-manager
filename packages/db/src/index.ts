// @stable/db — Drizzle schema, client factory and World <-> rows mappers.
// Server-side only: the mobile app never imports this package.
export { type CreateDbOptions, createDb, type Db } from "./client";
export {
  type CourseInsert,
  type EntryInsert,
  type FixtureInsert,
  type HorseInsert,
  type PersonInsert,
  type RaceInsert,
  rowsToWorld,
  type StableInsert,
  TABLE_ORDER,
  type TrackInsert,
  type WorldInsert,
  type WorldMeta,
  type WorldRows,
  type WorldRowsInput,
  worldToRows,
} from "./mapper";
export {
  chunk,
  countWorldRows,
  DEFAULT_CHUNK_SIZE,
  deleteWorld,
  loadWorld,
  saveWorld,
} from "./persist";
export * as schema from "./schema";
export { course, entry, fixture, horse, person, race, stable, track, world } from "./schema";
