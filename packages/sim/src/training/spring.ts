import { updateWithReading } from "../perception/learn";
import { nextMessageId, yardVoice } from "../racing/messages";
import { createRng } from "../rng";
import type { Horse, IsoDate, Message, PerceivedAttributes, World } from "../schema";
import { isoWeekday, racingAge } from "../time/date";
import { yardAssistant } from "./assistant-effects";
import { type RegimeIndex, regimeIndex, regimeToday } from "./regimes";

/**
 * The spring report: has it trained on? (7 Dec 2026; the user asked for "the train-on revealer"
 * after the winter had no hook.) Over the winter from two to three each horse's potential is
 * re-drawn against its crop (`DEVELOPMENT.trainOn`), unseen. In the spring the yard finds out:
 * the first Monday from 1 February that a three-year-old of ours is in proper work (work or
 * strong work), or on the last Mondays before the turf for one that never was, the morning's
 * work is a good look at it. The yard reads speed, acceleration, cruising and stamina off it
 * (one reading each, truth plus noise, the noise wider under a poorer assistant), its estimates
 * move as after a gallop, and a note says how the horse worked against what the yard expected
 * of it: the gap between the readings and the yard's read before them is the winter's change,
 * as well as the yard can see it. Once a year per horse. Reads the truth only through the
 * readings, as every observation does. Pure.
 */

export const SPRING = {
  /** The reports run on Mondays from this month-day to the turf. */
  from: "02-01",
  until: "04-07",
  /** From this month-day a three-year-old in any work (not out, not on box rest) is looked at. */
  catchAll: "03-22",
  /** The reading's spread at an advice of 50, scaled by (1.5 − advice / 100). */
  obsSd: 5,
  /** A band never narrows below this from a morning's work. */
  floorSd: 3,
  /** Points of the running attributes' mean gap that earn each word. */
  well: 5,
  better: 2,
  /** Points stamina reads above speed (or below) to say the horse wants further (or is quicker). */
  tripTilt: 4,
} as const;

export const SPRING_SUBJECT = "Spring report";

const RUNNING = ["speed", "acceleration", "cruising", "stamina"] as const;

export function springReports(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  const md = date.slice(5);
  if (!playerId || isoWeekday(date) !== 1 || md < SPRING.from || md > SPRING.until) return world;
  const year = date.slice(0, 4);
  const reported = new Set(
    world.messages
      .filter((m) => m.subject.startsWith(SPRING_SUBJECT) && m.date.startsWith(`${year}-`))
      .map((m) => m.horse_id),
  );
  const index = regimeIndex(world, date);
  const due = world.horses.filter(
    (h) =>
      h.stable_id === playerId &&
      h.status === "in_training" &&
      racingAge(h.dob, date) === 3 &&
      !reported.has(h.id) &&
      inWork(h, world, date, index, md >= SPRING.catchAll),
  );
  if (due.length === 0) return world;
  const asst = yardAssistant(world);
  const obsSd = SPRING.obsSd * (1.5 - (asst?.advice ?? 50) / 100);
  const voice = yardVoice(world);
  let w = world;
  const changed = new Map<string, Horse>();
  const messages: Message[] = [];
  for (const h of due.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const rng = createRng(`${world.seed}/spring:${h.id}:${year}`);
    const p = h.perceived_attributes;
    const next: PerceivedAttributes = { ...p };
    const gap: Record<(typeof RUNNING)[number], number> = {
      speed: 0,
      acceleration: 0,
      cruising: 0,
      stamina: 0,
    };
    for (const k of RUNNING) {
      const reading = h.true_attributes[k] + rng.fork(k).normal(0, obsSd);
      gap[k] = reading - p[k].mean;
      next[k] = updateWithReading(p[k], reading, obsSd, SPRING.floorSd, 1, 100);
    }
    changed.set(h.id, { ...h, perceived_attributes: next });
    const level = RUNNING.reduce((s, k) => s + gap[k], 0) / RUNNING.length;
    messages.push({
      id: nextMessageId({ ...w, messages: [...w.messages, ...messages] }),
      stable_id: playerId,
      date,
      kind: "yard_note",
      from_person: voice?.id ?? null,
      subject: `${SPRING_SUBJECT}: ${h.name}`,
      body: `${springWords(h, level, gap.stamina - gap.speed)}${voice ? `\n\n— ${voice.first_name}` : ""}`,
      race_id: null,
      horse_id: h.id,
      actions: [],
      read_at: null,
    });
  }
  w = {
    ...w,
    horses: w.horses.map((h) => changed.get(h.id) ?? h),
    messages: [...w.messages, ...messages],
  };
  return w;
}

function inWork(h: Horse, world: World, date: IsoDate, index: RegimeIndex, any: boolean): boolean {
  const kind = regimeToday(h, world, date, index).regime.kind;
  if (kind === "work" || kind === "strong_work") return true;
  return any && kind !== "turned_out" && kind !== "box_rest";
}

/** The note: how the horse worked against what the yard expected, and a word on the trip. */
export function springWords(h: Horse, level: number, staminaOverSpeed: number): string {
  const she = h.sex === "filly" || h.sex === "mare";
  const pro = she ? "she" : "he";
  const Pro = she ? "She" : "He";
  const kind = she ? "filly" : h.sex === "gelding" ? "horse" : "colt";
  const verdict =
    level >= SPRING.well
      ? `${h.name} has done really well over the winter. ${Pro} worked this morning like a better ${kind} than I'd thought; I'd be thinking big.`
      : level >= SPRING.better
        ? `${h.name} has trained on. ${Pro}'s stronger, and ${pro} worked well this morning: a bit better than I expected.`
        : level > -SPRING.better
          ? `${h.name} looks much as ${pro} was. ${Pro} worked fine this morning; no better, no worse than I expected.`
          : level > -SPRING.well
            ? `${h.name} hasn't come on as I'd hoped. ${Pro} worked all right this morning, but not as well as I expected.`
            : `I'm not sure ${h.name} has trained on. ${Pro} was disappointing this morning; we may have to lower our sights.`;
  const trip =
    staminaOverSpeed >= SPRING.tripTilt
      ? ` ${Pro} looks to want further now.`
      : staminaOverSpeed <= -SPRING.tripTilt
        ? ` ${Pro}'s quicker than ever: I'd keep ${she ? "her" : "him"} sharp.`
        : "";
  return `${verdict}${trip}`;
}
