import { z } from "zod";
import { IdSchema, IsoDateSchema, MoneySchema, UnitSchema } from "./common";
import { HorseSchema } from "./horse";
import { JurisdictionSchema } from "./jurisdiction";
import { MessageSchema } from "./message";
import { TransactionSchema } from "./money";
import { PersonSchema } from "./person";
import { PlayerSchema } from "./player";
import { EntrySchema, FixtureSchema, RaceSchema, RunSchema } from "./race";
import { RaceLogRecordSchema } from "./racing";
import { StableSchema } from "./stable";
import { TrackSchema } from "./track";

/**
 * A world is one save (DESIGN.md §15 "Save model"): reference data plus every
 * world entity, normalised into flat arrays that map 1:1 to the tables in §16.
 * It is fully reproducible from `seed` plus the action log.
 *
 * Ordering invariant: every array is sorted by id in code-point order, courses
 * within each track too, jurisdictions by code (see ordering.ts). Generators
 * produce this order and the persistence layer restores it.
 */

export const DifficultyPresetSchema = z.enum(["classic", "easy_start", "ironman"]);
export type DifficultyPreset = z.infer<typeof DifficultyPresetSchema>;

/** Three settings rather than a slider (DESIGN.md §13 "Difficulty"). */
export const DifficultySchema = z.strictObject({
  preset: DifficultyPresetSchema,
  starting_cash: MoneySchema.min(0),
  /** Multiplier on how wide perception error bands start (1 = Classic). */
  perception_noise: z.number().min(0),
  /** How well AI stables place horses, 0 (hopeless) to 1 (perfect). */
  world_competence: UnitSchema,
  /** Ironman: the save cannot be reloaded. */
  allow_reload: z.boolean(),
});
export type Difficulty = z.infer<typeof DifficultySchema>;

export const WorldSchema = z.strictObject({
  id: IdSchema,
  seed: z.string().min(1),
  current_date: IsoDateSchema,
  difficulty: DifficultySchema,
  /**
   * The ratings scale the world was built on (DESIGN.md §7, §15; 4 Dec 2026): absent on the
   * old straight line, 2 on the current one. `upgradeWorld` brings an older save up on load.
   */
  rating_scale: z.number().int().min(1).optional(),
  /**
   * The AI economy the world was built on (DESIGN.md §10, §15; 4 Dec 2026): absent before the
   * AI yards recharged race costs and priced their fees from their costs, 2 after.
   */
  economy_version: z.number().int().min(1).optional(),
  /** Null in harness worlds where every stable is AI. */
  player_stable_id: IdSchema.nullable(),
  /** The player's registration; null until the new career flow has run (DESIGN.md §14). */
  player: PlayerSchema.nullable(),
  jurisdictions: z.array(JurisdictionSchema).min(1),
  tracks: z.array(TrackSchema),
  stables: z.array(StableSchema),
  people: z.array(PersonSchema),
  horses: z.array(HorseSchema),
  fixtures: z.array(FixtureSchema),
  races: z.array(RaceSchema),
  entries: z.array(EntrySchema),
  /** Form lines, one per horse per race run. */
  runs: z.array(RunSchema),
  /** The engine log of every race run, for replay and the 1,000-run check. */
  race_logs: z.array(RaceLogRecordSchema),
  /** The player's inbox. */
  messages: z.array(MessageSchema),
  /** The player's ledger (DESIGN.md §10); AI stables move money without rows. */
  transactions: z.array(TransactionSchema),
});
export type World = z.infer<typeof WorldSchema>;
