import { createRng, generateWorld, type World, WorldSchema } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { rowsToWorld, TABLE_ORDER, type WorldRows, worldToRows } from "./mapper";

const WORLD_ID = "00000000-0000-4000-8000-000000000042";
const original = generateWorld("42", { id: WORLD_ID });

/** What Postgres does to a row on the way in and out of jsonb/text columns. */
function throughJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Deterministic Fisher–Yates, so a failure is reproducible. */
function shuffled<T>(items: readonly T[], seed: string): T[] {
  const rng = createRng(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

describe("worldToRows / rowsToWorld", () => {
  const rows = worldToRows(original, { user_id: null });

  it("round-trips a generated world exactly (the persistence correctness proof)", () => {
    expect(rowsToWorld(rows)).toStrictEqual(original);
  });

  it("round-trips through JSON serialisation, as jsonb columns do", () => {
    expect(rowsToWorld(throughJson(rows))).toStrictEqual(original);
  });

  it("does not depend on row order coming back from the database", () => {
    const scrambled: WorldRows = {
      world: rows.world,
      tracks: shuffled(rows.tracks, "t"),
      courses: shuffled(rows.courses, "c"),
      stables: shuffled(rows.stables, "s"),
      people: shuffled(rows.people, "p"),
      horses: shuffled(rows.horses, "h"),
      fixtures: shuffled(rows.fixtures, "f"),
      races: shuffled(rows.races, "r"),
      entries: shuffled(rows.entries, "e"),
      runs: shuffled(rows.runs, "n"),
      race_logs: shuffled(rows.race_logs, "l"),
      messages: shuffled(rows.messages, "m"),
      transactions: shuffled(rows.transactions, "x"),
    };
    expect(rowsToWorld(scrambled)).toStrictEqual(original);
  });

  it("produces one row per entity, every row carrying the world id", () => {
    expect(rows.world.id).toBe(WORLD_ID);
    expect(rows.tracks).toHaveLength(original.tracks.length);
    expect(rows.courses).toHaveLength(original.tracks.reduce((n, t) => n + t.courses.length, 0));
    expect(rows.stables).toHaveLength(original.stables.length);
    expect(rows.people).toHaveLength(original.people.length);
    expect(rows.horses).toHaveLength(original.horses.length);
    expect(rows.fixtures).toHaveLength(original.fixtures.length);
    expect(rows.races).toHaveLength(original.races.length);
    for (const table of TABLE_ORDER) {
      for (const row of rows[table]) expect(row.world_id).toBe(WORLD_ID);
    }
  });

  it("denormalises the fixture date onto races and drops it on the way back", () => {
    const byId = new Map(original.fixtures.map((f) => [f.id, f.date]));
    for (const r of rows.races) expect(r.date).toBe(byId.get(r.fixture_id));
    expect("date" in (rowsToWorld(rows).races[0] as object)).toBe(false);
  });

  it("stores staff morale and ambition in columns and null for other roles", () => {
    const staff = rows.people.filter((p) => p.role === "staff");
    const others = rows.people.filter((p) => p.role !== "staff");
    expect(staff.length).toBeGreaterThan(0);
    expect(staff.every((p) => typeof p.morale === "number")).toBe(true);
    expect(others.every((p) => p.morale === null && p.ambition === null)).toBe(true);
  });

  it("uses the name and user id it is given", () => {
    const named = worldToRows(original, {
      user_id: "11111111-1111-4111-8111-111111111111",
      name: "Test",
    });
    expect(named.world.user_id).toBe("11111111-1111-4111-8111-111111111111");
    expect(named.world.name).toBe("Test");
    expect(rows.world.name).toBe("42");
  });

  it("refuses a world whose id is not a UUID", () => {
    const bad: World = { ...original, id: "world_42" };
    expect(() => worldToRows(bad, { user_id: null })).toThrow(/UUID/);
  });

  it("rebuilds something the sim schema accepts", () => {
    expect(() => WorldSchema.parse(rowsToWorld(rows))).not.toThrow();
  });
});
