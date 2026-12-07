import {
  daysBetween,
  formFor,
  type Horse,
  horseTypeCode,
  type Person,
  racingAge,
  type World,
} from "@stable/sim";
import { formatDayMonth, formatShortDate } from "./format";

/** Horse-level display helpers. Perceived attributes only; the hidden layer never reaches the app. */

export const SEX_LETTER: Record<Horse["sex"], string> = {
  colt: "c",
  filly: "f",
  gelding: "g",
  horse: "h",
  mare: "m",
};

/** "3 f" */
export function ageSex(horse: Horse, currentDate: string): string {
  return `${racingAge(horse.dob, currentDate)} ${SEX_LETTER[horse.sex]}`;
}

/** The GB flat mark, or null while unraced / unassessed. */
export function flatMark(horse: Horse): number | null {
  return (
    horse.state.handicap_marks.find((m) => m.jurisdiction === "GB" && m.code === "flat")?.mark ??
    null
  );
}

export function typeCode(horse: Horse) {
  return horseTypeCode(horse.perceived_attributes);
}

/** "Mrs J. Hartley" style is for later; for now "J. Hartley". */
export function ownerName(world: World, horse: Horse): string {
  const owner: Person | undefined = world.people.find((p) => p.id === horse.owner_id);
  return owner ? `${owner.first_name.charAt(0)}. ${owner.last_name}` : "—";
}

/**
 * The profile's owner line (7 Dec 2026): "Owned by you" for a horse the player owns, else
 * "Owned by J. Smith", and for another yard's horse who trains it.
 */
export function ownerLine(world: World, horse: Horse): string {
  const player = world.stables.find((s) => s.id === world.player_stable_id);
  const mine = player !== undefined && horse.owner_id === player.trainer_person;
  const owner = mine ? "Owned by you" : `Owned by ${ownerName(world, horse)}`;
  if (horse.stable_id === world.player_stable_id || !horse.stable_id) return owner;
  const trainer = world.stables.find((s) => s.id === horse.stable_id);
  return trainer ? `${owner} · trained by ${trainer.name}` : owner;
}

export type NextRun =
  | { kind: "injured"; text: string }
  | { kind: "ran"; text: string; daysAgo: number }
  | { kind: "today"; text: string; race_id: string }
  | { kind: "entered"; text: string; date: string; race_id: string }
  | { kind: "none"; text: string };

/**
 * The Yard's Next column (DESIGN.md §14): a run in the last two days ("Ran · 2nd",
 * "Ran Sat · 2nd"), else the next live entry ("Today", "Sat", "12 May"), else nothing.
 */
export function nextRun(horse: Horse, world: World): NextRun {
  const injury = horse.state.injuries[0];
  if (injury)
    return { kind: "injured", text: `Inj ${Math.max(1, Math.ceil(injury.days_out / 7))}w` };
  const today = world.current_date;
  const last = formFor(world, horse.id)[0];
  if (last) {
    const ago = daysBetween(last.date, today);
    if (ago >= 0 && ago <= 2) {
      const placing = last.position === 1 ? "won" : ordinal(last.position);
      const when = ago === 0 ? "" : ` ${formatShortDate(last.date).slice(0, 3)}`;
      return { kind: "ran", text: `Ran${when} · ${placing}`, daysAgo: ago };
    }
  }
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const races = new Map(world.races.map((r) => [r.id, r]));
  const next = world.entries
    .filter((e) => e.horse_id === horse.id && e.withdrawn_reason === null)
    .map((e) => {
      const race = races.get(e.race_id);
      return {
        race_id: e.race_id,
        date: race ? (fixtures.get(race.fixture_id) ?? "") : "",
        status: race?.status,
      };
    })
    .filter((x) => x.date >= today && x.status !== "run")
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (next) {
    if (next.date === today) return { kind: "today", text: "Today", race_id: next.race_id };
    const days = daysBetween(today, next.date);
    const text = days < 7 ? formatShortDate(next.date).slice(0, 3) : formatDayMonth(next.date);
    return { kind: "entered", text, date: next.date, race_id: next.race_id };
  }
  return { kind: "none", text: "—" };
}

/** Sort key for "Next run": today first, then entries by date, then recent runs, then the rest. */
export function nextRunSortKey(horse: Horse, world: World): string {
  const n = nextRun(horse, world);
  switch (n.kind) {
    case "today":
      return "0";
    case "entered":
      return `1${n.date}`;
    case "ran":
      return `2${n.daysAgo}`;
    case "injured":
      return "4";
    default:
      return "3";
  }
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  const s = n % 10;
  return `${n}${s === 1 ? "st" : s === 2 ? "nd" : s === 3 ? "rd" : "th"}`;
}
