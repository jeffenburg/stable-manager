import { uuid } from "drizzle-orm/pg-core";
import { world } from "./world";

/**
 * Conventions for every world-scoped table (DESIGN.md §15 "Save model"):
 *
 * - `world_id` references `world.id` with ON DELETE CASCADE, so deleting the
 *   world row deletes the whole save.
 * - The sim's own string ids ("horse_0001") are unique only within a world, so
 *   child tables use a composite primary key (world_id, id) and composite
 *   foreign keys between siblings.
 * - Enumerations are `text` columns typed with `$type<>()` against the
 *   @stable/sim types rather than Postgres enums, so tuning-time changes to an
 *   enum never need a migration.
 * - Nested objects the engine reads as a block (attributes, state, perception,
 *   conditions, weather) are `jsonb` typed with `$type<>()`. Anything queried,
 *   sorted or joined is a real column.
 * - Non-integer numbers are `double precision` so JavaScript numbers round-trip
 *   exactly; integers that are always integers are `integer`.
 */
export const worldId = () =>
  uuid("world_id")
    .notNull()
    .references(() => world.id, { onDelete: "cascade" });
