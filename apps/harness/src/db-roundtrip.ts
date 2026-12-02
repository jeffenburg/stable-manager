import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  createDb,
  type Db,
  rowsToWorld,
  schema,
  TABLE_ORDER,
  type WorldRows,
  worldToRows,
} from "@stable/db";
import { generateWorld, type World } from "@stable/sim";
import { eq } from "drizzle-orm";

/**
 * Generate a world, write it to Postgres in chunked multi-row inserts inside
 * one transaction, read it back, deep-compare with the original, then delete
 * it (one DELETE on world; everything cascades). Proves the persistence layer
 * end to end against the real database. Not part of `pnpm check`: CI has no
 * database.
 */

export interface RoundtripOptions {
  seed: string;
  url: string;
  chunkSize?: number;
}

export interface RoundtripReport {
  world_id: string;
  rows: Record<(typeof TABLE_ORDER)[number] | "world", number>;
  timings_ms: { generate: number; write: number; read: number; compare: number; delete: number };
  equal: boolean;
  first_difference: string | null;
  rows_left_after_delete: number;
}

const TABLES = {
  tracks: schema.track,
  courses: schema.course,
  stables: schema.stable,
  people: schema.person,
  horses: schema.horse,
  fixtures: schema.fixture,
  races: schema.race,
  entries: schema.entry,
} as const;

export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new RangeError("chunk size must be >= 1");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export async function dbRoundtrip(options: RoundtripOptions): Promise<RoundtripReport> {
  const chunkSize = options.chunkSize ?? 500;
  const { db, close } = createDb(options.url);
  try {
    const t0 = performance.now();
    const original = generateWorld(options.seed, { id: randomUUID() });
    const rows = worldToRows(original, {
      user_id: null,
      name: `harness roundtrip ${options.seed}`,
    });
    const t1 = performance.now();

    await writeWorld(db, rows, chunkSize);
    const t2 = performance.now();

    const back = await readWorld(db, original.id);
    const t3 = performance.now();

    const equal = isDeepStrictEqual(back, original);
    const first_difference = equal ? null : firstDifference(original, back);
    const t4 = performance.now();

    await db.delete(schema.world).where(eq(schema.world.id, original.id));
    const rows_left_after_delete = await countRows(db, original.id);
    const t5 = performance.now();

    const counts = {} as RoundtripReport["rows"];
    counts.world = 1;
    for (const table of TABLE_ORDER) counts[table] = rows[table].length;

    return {
      world_id: original.id,
      rows: counts,
      timings_ms: {
        generate: Math.round(t1 - t0),
        write: Math.round(t2 - t1),
        read: Math.round(t3 - t2),
        compare: Math.round(t4 - t3),
        delete: Math.round(t5 - t4),
      },
      equal,
      first_difference,
      rows_left_after_delete,
    };
  } finally {
    await close();
  }
}

/** One transaction, FK-safe table order, `chunkSize` rows per INSERT. */
export async function writeWorld(db: Db, rows: WorldRows, chunkSize: number): Promise<void> {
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
  });
}

export async function readWorld(db: Db, worldId: string): Promise<World> {
  const [worldRow] = await db.select().from(schema.world).where(eq(schema.world.id, worldId));
  if (!worldRow) throw new Error(`world ${worldId} not found`);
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
  });
}

async function countRows(db: Db, worldId: string): Promise<number> {
  let total = 0;
  const [w] = await db.select().from(schema.world).where(eq(schema.world.id, worldId));
  if (w) total += 1;
  for (const table of Object.values(TABLES)) {
    const found = await db.select({ id: table.id }).from(table).where(eq(table.world_id, worldId));
    total += found.length;
  }
  return total;
}

/** Dotted path to the first leaf that differs, for a readable failure. */
export function firstDifference(a: unknown, b: unknown, path = "world"): string {
  if (isDeepStrictEqual(a, b)) return "";
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return `${path}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const av = (a as Record<string, unknown>)[key];
    const bv = (b as Record<string, unknown>)[key];
    if (!isDeepStrictEqual(av, bv)) return firstDifference(av, bv, `${path}.${key}`);
  }
  return `${path}: differs`;
}
