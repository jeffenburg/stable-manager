import {
  type RaceLog,
  RaceLogSchema,
  repairSaved,
  SCHEMA_VERSION,
  upgradeWorld,
  type World,
  WorldSchema,
} from "@stable/sim";
import { formatDayMonth } from "./format";

/**
 * Local saves (DESIGN.md §15 "Local saves"): the pure half. Serialising a
 * World for the career table, reading one back through the sim's own Zod
 * schema, the summary columns the Careers screen lists, and the words for
 * "last played". The SQLite I/O is in `db/careers.ts`.
 */

/** One row of the career table, without the World blob. */
export interface CareerRow {
  id: string;
  /** The stable name the player chose. */
  name: string;
  seed: string;
  /** The sim schema version the World was written with. */
  schema_version: number;
  /** In-game date. */
  current_date: string;
  /** Real-time ISO timestamps. */
  created_at: string;
  updated_at: string;
  /** Horses in the player's yard. */
  horses: number;
  /** The player's balance. */
  balance: number;
}

/** The columns a save refreshes from the World each time. */
export interface CareerSummary {
  name: string;
  current_date: string;
  horses: number;
  balance: number;
}

export function careerSummary(world: World): CareerSummary {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  return {
    name: stable?.name ?? "Unnamed stable",
    current_date: world.current_date,
    horses: world.horses.filter((h) => h.stable_id === world.player_stable_id).length,
    balance: stable?.balance ?? 0,
  };
}

/**
 * The World as JSON in its Zod shape, with the race logs left out: they live
 * in their own table and are loaded on demand for replays.
 */
export function serialiseWorld(world: World): string {
  return JSON.stringify({ ...world, race_logs: [] });
}

export type LoadOutcome =
  | { ok: true; world: World }
  | { ok: false; reason: "version" | "parse"; detail: string };

/**
 * Loading is `repairSaved` (values an earlier build wrote wrongly), `WorldSchema.parse`, then
 * `upgradeWorld` for a save built before the current
 * ratings scale (DESIGN.md §15; 4 Dec 2026). Never throws.
 */
export function deserialiseWorld(blob: string, schemaVersion: number): LoadOutcome {
  if (schemaVersion !== SCHEMA_VERSION) {
    return {
      ok: false,
      reason: "version",
      detail: `saved with schema version ${schemaVersion}; this build reads ${SCHEMA_VERSION}`,
    };
  }
  let json: unknown;
  try {
    json = JSON.parse(blob);
  } catch (e) {
    return { ok: false, reason: "parse", detail: e instanceof Error ? e.message : String(e) };
  }
  const parsed = WorldSchema.safeParse(repairSaved(json));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first ? `${first.path.join(".")}: ${first.message}` : "unknown issue";
    return { ok: false, reason: "parse", detail: where };
  }
  return { ok: true, world: upgradeWorld(parsed.data) };
}

/** A stored race log back into the sim's shape; null when it does not parse. */
export function deserialiseRaceLog(json: string): RaceLog | null {
  try {
    const parsed = RaceLogSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The player's stable renamed, for the name chosen on New career. */
export function withStableName(world: World, name: string): World {
  const trimmed = name.trim();
  if (!trimmed || !world.player_stable_id) return world;
  return {
    ...world,
    stables: world.stables.map((s) =>
      s.id === world.player_stable_id ? { ...s, name: trimmed } : s,
    ),
  };
}

/** A six-digit seed from a 0–1 draw: short enough to read out and retype. */
export function randomSeed(rand: number): string {
  const n = Math.floor(Math.min(Math.max(rand, 0), 0.999999) * 900000) + 100000;
  return String(n);
}

/** A career id from the clock and a 0–1 draw. App-side only; never in the sim. */
export function newCareerId(nowMs: number, rand: number): string {
  const time = Math.floor(nowMs).toString(36);
  const salt = Math.floor(rand * 36 ** 4)
    .toString(36)
    .padStart(4, "0");
  return `career_${time}${salt}`;
}

/** "Just now", "5 min ago", "3 h ago", "Yesterday", "4 days ago", then the date. */
export function lastPlayedWords(updatedAt: string, now: string): string {
  const diff = Date.parse(now) - Date.parse(updatedAt);
  if (!Number.isFinite(diff)) return "";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 2) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return formatDayMonth(updatedAt.slice(0, 10));
}

/** The caption under a career: "Tue 12 May · 2 horses · £41,250". */
export function careerCaption(
  row: CareerRow,
  formatDate: (iso: string) => string,
  formatMoney: (n: number) => string,
): string {
  const horses = `${row.horses} ${row.horses === 1 ? "horse" : "horses"}`;
  return `${formatDate(row.current_date)} · ${horses} · ${formatMoney(row.balance)}`;
}

/**
 * The World's JSON is stored in pieces of this many characters (7 Dec 2026): a career well into
 * its second year serialised to 70 MB and more, and handing that to SQLite as one string ran the
 * phone's Java heap out of memory ("[save] failed: native call failed: java.lang.OutOfMemoryError").
 */
export const SAVE_CHUNK = 1_000_000;

/** The blob in pieces of at most `size` characters, never splitting a surrogate pair. */
export function splitBlob(blob: string, size: number = SAVE_CHUNK): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < blob.length) {
    let end = Math.min(blob.length, i + size);
    // A high surrogate at the cut keeps its low half with it.
    const last = blob.charCodeAt(end - 1);
    if (end < blob.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
    out.push(blob.slice(i, end));
    i = end;
  }
  return out;
}
