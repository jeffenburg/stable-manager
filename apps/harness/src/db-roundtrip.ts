import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  countWorldRows,
  createDb,
  deleteWorld,
  loadWorld,
  saveWorld,
  TABLE_ORDER,
  worldToRows,
} from "@stable/db";
import { generateWorld } from "@stable/sim";

/**
 * Generate a world, write it to Postgres with the shared saveWorld (chunked
 * multi-row inserts, one transaction), read it back with loadWorld,
 * deep-compare with the original, then delete it (one DELETE on world;
 * everything cascades). Proves the persistence layer end to end against the
 * real database. Not part of `pnpm check`: CI has no database.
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

export async function dbRoundtrip(options: RoundtripOptions): Promise<RoundtripReport> {
  const { db, close } = createDb(options.url);
  try {
    const t0 = performance.now();
    const original = generateWorld(options.seed, { id: randomUUID() });
    const rows = worldToRows(original, {
      user_id: null,
      name: `harness roundtrip ${options.seed}`,
    });
    const t1 = performance.now();

    await saveWorld(db, rows, options.chunkSize);
    const t2 = performance.now();

    const back = await loadWorld(db, original.id);
    const t3 = performance.now();

    const equal = isDeepStrictEqual(back, original);
    const first_difference = equal ? null : firstDifference(original, back);
    const t4 = performance.now();

    await deleteWorld(db, original.id);
    const rows_left_after_delete = await countWorldRows(db, original.id);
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
