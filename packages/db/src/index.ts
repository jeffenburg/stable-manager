// @stable/db — Drizzle schema, client factory and World <-> rows mappers.
// Server-side only: the mobile app never imports this package.
export { type CreateDbOptions, createDb, type Db } from "./client";
export * as schema from "./schema";
export { course, entry, fixture, horse, person, race, stable, track, world } from "./schema";
