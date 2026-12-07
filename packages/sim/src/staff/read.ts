import { STAFF_WAGE } from "../generate/person";
import { createRng, type Rng } from "../rng";
import type { Band, IsoDate, Staff, StaffRead, World } from "../schema";
import { daysBetween, parseIsoDate, yearsOld } from "../time/date";
import { ABOUT_GOOD, ABOUT_PLAIN, ABOUT_POOR, VOICE_WORD, type Voice } from "./words";

/**
 * The yard's read of its staff (DESIGN.md §9 "The staff page, hiring…"; brief 6.8 part B,
 * 5 Dec 2026): each attribute a band that narrows as they work for us, its middle settling on
 * the truth; the voice a word; a line about them in a colleague's words. Pure.
 */
export const STAFF = {
  /** The band a member of staff from the start is read with, and an applicant's CV. */
  startSd: 10,
  applicantSd: 15,
  /** The CV's middles are this far off the truth (sd), a flattering reference lifts them. */
  cvNoise: 8,
  flatterLift: 6,
  /** The band halves every this many days in the yard, never under the floor. */
  halfLifeDays: 120,
  minSd: 3,
  /** An interview question: the band × this, its middle the same share nearer the truth. */
  interviewShrink: 0.5,
  /** Voice bands. */
  quietBelow: 35,
  chattyAbove: 65,
  /** A day in the yard and the voice is known. */
  voiceDays: 7,
} as const;

/** The attributes shown as stars, by role. */
export const STAFF_STARRED: Record<Staff["attributes"]["staff_role"], readonly string[]> = {
  assistant_trainer: ["judgement", "management", "horsemanship"],
  head_lad: ["horsemanship", "attention"],
  work_rider: ["feel", "communication"],
  travelling_head: ["organisation"],
  stable_hand: ["diligence"],
  vet: ["diagnostics"],
  farrier: ["craft"],
  physio: ["craft"],
  secretary: ["efficiency"],
};

export const STAFF_ATTR_LABEL: Record<string, string> = {
  judgement: "Judgement",
  management: "Management",
  horsemanship: "Horsemanship",
  attention: "Attention",
  feel: "Feel",
  communication: "Reports",
  organisation: "Organisation",
  diligence: "Diligence",
  diagnostics: "Diagnostics",
  craft: "Craft",
  efficiency: "Efficiency",
};

export const STAFF_ROLE_LABEL: Record<Staff["attributes"]["staff_role"], string> = {
  assistant_trainer: "Assistant trainer",
  head_lad: "Head lad",
  work_rider: "Work rider",
  travelling_head: "Travelling head lad",
  stable_hand: "Stable hand",
  vet: "Vet",
  farrier: "Farrier",
  physio: "Physio",
  secretary: "Secretary",
};

/** A role's order on the staff page. */
export const STAFF_ROLE_ORDER: readonly Staff["attributes"]["staff_role"][] = [
  "assistant_trainer",
  "head_lad",
  "secretary",
  "travelling_head",
  "work_rider",
  "stable_hand",
  "vet",
  "farrier",
  "physio",
];

/** One true attribute by name (0 when the role has no such attribute). */
export function staffAttr(p: Staff, key: string): number {
  const v = (p.attributes as unknown as Record<string, unknown>)[key];
  return typeof v === "number" ? v : 0;
}

/** Points to stars, in halves: 20 is one star, 55 three, 90 five. */
export function staffStars(points: number): number {
  const s = 1 + (4 * (points - 20)) / 70;
  return Math.max(1, Math.min(5, Math.round(s * 2) / 2));
}

/** A seeded normal draw for a person and an attribute, the same every time. */
function z(seed: string, id: string, key: string): number {
  return createRng(`${seed}/staff-read:${id}:${key}`).normal(0, 1);
}

/** The read a person has when the yard never wrote one down: the start's, on the first day. */
export function defaultRead(world: World, p: Staff): StaffRead {
  const attrs: Record<string, Band> = {};
  for (const key of STAFF_STARRED[p.attributes.staff_role]) {
    attrs[key] = {
      mid: clampPoints(staffAttr(p, key) + z(world.seed, p.id, key) * STAFF.startSd * 0.6),
      sd: STAFF.startSd,
    };
  }
  return { on: world.fixtures[0]?.date ?? world.current_date, attrs, voice_known: true };
}

function clampPoints(x: number): number {
  return Math.max(1, Math.min(100, Math.round(x * 10) / 10));
}

/** A band as it stands `days` after it was written: narrower, its middle nearer the truth. */
export function narrowed(band: Band, truth: number, days: number): Band {
  const sd = Math.max(STAFF.minSd, band.sd * 0.5 ** (Math.max(0, days) / STAFF.halfLifeDays));
  const share = band.sd > 0 ? sd / band.sd : 1;
  return { mid: truth + (band.mid - truth) * share, sd };
}

export interface StaffBand {
  key: string;
  label: string;
  /** Points: the read's low end, middle and high end. */
  lo: number;
  mid: number;
  hi: number;
  /** Stars at each end. */
  starsLo: number;
  starsHi: number;
}

/** Bands to what the page shows. */
export function bandsOf(p: Staff, attrs: Record<string, Band>): StaffBand[] {
  return STAFF_STARRED[p.attributes.staff_role].flatMap((key) => {
    const b = attrs[key];
    if (!b) return [];
    const lo = Math.max(1, b.mid - b.sd);
    const hi = Math.min(100, b.mid + b.sd);
    return [
      {
        key,
        label: STAFF_ATTR_LABEL[key] ?? key,
        lo: Math.round(lo),
        mid: Math.round(b.mid),
        hi: Math.round(hi),
        starsLo: staffStars(lo),
        starsHi: staffStars(hi),
      },
    ];
  });
}

/** The yard's read of one of its people today. */
export function staffRead(world: World, p: Staff, date: IsoDate = world.current_date): StaffBand[] {
  const read = p.read ?? defaultRead(world, p);
  const days = daysBetween(read.on, date);
  const attrs: Record<string, Band> = {};
  for (const [key, band] of Object.entries(read.attrs)) {
    attrs[key] = narrowed(band, staffAttr(p, key), days);
  }
  return bandsOf(p, attrs);
}

/** Voice: quiet, straight or chatty. */
export function voiceOf(p: Staff): Voice {
  const v = p.attributes.staff_role === "assistant_trainer" ? (p.attributes.voice ?? 50) : 50;
  return v < STAFF.quietBelow ? "quiet" : v > STAFF.chattyAbove ? "chatty" : "straight";
}

/** The voice as a word, once the yard knows it; null before. */
export function voiceWord(world: World, p: Staff): string | null {
  if (p.attributes.staff_role !== "assistant_trainer") return null;
  const read = p.read ?? defaultRead(world, p);
  const known = read.voice_known || daysBetween(read.on, world.current_date) >= STAFF.voiceDays;
  return known ? VOICE_WORD[voiceOf(p)] : null;
}

/** The wage a month a person thinks they are worth. */
export function expectedWage(p: Staff): number {
  const a = p.attributes;
  if (a.staff_role === "assistant_trainer") {
    const q = (a.judgement + a.management + (a.horsemanship ?? 50)) / 3;
    return Math.round((STAFF_WAGE.assistant_trainer * (0.4 + (1.2 * q) / 100)) / 50) * 50;
  }
  const keys = STAFF_STARRED[a.staff_role];
  const q = keys.reduce((s, k) => s + staffAttr(p, k), 0) / Math.max(1, keys.length);
  return Math.round((STAFF_WAGE[a.staff_role] * (0.8 + (0.4 * q) / 100)) / 50) * 50;
}

/** The yard's people, the assistant first. */
export function ourStaff(world: World): Staff[] {
  const order = new Map(STAFF_ROLE_ORDER.map((r, i) => [r, i]));
  return world.people
    .filter((p): p is Staff => p.role === "staff" && p.stable_id === world.player_stable_id)
    .sort(
      (a, b) =>
        (order.get(a.attributes.staff_role) ?? 9) - (order.get(b.attributes.staff_role) ?? 9) ||
        a.id.localeCompare(b.id),
    );
}

/** Age in whole years, as a person gives it (6 Dec 2026: the staff page had shown "58.50…"). */
export function ageOf(p: Staff, date: IsoDate): number {
  return Math.floor(yearsOld(p.dob, date));
}

function pickFrom(rng: Rng, pool: readonly string[]): string {
  return pool[rng.int(0, pool.length - 1)] ?? pool[0] ?? "";
}

/**
 * A line about someone in a colleague's words: the head lad's about everyone else, the
 * assistant's (or with none the secretary's) about the head lad. From the yard's read, never
 * the truth. Null when there is nobody to say it.
 */
export function staffAbout(world: World, p: Staff): { line: string; by: Staff | null } {
  const staff = ourStaff(world);
  const role = (r: string) => staff.find((s) => s.attributes.staff_role === r) ?? null;
  const by =
    p.attributes.staff_role === "head_lad"
      ? (role("assistant_trainer") ?? role("secretary"))
      : role("head_lad");
  const bands = staffRead(world, p);
  const rng = createRng(`${world.seed}/staff-about:${p.id}`);
  const best = [...bands].sort((a, b) => b.mid - a.mid)[0];
  const worst = [...bands].sort((a, b) => a.mid - b.mid)[0];
  const parts: string[] = [];
  if (best && best.mid >= 62) parts.push(pickFrom(rng.fork("good"), ABOUT_GOOD[best.key] ?? []));
  if (worst && worst.mid <= 38) parts.push(pickFrom(rng.fork("poor"), ABOUT_POOR[worst.key] ?? []));
  if (parts.length === 0) parts.push(pickFrom(rng.fork("plain"), ABOUT_PLAIN));
  return { line: parts.join(" "), by: by && by.id !== p.id ? by : null };
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "14 June" */
export function dayMonth(iso: IsoDate): string {
  const d = parseIsoDate(iso);
  return `${d.day} ${MONTHS[d.month - 1]}`;
}

/** "£3,200" */
export function pounds(n: number): string {
  return `£${Math.round(n).toLocaleString("en-GB")}`;
}

/** Fill {placeholders}; unknown ones stay as they are. */
export function fillIn(line: string, fill: Record<string, string>): string {
  return line.replace(/\{(\w+)\}/g, (m, k: string) => fill[k] ?? m);
}

/** One line from a pool, filled. */
export function pickLineFrom(
  rng: Rng,
  pool: readonly string[],
  fill: Record<string, string>,
): string {
  return fillIn(pickFrom(rng, pool), fill);
}
