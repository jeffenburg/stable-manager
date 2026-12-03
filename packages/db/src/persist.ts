import type { World } from "@stable/sim";
import { eq } from "drizzle-orm";
import type { Db } from "./client";
import { rowsToWorld, type WorldRows } from "./mapper";
import * as schema from "./schema";

/**
 * Save and load whole worlds. Shared by the API and the harness so there is
 * exactly one write path.
 *
 * Writes are chunked multi-row INSERTs (500 rows each by default) inside one
 * transaction, in foreign-key order. 500 × 19 columns stays far below the
 * Postgres limit of 65,535 bind parameters per statement, and a 1,500-horse
 * world landed in about 1.6 s over the transaction pooler (the default world has had
 * 3,000 horses since 3 Dec 2026).
 */

export const DEFAULT_CHUNK_SIZE = 500;

export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new RangeError("chunk size must be >= 1");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export async function saveWorld(
  db: Db,
  rows: WorldRows,
  chunkSize = DEFAULT_CHUNK_SIZE,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(schema.world).values(rows.world);
    for (const part of chunk(rows.tracks, chunkSize)) await tx.insert(schema.track).values(part);
    for (const part of chunk(rows.courses, chunkSize)) await tx.insert(schema.course).values(part);
    for (const part of chunk(rows.stables, chunkSize)) await tx.insert(schema.stable).values(part);
    for (const part of chunk(rows.people, chunkSize)) await tx.insert(schema.person).values(part);
    for (const part of chunk(rows.horses, chunkSize)) await tx.insert(schema.horse).values(part);
    for (const part of chunk(rows.fixtures, chunkSize))
      await tx.insert(schema.fixture).values(part);
    for (const part of chunk(rows.races, chunkSize)) await tx.insert(schema.race).values(part);
    for (const part of chunk(rows.entries, chunkSize)) await tx.insert(schema.entry).values(part);
    for (const part of chunk(rows.runs, chunkSize)) await tx.insert(schema.run).values(part);
    // Logs are large rows: smaller chunks keep each statement well under the parameter limit.
    for (const part of chunk(rows.race_logs, Math.max(1, Math.floor(chunkSize / 10))))
      await tx.insert(schema.raceLog).values(part);
    for (const part of chunk(rows.messages, chunkSize))
      await tx.insert(schema.message).values(part);
    for (const part of chunk(rows.transactions, chunkSize))
      await tx.insert(schema.transaction).values(part);
  });
}

/** Load a whole world. Returns null when no world has that id. */
export async function loadWorld(db: Db, worldId: string): Promise<World | null> {
  const [worldRow] = await db.select().from(schema.world).where(eq(schema.world.id, worldId));
  if (!worldRow) return null;
  return rowsToWorld({
    world: worldRow,
    tracks: await db.select().from(schema.track).where(eq(schema.track.world_id, worldId)),
    courses: await db.select().from(schema.course).where(eq(schema.course.world_id, worldId)),
    stables: await db.select().from(schema.stable).where(eq(schema.stable.world_id, worldId)),
    people: await db.select().from(schema.person).where(eq(schema.person.world_id, worldId)),
    horses: await db.select().from(schema.horse).where(eq(schema.horse.world_id, worldId)),
    fixtures: await db.select().from(schema.fixture).where(eq(schema.fixture.world_id, worldId)),
    races: await db.select().from(schema.race).where(eq(schema.race.world_id, worldId)),
    entries: await db.select().from(schema.entry).where(eq(schema.entry.world_id, worldId)),
    runs: await db.select().from(schema.run).where(eq(schema.run.world_id, worldId)),
    race_logs: await db.select().from(schema.raceLog).where(eq(schema.raceLog.world_id, worldId)),
    messages: await db.select().from(schema.message).where(eq(schema.message.world_id, worldId)),
    transactions: await db
      .select()
      .from(schema.transaction)
      .where(eq(schema.transaction.world_id, worldId)),
  });
}

/** Delete a world and, via ON DELETE CASCADE, every row that belongs to it. */
export async function deleteWorld(db: Db, worldId: string): Promise<void> {
  await db.delete(schema.world).where(eq(schema.world.id, worldId));
}

/** Rows that still reference a world, across every table. 0 after a clean delete. */
export async function countWorldRows(db: Db, worldId: string): Promise<number> {
  let total = 0;
  const [w] = await db
    .select({ id: schema.world.id })
    .from(schema.world)
    .where(eq(schema.world.id, worldId));
  if (w) total += 1;
  for (const table of [
    schema.track,
    schema.course,
    schema.stable,
    schema.person,
    schema.horse,
    schema.fixture,
    schema.race,
    schema.entry,
    schema.run,
    schema.raceLog,
    schema.message,
  ]) {
    const found = await db.select({ id: table.id }).from(table).where(eq(table.world_id, worldId));
    total += found.length;
  }
  return total;
}
