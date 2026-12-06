import type {
  Effort,
  Fixture,
  Headgear,
  MeetingType,
  MessageKind,
  MoreInstructions,
  PatternLevel,
  RaceCode,
  RaceConditions,
  RaceLog,
  RaceStatus,
  RaceType,
  RidePosition,
  Run,
  RunningInstruction,
} from "@stable/sim";
import {
  boolean,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
} from "drizzle-orm/pg-core";
import { worldId } from "./common";
import { horse } from "./horse";
import { stable } from "./stable";
import { course, track } from "./track";

/** DESIGN.md §16 `fixture`: a meeting at a track on a date. */
export const fixture = pgTable(
  "fixture",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    track_id: text("track_id").notNull(),
    meeting_type: text("meeting_type").$type<MeetingType>().notNull(),
    going: doublePrecision("going"),
    weather: jsonb("weather").$type<Fixture["weather"]>().notNull(),
    abandoned: boolean("abandoned").notNull(),
    meeting_name: text("meeting_name"),
    meeting_character: text("meeting_character"),
    meeting_day: integer("meeting_day"),
    meeting_days: integer("meeting_days"),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.track_id],
      foreignColumns: [track.world_id, track.id],
      name: "fixture_track_fk",
    }),
    index("fixture_world_date_idx").on(t.world_id, t.date),
  ],
);

/** DESIGN.md §16 `race`. `date` is denormalised from the fixture for the race finder. */
export const race = pgTable(
  "race",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    fixture_id: text("fixture_id").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    race_template_id: text("race_template_id"),
    name: text("name").notNull(),
    code: text("code").$type<RaceCode>().notNull(),
    race_type: text("race_type").$type<RaceType>().notNull(),
    class: integer("class").notNull(),
    pattern_level: text("pattern_level").$type<PatternLevel>(),
    track_id: text("track_id").notNull(),
    course_id: text("course_id").notNull(),
    distance_f: doublePrecision("distance_f").notNull(),
    prize_fund: doublePrecision("prize_fund").notNull(),
    conditions: jsonb("conditions").$type<RaceConditions>().notNull(),
    off_time: text("off_time").notNull(),
    entries_close_at: date("entries_close_at", { mode: "string" }).notNull(),
    decs_close_at: date("decs_close_at", { mode: "string" }).notNull(),
    status: text("status").$type<RaceStatus>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.fixture_id],
      foreignColumns: [fixture.world_id, fixture.id],
      name: "race_fixture_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.world_id, t.course_id],
      foreignColumns: [course.world_id, course.id],
      name: "race_course_fk",
    }),
    index("race_world_date_idx").on(t.world_id, t.date),
    index("race_world_fixture_idx").on(t.world_id, t.fixture_id),
    index("race_world_status_idx").on(t.world_id, t.status),
    index("race_world_entries_close_idx").on(t.world_id, t.entries_close_at),
  ],
);

/** DESIGN.md §16 `entry`: one horse in one race. */
export const entry = pgTable(
  "entry",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    race_id: text("race_id").notNull(),
    horse_id: text("horse_id").notNull(),
    stable_id: text("stable_id").notNull(),
    entered_at: date("entered_at", { mode: "string" }).notNull(),
    declared: boolean("declared").notNull(),
    drawn: integer("drawn"),
    weight_lb: doublePrecision("weight_lb"),
    jockey_person: text("jockey_person"),
    headgear: jsonb("headgear").$type<Headgear[]>().notNull(),
    instructions: text("instructions").$type<RunningInstruction>(),
    effort: text("effort").$type<Effort>().notNull(),
    position: text("position").$type<RidePosition>(),
    /** More instructions (DESIGN.md §7; brief 6.8, 5 Dec 2026). */
    more: jsonb("more").$type<MoreInstructions>(),
    /** A jockey asked, the answer due overnight; riders who declined (brief 6.8, 5 Dec 2026). */
    booking: jsonb("booking").$type<{ jockey_id: string; asked_on: string }>(),
    declined_by: jsonb("declined_by").$type<string[]>(),
    withdrawn_reason: text("withdrawn_reason"),
    supplementary: boolean("supplementary").notNull(),
    fee: doublePrecision("fee").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.race_id],
      foreignColumns: [race.world_id, race.id],
      name: "entry_race_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.world_id, t.horse_id],
      foreignColumns: [horse.world_id, horse.id],
      name: "entry_horse_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.world_id, t.stable_id],
      foreignColumns: [stable.world_id, stable.id],
      name: "entry_stable_fk",
    }),
    index("entry_world_stable_idx").on(t.world_id, t.stable_id),
    index("entry_world_race_idx").on(t.world_id, t.race_id),
    index("entry_world_horse_idx").on(t.world_id, t.horse_id),
    index("entry_world_entered_idx").on(t.world_id, t.entered_at),
  ],
);

/** DESIGN.md §16 `runner_result`: one horse's run in one race, the public form line. */
export const run = pgTable(
  "run",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    race_id: text("race_id").notNull(),
    horse_id: text("horse_id").notNull(),
    stable_id: text("stable_id").notNull(),
    jockey_person: text("jockey_person").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    track_id: text("track_id").notNull(),
    course_id: text("course_id").notNull(),
    distance_f: doublePrecision("distance_f").notNull(),
    going: doublePrecision("going").notNull(),
    surface: text("surface").$type<Run["surface"]>().notNull(),
    class: integer("class").notNull(),
    race_type: text("race_type").$type<RaceType>().notNull(),
    pattern_level: text("pattern_level").$type<PatternLevel>(),
    position: integer("position").notNull(),
    runners: integer("runners").notNull(),
    lengths_behind: doublePrecision("lengths_behind").notNull(),
    weight_lb: doublePrecision("weight_lb").notNull(),
    phrase: text("phrase").notNull(),
    fatigue_added: doublePrecision("fatigue_added").notNull(),
    fitness_change: doublePrecision("fitness_change").notNull(),
    staff_note: text("staff_note"),
    /** The stewards noted the running (DESIGN.md §9). */
    stewards_flag: boolean("stewards_flag").notNull().default(false),
    /** Starting price as a decimal; null for runs before the market existed. */
    sp: real("sp"),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.race_id],
      foreignColumns: [race.world_id, race.id],
      name: "run_race_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.world_id, t.horse_id],
      foreignColumns: [horse.world_id, horse.id],
      name: "run_horse_fk",
    }).onDelete("cascade"),
    index("run_world_horse_idx").on(t.world_id, t.horse_id, t.date),
    index("run_world_race_idx").on(t.world_id, t.race_id),
    index("run_world_stable_idx").on(t.world_id, t.stable_id, t.date),
  ],
);

/** DESIGN.md §16 `message`: the player's inbox. */
export const message = pgTable(
  "message",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    stable_id: text("stable_id").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    kind: text("kind").$type<MessageKind>().notNull(),
    from_person: text("from_person"),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    race_id: text("race_id"),
    horse_id: text("horse_id"),
    actions: jsonb("actions").$type<string[]>().notNull(),
    read_at: date("read_at", { mode: "string" }),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.stable_id],
      foreignColumns: [stable.world_id, stable.id],
      name: "message_stable_fk",
    }).onDelete("cascade"),
    index("message_world_stable_idx").on(t.world_id, t.stable_id, t.date),
  ],
);

/** DESIGN.md §16 `race_result`: the engine log of a run race, keyed by race id. */
export const raceLog = pgTable(
  "race_log",
  {
    world_id: worldId(),
    id: text("id").notNull(),
    log: jsonb("log").$type<RaceLog>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.world_id, t.id] }),
    foreignKey({
      columns: [t.world_id, t.id],
      foreignColumns: [race.world_id, race.id],
      name: "race_log_race_fk",
    }).onDelete("cascade"),
  ],
);
