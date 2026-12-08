import type { RaceLogRecord } from "@stable/sim";
import * as SQLite from "expo-sqlite";
import { type CareerRow, type CareerSummary, SAVE_CHUNK, splitBlob } from "../lib/saves";

/**
 * Local saves (DESIGN.md §15 "Local saves"): the SQLite half. One `career`
 * row per save with the World as JSON, and a `race_log` row per race run,
 * keyed by career and race, so the main blob stays the size of the world.
 * Nothing here is reachable from Vitest (expo-sqlite is native); the pure
 * half in `lib/saves.ts` is what the tests cover.
 */

const DB_NAME = "stable-manager.db";

/**
 * Bumped with the SQL below; `PRAGMA user_version` records what the file has. 2 (7 Dec 2026):
 * the World is kept in `career_chunk`, a million characters a row, not in `career.world`,
 * which a save well into its second year ran out of memory writing as one string.
 */
const DB_VERSION = 2;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS career (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  seed TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  current_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  horses INTEGER NOT NULL,
  balance INTEGER NOT NULL,
  world TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS career_chunk (
  career_id TEXT NOT NULL REFERENCES career(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (career_id, idx)
);
CREATE TABLE IF NOT EXISTS race_log (
  career_id TEXT NOT NULL REFERENCES career(id) ON DELETE CASCADE,
  race_id TEXT NOT NULL,
  log TEXT NOT NULL,
  PRIMARY KEY (career_id, race_id)
);
`;

let opening: Promise<SQLite.SQLiteDatabase> | null = null;

/** The one database handle, opened and migrated on first use. */
export function openSaves(): Promise<SQLite.SQLiteDatabase> {
  opening ??= open().catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

async function open(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  if ((row?.user_version ?? 0) < DB_VERSION) {
    await db.execAsync(`${SCHEMA_SQL}PRAGMA user_version = ${DB_VERSION};`);
  }
  return db;
}

const ROW_COLUMNS =
  "id, name, seed, schema_version, current_date, created_at, updated_at, horses, balance";

/** Every career, most recently played first, without the World blob. */
export async function listCareers(): Promise<CareerRow[]> {
  const db = await openSaves();
  return db.getAllAsync<CareerRow>(`SELECT ${ROW_COLUMNS} FROM career ORDER BY updated_at DESC`);
}

export async function insertCareer(row: CareerRow, blob: string): Promise<void> {
  const db = await openSaves();
  await db.runAsync(
    `INSERT INTO career (${ROW_COLUMNS}, world) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row.id,
    row.name,
    row.seed,
    row.schema_version,
    row.current_date,
    row.created_at,
    row.updated_at,
    row.horses,
    row.balance,
    "",
  );
  await db.withExclusiveTransactionAsync(async (txn) => writeChunks(txn, row.id, blob));
}

/** The World's JSON into `career_chunk`, replacing what was there, in pieces (7 Dec 2026). */
async function writeChunks(txn: SQLite.SQLiteDatabase, id: string, blob: string): Promise<void> {
  await txn.runAsync("DELETE FROM career_chunk WHERE career_id = ?", id);
  const parts = splitBlob(blob, SAVE_CHUNK);
  for (let i = 0; i < parts.length; i++) {
    await txn.runAsync(
      "INSERT INTO career_chunk (career_id, idx, data) VALUES (?, ?, ?)",
      id,
      i,
      parts[i] as string,
    );
  }
}

/**
 * Write the World and any race logs not yet stored, in one transaction.
 * `updatedAt` is the caller's clock; the sim never sees it.
 */
export async function saveCareer(
  id: string,
  summary: CareerSummary,
  blob: string,
  logs: readonly RaceLogRecord[],
  updatedAt: string,
  /** Races whose logs are archived (DESIGN.md §4): their rows are deleted with this save. */
  archived: readonly string[] = [],
): Promise<void> {
  const db = await openSaves();
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (let i = 0; i < archived.length; i += 500) {
      const chunk = archived.slice(i, i + 500);
      await txn.runAsync(
        `DELETE FROM race_log WHERE career_id = ? AND race_id IN (${chunk.map(() => "?").join(", ")})`,
        id,
        ...chunk,
      );
    }
    // The World in pieces; the old single column emptied (a save from before 7 Dec 2026 is
    // moved over on its first save).
    await txn.runAsync(
      "UPDATE career SET name = ?, current_date = ?, horses = ?, balance = ?, updated_at = ?, world = '' WHERE id = ?",
      summary.name,
      summary.current_date,
      summary.horses,
      summary.balance,
      updatedAt,
      id,
    );
    await writeChunks(txn, id, blob);
    for (const record of logs) {
      await txn.runAsync(
        "INSERT OR IGNORE INTO race_log (career_id, race_id, log) VALUES (?, ?, ?)",
        id,
        record.id,
        JSON.stringify(record.log),
      );
    }
  });
}

/**
 * The row and its World blob, or null when the id is unknown. The blob is read a piece at a
 * time, never as one string across to native code: from `career_chunk`, or, for a save from
 * before 7 Dec 2026, from `career.world` in slices of the same size.
 */
export async function readCareer(id: string): Promise<{ row: CareerRow; blob: string } | null> {
  const db = await openSaves();
  const found = await db.getFirstAsync<CareerRow & { world_length: number }>(
    `SELECT ${ROW_COLUMNS}, length(world) AS world_length FROM career WHERE id = ?`,
    id,
  );
  if (!found) return null;
  const { world_length, ...row } = found;
  const parts: string[] = [];
  if (world_length > 0) {
    for (let start = 1; start <= world_length; start += SAVE_CHUNK) {
      const piece = await db.getFirstAsync<{ piece: string }>(
        "SELECT substr(world, ?, ?) AS piece FROM career WHERE id = ?",
        start,
        SAVE_CHUNK,
        id,
      );
      parts.push(piece?.piece ?? "");
    }
  } else {
    const count = await db.getFirstAsync<{ n: number }>(
      "SELECT count(*) AS n FROM career_chunk WHERE career_id = ?",
      id,
    );
    for (let i = 0; i < (count?.n ?? 0); i++) {
      const piece = await db.getFirstAsync<{ data: string }>(
        "SELECT data FROM career_chunk WHERE career_id = ? AND idx = ?",
        id,
        i,
      );
      parts.push(piece?.data ?? "");
    }
  }
  return { row, blob: parts.join("") };
}

/** Race ids whose logs are already stored for a career. */
export async function savedRaceLogIds(careerId: string): Promise<Set<string>> {
  const db = await openSaves();
  const rows = await db.getAllAsync<{ race_id: string }>(
    "SELECT race_id FROM race_log WHERE career_id = ?",
    careerId,
  );
  return new Set(rows.map((r) => r.race_id));
}

/** One race log's JSON, or null when it was never stored. */
export async function readRaceLog(careerId: string, raceId: string): Promise<string | null> {
  const db = await openSaves();
  const row = await db.getFirstAsync<{ log: string }>(
    "SELECT log FROM race_log WHERE career_id = ? AND race_id = ?",
    careerId,
    raceId,
  );
  return row?.log ?? null;
}

/** Delete every career and, through the foreign key, all their race logs (the dev screen). */
export async function deleteAllCareers(): Promise<void> {
  const db = await openSaves();
  await db.runAsync("DELETE FROM race_log");
  await db.runAsync("DELETE FROM career_chunk");
  await db.runAsync("DELETE FROM career");
}

/** Delete a career and, through the foreign key, its race logs. */
export async function deleteCareer(id: string): Promise<void> {
  const db = await openSaves();
  await db.runAsync("DELETE FROM career WHERE id = ?", id);
}
