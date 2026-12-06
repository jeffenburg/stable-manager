import { z } from "zod";
import { IdSchema, IsoDateSchema, MoneySchema } from "./common";

/**
 * Hiring, poaching and contracts for the player's staff (DESIGN.md §9 "The staff page, hiring,
 * firing, poaching, morale"; brief 6.8 part B, 5 Dec 2026). The yard's read of a person is a
 * band per attribute; the vacancy, its applicants, a bigger yard's approach and a contract up
 * for renewal live on the player.
 */

/** The yard's read of one attribute: a middle and a spread (± points). */
export const BandSchema = z.strictObject({ mid: z.number(), sd: z.number().min(0) });
export type Band = z.infer<typeof BandSchema>;

/** The yard's read of a member of staff, as it stood on `on`; it narrows from there. */
export const StaffReadSchema = z.strictObject({
  on: IsoDateSchema,
  attrs: z.record(z.string(), BandSchema),
  /** The voice is known: from the interview, or a week in the yard. */
  voice_known: z.boolean(),
});
export type StaffRead = z.infer<typeof StaffReadSchema>;

export const VacancySchema = z.strictObject({
  role: z.literal("assistant_trainer"),
  opened_on: IsoDateSchema,
  closes_on: IsoDateSchema,
  /** The advertised wage a month. */
  wage: MoneySchema.min(0),
});
export type Vacancy = z.infer<typeof VacancySchema>;

export const ApplicantStatusSchema = z.enum([
  /** Not yet written in. */
  "coming",
  "waiting",
  "countered",
  "hired",
  "declined",
  "withdrawn",
]);
export type ApplicantStatus = z.infer<typeof ApplicantStatusSchema>;

export const ApplicantSchema = z.strictObject({
  person_id: IdSchema,
  arrives_on: IsoDateSchema,
  /** Another yard's assistant: that yard, else null. */
  from_stable: IdSchema.nullable(),
  /** We went after them (an approach), rather than they wrote in. */
  approached: z.boolean(),
  /** The wage a month they think they are worth. */
  expects: MoneySchema.min(0),
  cv: z.strictObject({
    /** Yards worked at, most recent first (stable ids). */
    yards: z.array(IdSchema),
    years: z.number().int().min(0),
    /** The trainer who wrote the reference. */
    referee: IdSchema.nullable(),
    reference: z.string(),
    flattering: z.boolean(),
  }),
  read: z.record(z.string(), BandSchema),
  /** The interview: questions asked (keys) and the answers, in order. */
  asked: z.array(z.string()),
  answers: z.array(z.string()),
  status: ApplicantStatusSchema,
  counter: z.strictObject({ wage: MoneySchema.min(0), years: z.number().int() }).nullable(),
  /** The application's message. */
  message_id: IdSchema.nullable(),
});
export type Applicant = z.infer<typeof ApplicantSchema>;

/** A bigger yard after our assistant: match or let go by `decide_by`. */
export const PoachSchema = z.strictObject({
  person_id: IdSchema,
  stable_id: IdSchema,
  offer: MoneySchema.min(0),
  keep: MoneySchema.min(0),
  decide_by: IsoDateSchema,
  message_id: IdSchema,
});
export type Poach = z.infer<typeof PoachSchema>;

/** Our assistant's contract coming to an end: what would keep them, or that they are going. */
export const RenewalSchema = z.strictObject({
  person_id: IdSchema,
  ends: IsoDateSchema,
  wage: MoneySchema.min(0),
  years: z.number().int(),
  leaving: z.boolean(),
  message_id: IdSchema,
});
export type Renewal = z.infer<typeof RenewalSchema>;
