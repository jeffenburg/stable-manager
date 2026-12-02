import { coatColour } from "../generate/cosmetic";
import { describeGoing, furlongWords, TYPE_UNKNOWN_TRIP_SD } from "../perception/type-code";
import type { IsoDate, PerceivedAttributes } from "../schema";
import { racingAge } from "../time/date";
import type { SaleLot } from "./sales";

/**
 * Words for the lot screen (DESIGN.md §14 "New career flow", the Lot): the
 * title, the subtitle, the tags, the press card's trip at near-maximum
 * uncertainty and the pedigree reading. Public information only: the coat,
 * the pedigree text, the record and the press estimate. Pure.
 */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const SEX_WORD = { colt: "colt", filly: "filly", gelding: "gelding", horse: "horse", mare: "mare" };
const SEX_LETTER = { colt: "c", filly: "f", gelding: "g", horse: "h", mare: "m" };

function stripSuffix(pedigree: string): string {
  return pedigree.replace(/\s*\(.*\)$/, "");
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isUnracedLot(lot: SaleLot): boolean {
  return (lot.horse.state.handicap_marks[0]?.runs_count ?? 0) === 0;
}

/** "Bay colt by Sirocco" for an unraced lot; the name once there is a record. */
export function lotTitle(lot: SaleLot): string {
  if (!isUnracedLot(lot)) return lot.horse.name;
  return `${capital(coatColour(lot.horse.id))} ${SEX_WORD[lot.horse.sex]} by ${stripSuffix(lot.horse.sire_text)}`;
}

/** "out of Autumn Beacon · foaled 14 Mar · Thorncliffe Stud" / "5yo gelding · 14 runs, 2 wins · Thorncliffe Stud" */
export function lotSubtitle(lot: SaleLot, date: IsoDate): string {
  const h = lot.horse;
  if (isUnracedLot(lot)) {
    const day = Number(h.dob.slice(8, 10));
    const month = MONTHS[Number(h.dob.slice(5, 7)) - 1] ?? "";
    return `out of ${stripSuffix(h.dam_text)} · foaled ${day} ${month} · ${lot.vendor.name}`;
  }
  const marks = h.state.handicap_marks[0];
  const runs = marks?.runs_count ?? 0;
  const wins = marks?.wins ?? 0;
  return `${racingAge(h.dob, date)}yo ${SEX_WORD[h.sex]} · ${runs} ${runs === 1 ? "run" : "runs"}, ${wins} ${wins === 1 ? "win" : "wins"} · ${lot.vendor.name}`;
}

/** ["Unraced 2yo", "Est £9–12k"] or ["5yo g · OR 62", "Est £14–18k"] */
export function lotTags(lot: SaleLot, date: IsoDate): string[] {
  const k = (n: number) => String(Math.round(n / 1000));
  const est = `Est £${k(lot.estimate_low)}–${k(lot.estimate_high)}k`;
  const age = racingAge(lot.horse.dob, date);
  const mark = lot.horse.state.handicap_marks[0]?.mark ?? null;
  if (isUnracedLot(lot)) return [`Unraced ${age}yo`, est];
  return [`${age}yo ${SEX_LETTER[lot.horse.sex]} · OR ${mark ?? "—"}`, est];
}

/** "Press view · very little to go on" or "Press view · from the form book". */
export function pressCaption(lot: SaleLot): string {
  return isUnracedLot(lot)
    ? "Press view · very little to go on"
    : "Press view · from the form book";
}

/** "7f–1m?" when the trip is a guess, the usual range once it is known. */
export function lotTrip(p: PerceivedAttributes): string {
  const t = p.optimal_trip;
  if (t.sd >= TYPE_UNKNOWN_TRIP_SD) {
    const lo = Math.max(5, Math.round(t.mean - 1));
    const hi = Math.min(16, Math.round(t.mean + 1));
    return `${furlongWords(lo)}–${furlongWords(hi)}?`;
  }
  const lo = Math.max(5, Math.round(t.mean - t.sd));
  const hi = Math.min(20, Math.round(t.mean + t.sd));
  return lo === hi ? furlongWords(lo) : `${furlongWords(lo)}–${furlongWords(hi)}`;
}

export function lotGoing(p: PerceivedAttributes): string {
  return describeGoing(p);
}

const SIRE_WORDS = [
  "Sire gets sprinters",
  "Sire gets milers",
  "Sire gets middle-distance horses",
  "Sire gets stayers",
];
const DAM_WORDS = [
  "the dam was quick",
  "the dam won at a mile",
  "the dam stayed",
  "the dam never ran",
];
const LOOKS = [
  "Walks well, a little light behind.",
  "A big, scopey sort; will take time.",
  "Neat and ready; looks a two-year-old type.",
  "Plain but correct.",
  "Strong quarters, a touch straight in front.",
  "Athletic walker, still weak.",
];

/**
 * One line on the pedigree and the look of the horse. The sire and dam
 * reading follows the press estimate's trip (which is itself from the
 * pedigree text), the look from the horse's id, so it is stable per lot.
 */
export function lotReading(lot: SaleLot, p: PerceivedAttributes): string {
  const h = hash(lot.horse.id);
  if (!isUnracedLot(lot)) {
    const marks = lot.horse.state.handicap_marks[0];
    const runs = marks?.runs_count ?? 0;
    const wins = marks?.wins ?? 0;
    const rate = runs > 0 ? wins / runs : 0;
    const form =
      wins === 0
        ? "yet to win"
        : rate >= 0.3
          ? "wins his share"
          : rate >= 0.15
            ? "a consistent handicapper"
            : "wins now and then";
    const style = {
      front_runner: "likes to lead",
      prominent: "races handily",
      mid_division: "sits mid-division",
      hold_up: "is held up",
      unknown: "runs his own race",
    }[lot.horse.running_style];
    return `${capital(form)}; ${style}. ${LOOKS[h % LOOKS.length]}`;
  }
  const trip = p.optimal_trip.mean;
  const sire = SIRE_WORDS[trip < 6.5 ? 0 : trip < 9 ? 1 : trip < 12 ? 2 : 3];
  const dam = DAM_WORDS[(h >>> 8) % DAM_WORDS.length];
  return `${sire}; ${dam}. ${LOOKS[h % LOOKS.length]}`;
}
