import { z } from "zod";
import { IdSchema, IsoDateSchema } from "./common";

/**
 * Inbox messages (DESIGN.md §14 "Home", §16 `message`): templated,
 * deterministic text the tick writes for the player. The first kind is the
 * race debrief; staff reports, owner messages and the rest come with Phase 2.
 */

export const MessageKindSchema = z.enum([
  "race_debrief",
  "work_report",
  "vet_warning",
  "injury",
  /** Day one: the assistant's welcome and the first owner's note (DESIGN.md §14). */
  "welcome",
  "owner_note",
  /** The bank: the monthly statement and the end of the game. */
  "statement",
  "game_over",
  /** The office: an owner has not paid. */
  "owner_late",
  /** The handicapper has moved, or first allotted, one of our marks. */
  "mark_change",
  /** The stewards: a note, an enquiry with a fine, or a ban. */
  "stewards",
  /** The market: one of ours claimed out of a race. */
  "market",
  /** The office: the secretary on a target race, entries closing or missed (DESIGN.md §6). */
  "reminder",
  /** The head lad: a horse has gone stale (DESIGN.md §5, 3 Dec 2026). */
  "yard_note",
  /** The office: a horse the player follows is declared, or has run (DESIGN.md §12; 4 Dec 2026). */
  "following",
  /** The turf season's review, and the year end note (DESIGN.md §14; 5 Dec 2026). */
  "season_review",
  "year_end",
  /** A jockey's agent: a booking accepted or declined, or the office booking one (brief 6.8). */
  "booking",
  /** Staff: an application, a bigger yard's approach, a contract, a welcome (brief 6.8 part B). */
  "staff",
]);
export type MessageKind = z.infer<typeof MessageKindSchema>;

export const MessageSchema = z.strictObject({
  id: IdSchema,
  /** The stable the message is for (the player's). */
  stable_id: IdSchema,
  date: IsoDateSchema,
  kind: MessageKindSchema,
  /** Who it is from; null for the game itself. */
  from_person: IdSchema.nullable(),
  subject: z.string().min(1),
  body: z.string().min(1),
  race_id: IdSchema.nullable(),
  horse_id: IdSchema.nullable(),
  /** Replies the player can make; none yet. */
  actions: z.array(z.string()),
  read_at: IsoDateSchema.nullable(),
});
export type Message = z.infer<typeof MessageSchema>;
