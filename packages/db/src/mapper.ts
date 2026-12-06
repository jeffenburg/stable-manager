import {
  compareIds,
  type Jockey,
  type Owner,
  type Person,
  type Race,
  type Staff,
  sortById,
  type Track,
  type Trainer,
  type World,
} from "@stable/sim";
import type {
  course,
  entry,
  fixture,
  horse,
  message,
  person,
  race,
  raceLog,
  run,
  stable,
  track,
  transaction,
  world,
} from "./schema";

/**
 * World <-> rows. `worldToRows` flattens a World into insert rows for every
 * table; `rowsToWorld` rebuilds it. Field names match the sim schema one to
 * one, so most of this is adding and removing `world_id`.
 *
 * Ordering: `rowsToWorld` sorts every array by id (code-point order) and
 * courses within tracks the same way, matching the sim's ordering invariant
 * (packages/sim/src/schema/ordering.ts). Row order from the database is
 * therefore irrelevant, and `rowsToWorld(worldToRows(w))` deep-equals `w`.
 */

export type WorldInsert = typeof world.$inferInsert;
export type TrackInsert = typeof track.$inferInsert;
export type CourseInsert = typeof course.$inferInsert;
export type StableInsert = typeof stable.$inferInsert;
export type PersonInsert = typeof person.$inferInsert;
export type HorseInsert = typeof horse.$inferInsert;
export type FixtureInsert = typeof fixture.$inferInsert;
export type RaceInsert = typeof race.$inferInsert;
export type EntryInsert = typeof entry.$inferInsert;
export type RunInsert = typeof run.$inferInsert;
export type RaceLogInsert = typeof raceLog.$inferInsert;
export type MessageInsert = typeof message.$inferInsert;
export type TransactionInsert = typeof transaction.$inferInsert;

export interface WorldRows {
  world: WorldInsert;
  tracks: TrackInsert[];
  courses: CourseInsert[];
  stables: StableInsert[];
  people: PersonInsert[];
  horses: HorseInsert[];
  fixtures: FixtureInsert[];
  races: RaceInsert[];
  entries: EntryInsert[];
  runs: RunInsert[];
  race_logs: RaceLogInsert[];
  messages: MessageInsert[];
  transactions: TransactionInsert[];
}

/** Insert order that satisfies every foreign key. Delete in reverse. */
export const TABLE_ORDER = [
  "tracks",
  "courses",
  "stables",
  "people",
  "horses",
  "fixtures",
  "races",
  "entries",
  "runs",
  "race_logs",
  "messages",
  "transactions",
] as const satisfies ReadonlyArray<Exclude<keyof WorldRows, "world">>;

export interface WorldMeta {
  /** Supabase Auth user id. Null for worlds that belong to nobody (harness). */
  user_id: string | null;
  /** Display name. Defaults to the seed. */
  name?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function worldToRows(w: World, meta: WorldMeta): WorldRows {
  if (!UUID_RE.test(w.id)) {
    throw new Error(
      `worldToRows: world.id must be a UUID to be persisted (got "${w.id}"). ` +
        "Pass { id } to generateWorld or set world.id before saving.",
    );
  }
  const world_id = w.id;

  return {
    world: {
      id: w.id,
      user_id: meta.user_id,
      name: meta.name ?? w.seed,
      seed: w.seed,
      current_date: w.current_date,
      difficulty: w.difficulty,
      rating_scale: w.rating_scale ?? null,
      economy_version: w.economy_version ?? null,
      player_stable_id: w.player_stable_id,
      player: w.player,
      jurisdictions: w.jurisdictions,
    },
    tracks: w.tracks.map(({ courses: _courses, ...t }) => ({ world_id, ...t })),
    courses: w.tracks.flatMap((t) =>
      t.courses.map((c) => ({ world_id, ...c, stiffness_soft: c.stiffness_soft ?? null })),
    ),
    stables: w.stables.map((s) => ({ world_id, ...s })),
    people: w.people.map((p) => personToRow(world_id, p)),
    horses: w.horses.map((h) => ({ world_id, ...h })),
    fixtures: w.fixtures.map((f) => ({ world_id, ...f })),
    races: w.races.map((r) => ({ world_id, date: raceDate(w, r), ...r })),
    entries: w.entries.map((e) => ({ world_id, ...e })),
    runs: w.runs.map((r) => ({ world_id, ...r })),
    race_logs: w.race_logs.map((r) => ({ world_id, ...r })),
    messages: w.messages.map((m) => ({ world_id, ...m })),
    transactions: w.transactions.map((t) => ({ world_id, ...t })),
  };
}

function raceDate(w: World, r: Race): string {
  const f = w.fixtures.find((x) => x.id === r.fixture_id);
  if (!f) throw new Error(`worldToRows: race ${r.id} references missing fixture ${r.fixture_id}`);
  return f.date;
}

function personToRow(world_id: string, p: Person): PersonInsert {
  const base = {
    world_id,
    id: p.id,
    role: p.role,
    first_name: p.first_name,
    last_name: p.last_name,
    nationality: p.nationality,
    dob: p.dob,
    reputation: p.reputation,
    stable_id: p.stable_id,
    relationship_to_player: p.relationship_to_player,
    contract: p.contract,
    attributes: p.attributes,
  };
  const none = {
    silks: null,
    late_months: null,
    arrears: null,
    arrears_due: null,
    apprentice: null,
    career_wins: null,
    retired_on: null,
    retainers: null,
    banned_until: null,
    injured_until: null,
    read: null,
  };
  if (p.role === "staff")
    return { ...base, morale: p.morale, ambition: p.ambition, ...none, read: p.read ?? null };
  if (p.role === "jockey") {
    return {
      ...base,
      morale: null,
      ambition: null,
      ...none,
      apprentice: p.apprentice,
      career_wins: p.career_wins,
      retired_on: p.retired_on,
      retainers: p.retainers,
      banned_until: p.banned_until,
      injured_until: p.injured_until,
    };
  }
  if (p.role === "owner") {
    return {
      ...base,
      morale: null,
      ambition: null,
      silks: p.silks,
      late_months: p.late_months,
      arrears: p.arrears,
      arrears_due: p.arrears_due,
      apprentice: null,
      career_wins: null,
      retired_on: null,
      retainers: null,
      banned_until: null,
      injured_until: null,
    };
  }
  return { ...base, morale: null, ambition: null, ...none };
}

// ---------------------------------------------------------------------------

/**
 * What `rowsToWorld` needs: the select shape of each table, minus the columns
 * the World does not carry (name, user_id, created_at). Insert rows satisfy
 * this too, which is what the no-database test relies on.
 */
export interface WorldRowsInput {
  world: Pick<
    WorldInsert,
    | "id"
    | "seed"
    | "current_date"
    | "difficulty"
    | "rating_scale"
    | "economy_version"
    | "player_stable_id"
    | "player"
    | "jurisdictions"
  >;
  tracks: readonly TrackInsert[];
  courses: readonly CourseInsert[];
  stables: readonly StableInsert[];
  people: readonly PersonInsert[];
  horses: readonly HorseInsert[];
  fixtures: readonly FixtureInsert[];
  races: readonly RaceInsert[];
  entries: readonly EntryInsert[];
  runs: readonly RunInsert[];
  race_logs: readonly RaceLogInsert[];
  messages: readonly MessageInsert[];
  transactions: readonly TransactionInsert[];
}

export function rowsToWorld(rows: WorldRowsInput): World {
  const coursesByTrack = new Map<string, Track["courses"]>();
  for (const { world_id: _w, stiffness_soft, ...c } of rows.courses) {
    const list = coursesByTrack.get(c.track_id) ?? [];
    // Optional in the sim schema: a null column must not become an explicit undefined key.
    list.push(stiffness_soft == null ? c : { ...c, stiffness_soft });
    coursesByTrack.set(c.track_id, list);
  }

  return {
    id: rows.world.id ?? "",
    seed: rows.world.seed,
    current_date: rows.world.current_date,
    difficulty: rows.world.difficulty,
    ...(rows.world.rating_scale != null ? { rating_scale: rows.world.rating_scale } : {}),
    ...(rows.world.economy_version != null ? { economy_version: rows.world.economy_version } : {}),
    player_stable_id: rows.world.player_stable_id ?? null,
    player: rows.world.player ?? null,
    jurisdictions: [...rows.world.jurisdictions].sort((a, b) => compareIds(a.code, b.code)),
    tracks: sortById(
      rows.tracks.map(({ world_id: _w, ...t }) => ({
        ...t,
        courses: sortById(coursesByTrack.get(t.id) ?? []),
      })),
    ),
    stables: sortById(
      rows.stables.map(({ world_id: _w, ...s }) => ({
        ...s,
        training_policy: s.training_policy ?? null,
      })),
    ),
    people: sortById(rows.people.map(rowToPerson)),
    horses: sortById(
      rows.horses.map(({ world_id: _w, ...h }) => ({ ...h, stable_id: h.stable_id ?? null })),
    ),
    fixtures: sortById(
      rows.fixtures.map(
        ({ world_id: _w, meeting_name, meeting_character, meeting_day, meeting_days, ...f }) => ({
          ...f,
          going: f.going ?? null,
          // The named meeting's fields are optional in the sim: absent, not null, on an ordinary card.
          ...(meeting_name
            ? {
                meeting_name,
                meeting_character: meeting_character ?? undefined,
                meeting_day: meeting_day ?? undefined,
                meeting_days: meeting_days ?? undefined,
              }
            : {}),
        }),
      ),
    ),
    races: sortById(
      rows.races.map(({ world_id: _w, date: _d, ...r }) => ({
        ...r,
        race_template_id: r.race_template_id ?? null,
        pattern_level: r.pattern_level ?? null,
      })),
    ),
    entries: sortById(
      rows.entries.map(({ world_id: _w, more, booking, declined_by, ...e }) => ({
        ...e,
        ...(more ? { more } : {}),
        ...(booking ? { booking } : {}),
        ...(declined_by ? { declined_by } : {}),
        drawn: e.drawn ?? null,
        weight_lb: e.weight_lb ?? null,
        jockey_person: e.jockey_person ?? null,
        instructions: e.instructions ?? null,
        position: e.position ?? null,
        withdrawn_reason: e.withdrawn_reason ?? null,
      })),
    ),
    runs: sortById(
      rows.runs.map(({ world_id: _w, ...r }) => ({
        ...r,
        pattern_level: r.pattern_level ?? null,
        staff_note: r.staff_note ?? null,
        stewards_flag: r.stewards_flag ?? false,
        sp: r.sp ?? undefined,
      })),
    ),
    race_logs: sortById(rows.race_logs.map(({ world_id: _w, ...r }) => r)),
    messages: sortById(
      rows.messages.map(({ world_id: _w, ...m }) => ({
        ...m,
        from_person: m.from_person ?? null,
        race_id: m.race_id ?? null,
        horse_id: m.horse_id ?? null,
        read_at: m.read_at ?? null,
      })),
    ),
    transactions: sortById(
      rows.transactions.map(({ world_id: _w, ...t }) => ({
        ...t,
        counterparty: t.counterparty ?? null,
        reference: t.reference ?? null,
      })),
    ),
  };
}

function rowToPerson(row: PersonInsert): Person {
  const base = {
    id: row.id,
    first_name: row.first_name,
    last_name: row.last_name,
    nationality: row.nationality,
    dob: row.dob,
    reputation: row.reputation,
    stable_id: row.stable_id ?? null,
    relationship_to_player: row.relationship_to_player,
    contract: row.contract ?? null,
  };
  switch (row.role) {
    case "trainer":
      return { ...base, role: "trainer", attributes: row.attributes as Trainer["attributes"] };
    case "jockey":
      return {
        ...base,
        role: "jockey",
        attributes: row.attributes as Jockey["attributes"],
        apprentice: row.apprentice ?? false,
        career_wins: row.career_wins ?? 0,
        retired_on: row.retired_on ?? null,
        retainers: row.retainers ?? [],
        banned_until: row.banned_until ?? null,
        injured_until: row.injured_until ?? null,
      };
    case "owner": {
      if (!row.silks) throw new Error(`rowsToWorld: owner ${row.id} is missing silks`);
      return {
        ...base,
        role: "owner",
        attributes: row.attributes as Owner["attributes"],
        silks: row.silks,
        late_months: row.late_months ?? 0,
        arrears: row.arrears ?? 0,
        arrears_due: row.arrears_due ?? null,
      };
    }
    case "staff": {
      if (row.morale == null || row.ambition == null) {
        throw new Error(`rowsToWorld: staff ${row.id} is missing morale or ambition`);
      }
      return {
        ...base,
        role: "staff",
        morale: row.morale,
        ambition: row.ambition,
        attributes: row.attributes as Staff["attributes"],
        ...(row.read ? { read: row.read } : {}),
      };
    }
  }
}
