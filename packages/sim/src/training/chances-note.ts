import { nextMessageId, yardVoice } from "../racing/messages";
import type { IsoDate, Message, World } from "../schema";
import { daysBetween, isoWeekday } from "../time/date";
import { CHANCES, whereCanWin } from "./aftermath";
import { regimeIndex, regimeToday } from "./regimes";
import { targetOf } from "./target";

/** The rolling Monday note on where an idle horse of ours could win (7 Dec 2026). */
export const CHANCES_SUBJECT = "Where they could win";

/**
 * Mondays (DESIGN.md §6 "Where can she win?"; 7 Dec 2026): a nudge, not a plan. For at most two
 * horses of ours doing nothing (in training, not out in the paddock, no entry, no target, no run
 * for three weeks), the yard names the one race it likes and its best reason; the race finder
 * has the rest. One note at a time: this week's replaces last week's. Nothing when none are
 * idle or nothing suits. Pure.
 */
export function chancesWeek(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId || isoWeekday(date) !== 1) return world;
  const index = regimeIndex(world, date);
  const entered = new Set(
    world.entries.filter((e) => e.withdrawn_reason === null).map((e) => e.horse_id),
  );
  const lastRun = new Map<string, IsoDate>();
  for (const r of world.runs) {
    const was = lastRun.get(r.horse_id);
    if (!was || r.date > was) lastRun.set(r.horse_id, r.date);
  }
  const idleFor = (id: string) => {
    const last = lastRun.get(id);
    return last ? daysBetween(last, date) : Number.POSITIVE_INFINITY;
  };
  const idle = world.horses
    .filter(
      (h) =>
        h.stable_id === playerId &&
        h.status === "in_training" &&
        !entered.has(h.id) &&
        targetOf(h) === null &&
        idleFor(h.id) >= CHANCES.idleDays &&
        regimeToday(h, world, date, index).regime.kind !== "turned_out",
    )
    .sort((a, b) => idleFor(b.id) - idleFor(a.id) || (a.id < b.id ? -1 : 1));
  const lines: string[] = [];
  let horseId: string | null = null;
  for (const h of idle) {
    if (lines.length >= CHANCES.noteHorses) break;
    const best = whereCanWin(world, h)[0];
    if (!best) continue;
    horseId = lines.length === 0 ? h.id : null;
    lines.push(
      `${h.name}: the ${best.race.name} at ${best.track.replace(/ \(.*\)$/, "")}, ${dayMonth(best.date)}. ${best.angles[0] ?? ""}.`,
    );
  }
  const kept = world.messages.filter(
    (m) => !(m.kind === "yard_note" && m.subject === CHANCES_SUBJECT),
  );
  if (lines.length === 0) {
    return kept.length === world.messages.length ? world : { ...world, messages: kept };
  }
  const voice = yardVoice(world);
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject: CHANCES_SUBJECT,
    body: `${lines.join("\n\n")}\n\nWhere can they win? has more, from each one's race finder.${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: horseId,
    actions: [],
    read_at: null,
  };
  return { ...world, messages: [...kept, message] };
}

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

function dayMonth(iso: IsoDate): string {
  return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ""}`;
}
