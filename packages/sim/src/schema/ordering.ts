import type { World } from "./world";

/**
 * Ordering invariant: every entity array in a World is sorted by `id` in
 * code-point order (plain `<` on strings), courses within each track too, and
 * jurisdictions by `code`. Ids are zero-padded so numeric order and string
 * order agree ("horse_00001" .. "horse_12000").
 *
 * The persistence layer relies on this: `rowsToWorld` sorts every array the
 * same way, so a World survives a round trip through Postgres regardless of
 * row order or collation, and two Worlds can be compared with deep equality.
 */

/** Code-point comparison. Deliberately not locale-aware. */
export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortById<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => compareIds(a.id, b.id));
}

export function isSortedById(items: ReadonlyArray<{ id: string }>): boolean {
  for (let i = 1; i < items.length; i++) {
    const prev = items[i - 1];
    const cur = items[i];
    if (prev && cur && compareIds(prev.id, cur.id) >= 0) return false;
  }
  return true;
}

/** Names of the arrays that break the invariant; empty when the World is well ordered. */
export function worldOrderingViolations(world: World): string[] {
  const out: string[] = [];
  const check = (name: string, items: ReadonlyArray<{ id: string }>) => {
    if (!isSortedById(items)) out.push(name);
  };
  check("tracks", world.tracks);
  for (const t of world.tracks) check(`tracks[${t.id}].courses`, t.courses);
  check("stables", world.stables);
  check("people", world.people);
  check("horses", world.horses);
  check("fixtures", world.fixtures);
  check("races", world.races);
  check("entries", world.entries);
  check("runs", world.runs);
  check("race_logs", world.race_logs);
  check("messages", world.messages);
  check("transactions", world.transactions);
  const codes = world.jurisdictions.map((j) => j.code);
  if (!isSortedById(codes.map((id) => ({ id })))) out.push("jurisdictions");
  return out;
}

/** Return a copy of the World with every array in invariant order. */
export function normalizeWorldOrder(world: World): World {
  return {
    ...world,
    jurisdictions: [...world.jurisdictions].sort((a, b) => compareIds(a.code, b.code)),
    tracks: sortById(world.tracks).map((t) => ({ ...t, courses: sortById(t.courses) })),
    stables: sortById(world.stables),
    people: sortById(world.people),
    horses: sortById(world.horses),
    fixtures: sortById(world.fixtures),
    races: sortById(world.races),
    entries: sortById(world.entries),
    runs: sortById(world.runs),
    race_logs: sortById(world.race_logs),
    messages: sortById(world.messages),
    transactions: sortById(world.transactions),
  };
}
