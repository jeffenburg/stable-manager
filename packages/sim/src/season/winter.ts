import { nextMessageId, yardVoice } from "../racing/messages";
import type { Horse, IsoDate, Message, World } from "../schema";
import { isoWeekday, yearsOld } from "../time/date";
import {
  planOf,
  type RegimeIndex,
  regimeIndex,
  regimeOf,
  regimeToday,
  setRegime,
  winterHoliday,
} from "../training/regimes";
import { buildUp, dayWords, targetOf } from "../training/target";

/** The winter plans' button: turn out the trainer's own that would suit a holiday (7 Dec 2026). */
export const TURN_OUT_ACTION = "turn_out";

/**
 * The winter plans (DESIGN.md §6 "Turned out"; 5 Dec 2026): on the turf review's day the
 * stand-in says who goes out in the paddock, who stays in for the all-weather, and which of
 * the trainer's own would suit a holiday. Pure.
 */
export function winterPlans(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId || !world.player?.reviews?.some((r) => r.date === date)) return world;
  const index = regimeIndex(world, date);
  const yard = index.yards.get(playerId);
  const ours = world.horses
    .filter((h) => h.stable_id === playerId && h.status === "in_training")
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  if (ours.length === 0) return world;
  const busy = (id: string) => index.targets.has(id) || index.runningSoon.has(id);
  const out = ours.filter(
    (h) => planOf(h).mode === "assistant" && winterHoliday(h, yard) && !busy(h.id),
  );
  const mine = holidayInHand(world, index);
  // Those already out in the paddock are neither going out nor staying in.
  const staying = ours.filter(
    (h) => !out.includes(h) && !mine.includes(h) && regimeOf(h).kind !== "turned_out",
  );
  const list = (names: string[]) =>
    names.length <= 1
      ? (names[0] ?? "")
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const paragraphs = [
    out.length > 0
      ? `I'm turning ${list(out.map((h) => h.name))} out for the winter. A few weeks in the paddock does them the world of good; they'll be back in work in February, sooner if one has a target.`
      : null,
    staying.length > 0
      ? `${list(staying.map((h) => h.name))} ${staying.length === 1 ? "stays" : "stay"} in to race on the all-weather.`
      : null,
    mine.length > 0
      ? `${list(mine.map((h) => h.name))} ${mine.length === 1 ? "is" : "are"} in your hands. ${mine.length === 1 ? "That one" : "They"} would suit a holiday too: say the word and I'll turn ${mine.length === 1 ? "it" : "them"} out. A horse out in the paddock comes in when the build-up for a target needs it.`
      : null,
  ].filter((p): p is string => p !== null);
  const voice = yardVoice(world);
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject: "Winter plans",
    body: `${paragraphs.join("\n\n")}${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: null,
    actions: mine.length > 0 ? [TURN_OUT_ACTION] : [],
    read_at: null,
  };
  return { ...world, messages: [...world.messages, message] };
}

/** The trainer's own in training that would suit a holiday, with nothing in view, not yet out. */
function holidayInHand(world: World, index: RegimeIndex) {
  const playerId = world.player_stable_id;
  const yard = playerId ? index.yards.get(playerId) : undefined;
  return world.horses
    .filter(
      (h) =>
        h.stable_id === playerId &&
        h.status === "in_training" &&
        planOf(h).mode === "manual" &&
        regimeOf(h).kind !== "turned_out" &&
        winterHoliday(h, yard) &&
        !index.targets.has(h.id) &&
        !index.runningSoon.has(h.id),
    )
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/**
 * The winter plans' "Turn them out" (7 Dec 2026, the user: "remind the player to turn horses out
 * for the winter"): every horse in the trainer's hands that would suit a holiday goes out in the
 * paddock, still in the trainer's hands. The button goes and the message says who went. Pure.
 */
export function turnOutForWinter(world: World, messageId: string): World {
  const m = world.messages.find((x) => x.id === messageId);
  if (!m?.actions.includes(TURN_OUT_ACTION)) return world;
  const horses = holidayInHand(world, regimeIndex(world, world.current_date));
  let w = world;
  for (const h of horses) w = setRegime(w, h.id, { kind: "turned_out", gallop: null });
  const names = horses.map((h) => h.name);
  const said =
    names.length === 0
      ? "Nothing to turn out: they are out already, or have a run in view."
      : `Turned out: ${names.join(", ")}.`;
  return {
    ...w,
    messages: w.messages.map((x) =>
      x.id === messageId
        ? {
            ...x,
            actions: x.actions.filter((a) => a !== TURN_OUT_ACTION),
            body: `${x.body}\n\n${said}`,
          }
        : x,
    ),
  };
}

/**
 * 1 February (7 Dec 2026): the winter is over, and the yard names any horse of the trainer's own
 * still out in the paddock with nothing in view. Those in the assistant's hands come back in on
 * their own; these do not. No message when there are none. Pure.
 */
export function backFromTheWinter(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId || date.slice(5) !== "02-01") return world;
  const index = regimeIndex(world, date);
  const still = world.horses
    .filter(
      (h) =>
        h.stable_id === playerId &&
        h.status === "in_training" &&
        planOf(h).mode === "manual" &&
        regimeOf(h).kind === "turned_out" &&
        !index.targets.has(h.id),
    )
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  if (still.length === 0) return world;
  const voice = yardVoice(world);
  const names = still.map((h) => h.name);
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject: "Back from the paddock?",
    body: `The winter's done. ${list} ${still.length === 1 ? "is" : "are"} still out in the paddock and in your hands, with nothing aimed at. The turf starts at the end of March: aim ${still.length === 1 ? "it" : "them"} at a race and ${still.length === 1 ? "it comes" : "they come"} in when the build-up needs it, or hand ${still.length === 1 ? "it" : "them"} to me and I'll bring ${still.length === 1 ? "it" : "them"} back into work now.${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: still.length === 1 ? (still[0]?.id ?? null) : null,
    actions: [],
    read_at: null,
  };
  return { ...world, messages: [...world.messages, message] };
}

/** The rolling Monday note on the horses out in the paddock (7 Dec 2026). */
export const PADDOCK_SUBJECT = "In the paddock";

/**
 * Monday's paddock note (7 Dec 2026, the user: "weekly updates on horses who are turned out"):
 * one line per horse of ours out in the paddock, how it is and when it comes back in (for its
 * target, in February with the assistant, or when the trainer says). One note at a time: this
 * week's replaces last week's. Nothing when none are out. Reads perceived state only. Pure.
 */
export function paddockWeek(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId || isoWeekday(date) !== 1) return world;
  const index = regimeIndex(world, date);
  // Today's regime: the assistant's choice for those in its hands, the trainer's for the rest.
  const out = world.horses
    .filter(
      (h) =>
        h.stable_id === playerId &&
        h.status === "in_training" &&
        regimeToday(h, world, date, index).regime.kind === "turned_out",
    )
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  if (out.length === 0) return world;
  const races = new Map(world.races.map((r) => [r.id, r]));
  const lines = out.map((h) => `${h.name}: ${paddockLine(h, world, date, index, races)}`);
  const voice = yardVoice(world);
  const kept = world.messages.filter(
    (m) => !(m.kind === "yard_note" && m.subject === PADDOCK_SUBJECT),
  );
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject: PADDOCK_SUBJECT,
    body: `${lines.join("\n\n")}${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: out.length === 1 ? (out[0]?.id ?? null) : null,
    actions: [],
    read_at: null,
  };
  return { ...world, messages: [...kept, message] };
}

function paddockLine(
  h: Horse,
  world: World,
  date: IsoDate,
  index: RegimeIndex,
  races: Map<string, World["races"][number]>,
): string {
  const she = h.sex === "filly" || h.sex === "mare";
  const pro = she ? "she" : "he";
  const obj = she ? "her" : "him";
  const s = h.state;
  const how =
    s.fatigue > 30
      ? "still getting over the season"
      : s.freshness >= 90
        ? "as fresh as paint"
        : s.freshness >= 70
          ? "freshening up nicely"
          : "a bit jaded yet, the rest will do " + obj + " good";
  const growing = yearsOld(h.dob, date) < 3.4 ? `, and growing into ${obj}self` : "";
  const target = targetOf(h);
  const race = target ? races.get(target) : undefined;
  let when: string;
  if (race) {
    const b = buildUp(h, world, date, index);
    const comesIn = b?.days.find((d) => d.kind !== "turned_out")?.date;
    when = comesIn
      ? `${pro} comes in on ${dayWords(comesIn)} to start the build-up for the ${race.name}.`
      : `${pro}'s aimed at the ${race.name}.`;
  } else if (planOf(h).mode === "assistant") {
    // November to January the winter still has weeks to run; from February, back now.
    const md = date.slice(5);
    when = md >= "11-01" || md < "02-01" ? `back in work in February.` : `back in work this week.`;
  } else {
    when = `in your hands: aim ${obj} at a race and ${pro} comes in when the build-up needs it.`;
  }
  return `${how}${growing}. ${when.charAt(0).toUpperCase()}${when.slice(1)}`;
}
