import { emptyFlow, type MoneyFlow, move } from "../money/money";
import { createRng } from "../rng";
import type { Entry, IsoDate, Jockey, Message, Retainer, World } from "../schema";
import { type Standing, standingOf } from "./booking";
import { unavailableOn } from "./jockeys";
import { nextMessageId } from "./messages";
import { perceivedMark } from "./placing";

/**
 * Retainers (DESIGN.md §7 "Booking a jockey"; brief 6.8 part A §4, 5 Dec 2026): first or second
 * call on a rider to 31 December, agreed at any time in one round of negotiation, the season's
 * fee charged a twelfth a month. The retained rider is booked automatically, knows every horse
 * in the yard, warms to it twice as fast and tips a rival horse once a month. Pure.
 */
export const RETAINER = {
  /** A season's first-call fee by standing: low, asking, high. */
  band: {
    elite: [40_000, 55_000, 70_000],
    good: [10_000, 14_000, 18_000],
    journeyman: [3_000, 4_500, 6_000],
    apprentice: [1_500, 2_200, 3_000],
  } as Record<Standing, readonly [number, number, number]>,
  /** Second call: this share of first. */
  secondShare: 0.4,
  /** A rider is cold on a yard below this relationship and will not sign. */
  coldBelow: -30,
  /** Passed over this many times for a ride they could have had, a retained rider asks to go. */
  passedOverLimit: 3,
} as const;

export type Call = Retainer["call"];

function round100(x: number): number {
  return Math.round(x / 100) * 100;
}

/** The fee band for a call on this rider: low, the agent's asking price, high. */
export function retainerBand(j: Jockey, call: Call): [number, number, number] {
  const [lo, ask, hi] = RETAINER.band[standingOf(j)];
  const k = call === "first" ? 1 : RETAINER.secondShare;
  return [round100(lo * k), round100(ask * k), round100(hi * k)];
}

/** The months of a season left from a date, this one included (signing in June: seven). */
export function monthsLeft(date: IsoDate): number {
  return 13 - Number(date.slice(5, 7));
}

/** A rider's live retainers on a date. */
export function retainersOf(j: Jockey, date: IsoDate): Retainer[] {
  return (j.retainers ?? []).filter((r) => r.from <= date && r.ends >= date);
}

/** The rider with first (or second) call to a yard on a date, if any. */
export function retainedBy(
  world: World,
  stableId: string,
  call: Call,
  date: IsoDate = world.current_date,
): Jockey | null {
  return (
    world.people.find(
      (p): p is Jockey =>
        p.role === "jockey" &&
        !p.retired_on &&
        retainersOf(p, date).some((r) => r.stable_id === stableId && r.call === call),
    ) ?? null
  );
}

/** What the player may offer this rider: which calls, and why not. */
export function retainerOptions(
  world: World,
  jockeyId: string,
): { calls: Call[]; why: string | null } {
  const j = world.people.find((p): p is Jockey => p.role === "jockey" && p.id === jockeyId);
  const playerId = world.player_stable_id;
  if (!j || !playerId) return { calls: [], why: "Not a rider we know." };
  const live = retainersOf(j, world.current_date);
  if (live.some((r) => r.stable_id === playerId))
    return { calls: [], why: "Already retained by us." };
  const firstElsewhere = live.some((r) => r.call === "first");
  const secondElsewhere = live.some((r) => r.call === "second");
  const calls: Call[] = [];
  const tierOk = standingOf(j) !== "elite" || (world.player?.tier ?? "licensed") !== "licensed";
  if (!firstElsewhere && tierOk) calls.push("first");
  if (!secondElsewhere) calls.push("second");
  const why = firstElsewhere
    ? "First call belongs to another yard; second call only."
    : !tierOk
      ? "Elite riders take first call only from an Established yard or better."
      : null;
  return { calls, why };
}

export type OfferAnswer =
  | { kind: "accepted"; world: World }
  | { kind: "counter"; fee: number; reason: string }
  | { kind: "declined"; reason: string };

/** Sign the retainer: the rider is ours from today to 31 December, this month's twelfth paid. */
function sign(
  world: World,
  j: Jockey,
  call: Call,
  fee: number,
  date: IsoDate,
  flow: MoneyFlow,
): World {
  const playerId = world.player_stable_id as string;
  const retainer: Retainer = {
    stable_id: playerId,
    call,
    fee,
    from: date,
    ends: `${date.slice(0, 4)}-12-31`,
    passed_over: 0,
  };
  let w: World = {
    ...world,
    people: world.people.map((p) =>
      p.id === j.id && p.role === "jockey"
        ? { ...p, retainers: [...(p.retainers ?? []), retainer] }
        : p,
    ),
  };
  w = move(
    w,
    {
      stable_id: playerId,
      date,
      category: "retainer",
      amount: -round100(fee / 12),
      counterparty: j.id,
      note: `Retainer: ${j.first_name} ${j.last_name}, ${call} call (${MONTH[Number(date.slice(5, 7)) - 1]})`,
    },
    flow,
  );
  const rng = createRng(`${world.seed}/retainer-signed:${j.id}:${date}`);
  return {
    ...w,
    messages: [
      ...w.messages,
      agentNote(
        w,
        j,
        date,
        `${j.last_name} signs: ${call} call`,
        pickLine(rng, SIGNED, j, call, fee),
      ),
    ],
  };
}

/**
 * The player's offer (DESIGN.md §7): one round. At or above the asking price, yes; within the
 * band below it, a counter at the asking price; below the band, or from a yard the rider is cold
 * on, no. `acceptCounter` takes a counter already made.
 */
export function offerRetainer(
  world: World,
  jockeyId: string,
  call: Call,
  fee: number,
  date: IsoDate = world.current_date,
  flow: MoneyFlow = emptyFlow(),
): OfferAnswer {
  const j = world.people.find((p): p is Jockey => p.role === "jockey" && p.id === jockeyId);
  if (!j) return { kind: "declined", reason: "Not a rider we know." };
  const { calls, why } = retainerOptions(world, jockeyId);
  if (!calls.includes(call)) return { kind: "declined", reason: why ?? "Not available." };
  if (j.relationship_to_player < RETAINER.coldBelow)
    return { kind: "declined", reason: "Not after the way things have gone between us." };
  const [lo, ask] = retainerBand(j, call);
  if (fee >= ask) return { kind: "accepted", world: sign(world, j, call, fee, date, flow) };
  if (fee >= lo)
    return {
      kind: "counter",
      fee: ask,
      reason: `${j.last_name} would do it for £${ask.toLocaleString("en-GB")} a season.`,
    };
  return { kind: "declined", reason: "Not for that. Not close." };
}

/** Take the agent's counter: signed at the asking price. */
export function acceptRetainerCounter(
  world: World,
  jockeyId: string,
  call: Call,
  date: IsoDate = world.current_date,
  flow: MoneyFlow = emptyFlow(),
): World {
  const j = world.people.find((p): p is Jockey => p.role === "jockey" && p.id === jockeyId);
  if (!j || !retainerOptions(world, jockeyId).calls.includes(call)) return world;
  return sign(world, j, call, retainerBand(j, call)[1], date, flow);
}

/** End our retainer with a rider (released, or asked to go). */
export function releaseRetainer(
  world: World,
  jockeyId: string,
  date: IsoDate,
  why: "released" | "asked",
): World {
  const playerId = world.player_stable_id;
  const j = world.people.find((p): p is Jockey => p.role === "jockey" && p.id === jockeyId);
  if (!j || !playerId) return world;
  const w: World = {
    ...world,
    people: world.people.map((p) =>
      p.id === jockeyId && p.role === "jockey"
        ? {
            ...p,
            relationship_to_player: Math.max(
              -100,
              p.relationship_to_player - (why === "released" ? 5 : 10),
            ),
            retainers: (p.retainers ?? []).filter((r) => r.stable_id !== playerId),
          }
        : p,
    ),
  };
  const rng = createRng(`${world.seed}/retainer-end:${jockeyId}:${date}`);
  return {
    ...w,
    messages: [
      ...w.messages,
      agentNote(
        w,
        j,
        date,
        why === "asked" ? `${j.last_name} asks to be released` : `${j.last_name} released`,
        pickLine(rng, why === "asked" ? ASKED_GO : RELEASED, j, "first", 0),
      ),
    ],
  };
}

/**
 * Each day: our first-call rider (and, at declarations, our second-call one) is booked for our
 * runners without a rider, where they can do the weight and are free that day.
 */
export function retainedBookings(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId) return world;
  const first = retainedBy(world, playerId, "first", date);
  const second = retainedBy(world, playerId, "second", date);
  if (!first && !second) return world;
  const races = new Map(world.races.map((r) => [r.id, r]));
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  // Who is riding where that day, from the bookings so far.
  const busy = new Map<string, Set<string>>();
  for (const e of world.entries) {
    if (e.withdrawn_reason !== null || !e.jockey_person) continue;
    const f = fixtures.get(races.get(e.race_id)?.fixture_id ?? "");
    if (!f) continue;
    const key = `${e.jockey_person}/${f.date}`;
    busy.set(key, new Set([...(busy.get(key) ?? []), f.id]));
  }
  const freeFor = (j: Jockey, e: Entry) => {
    const f = fixtures.get(races.get(e.race_id)?.fixture_id ?? "");
    if (!f) return false;
    if ((e.weight_lb ?? 133) < j.attributes.riding_weight) return false;
    if (unavailableOn(j, f.date)) return false;
    const at = busy.get(`${j.id}/${f.date}`);
    if (at && !at.has(f.id)) return false;
    return !world.entries.some(
      (x) =>
        x.race_id === e.race_id &&
        x.jockey_person === j.id &&
        x.id !== e.id &&
        x.withdrawn_reason === null,
    );
  };
  let changed = false;
  const entries = world.entries.map((e) => {
    if (
      e.stable_id !== playerId ||
      e.declared ||
      e.jockey_person ||
      e.booking ||
      e.withdrawn_reason !== null
    )
      return e;
    const race = races.get(e.race_id);
    if (!race || race.status === "run" || race.status === "abandoned") return e;
    const declaring = race.status === "entries_closed" && race.decs_close_at <= date;
    const pick =
      first && freeFor(first, e)
        ? first
        : second && declaring && freeFor(second, e)
          ? second
          : null;
    if (!pick) return e;
    changed = true;
    const f = fixtures.get(race.fixture_id);
    if (f) {
      const key = `${pick.id}/${f.date}`;
      busy.set(key, new Set([...(busy.get(key) ?? []), f.id]));
    }
    return { ...e, jockey_person: pick.id };
  });
  return changed ? { ...world, entries } : world;
}

/** The player booked someone else when our retained rider was free: count it, and three is too many. */
export function passedOver(world: World, entryId: string, bookedId: string, date: IsoDate): World {
  const playerId = world.player_stable_id;
  const entry = world.entries.find((e) => e.id === entryId);
  if (!playerId || !entry) return world;
  const ours = retainedBy(world, playerId, "first", date);
  if (!ours || ours.id === bookedId || (entry.weight_lb ?? 133) < ours.attributes.riding_weight)
    return world;
  let count = 0;
  const w: World = {
    ...world,
    people: world.people.map((p) => {
      if (p.id !== ours.id || p.role !== "jockey") return p;
      return {
        ...p,
        retainers: (p.retainers ?? []).map((r) => {
          if (r.stable_id !== playerId) return r;
          count = r.passed_over + 1;
          return { ...r, passed_over: count };
        }),
      };
    }),
  };
  return count >= RETAINER.passedOverLimit ? releaseRetainer(w, ours.id, date, "asked") : w;
}

/**
 * The first of the month: a twelfth of each of our retainers' fees, and from a first-call
 * rider's agent a tip on a rival horse better than its mark.
 */
export function retainerMonth(world: World, date: IsoDate, flow: MoneyFlow = emptyFlow()): World {
  const playerId = world.player_stable_id;
  if (!playerId || date.slice(8) !== "01") return world;
  let w = world;
  for (const j of world.people) {
    if (j.role !== "jockey" || j.retired_on) continue;
    for (const r of retainersOf(j, date)) {
      if (r.stable_id !== playerId || r.from === date) continue;
      w = move(
        w,
        {
          stable_id: playerId,
          date,
          category: "retainer",
          amount: -round100(r.fee / 12),
          counterparty: j.id,
          note: `Retainer: ${j.first_name} ${j.last_name}, ${r.call} call (${MONTH[Number(date.slice(5, 7)) - 1]})`,
        },
        flow,
      );
      if (r.call === "first") {
        const tip = tipFor(w, j, date);
        if (tip) w = { ...w, messages: [...w.messages, tip] };
      }
    }
  }
  return w;
}

/** A rival horse the rider rates above its mark, in the agent's words. */
function tipFor(world: World, j: Jockey, date: IsoDate): Message | null {
  const playerId = world.player_stable_id;
  const rng = createRng(`${world.seed}/tip:${j.id}:${date}`);
  const candidates = world.horses.filter((h) => {
    if (h.status !== "in_training" || !h.stable_id || h.stable_id === playerId) return false;
    const mark = h.state.handicap_marks.find((m) => m.code === "flat")?.mark;
    return mark !== null && mark !== undefined && perceivedMark(h) >= mark + 6;
  });
  const h = candidates[rng.int(0, Math.max(0, candidates.length - 1))];
  if (!h) return null;
  const yard = world.stables.find((s) => s.id === h.stable_id)?.name ?? "another yard";
  const she = h.sex === "filly" || h.sex === "mare";
  const line = (TIPS[rng.fork("words").int(0, TIPS.length - 1)] ?? TIPS[0])
    .replace(/\{horse\}/g, h.name)
    .replace(/\{yard\}/g, yard)
    .replace(/\{rider\}/g, j.last_name)
    .replace(/\{he\}/g, she ? "she" : "he")
    .replace(/\{him\}/g, she ? "her" : "him")
    .replace(/\{his\}/g, she ? "her" : "his");
  return {
    ...agentNote(world, j, date, `A word from ${j.last_name}'s agent`, line),
    horse_id: h.id,
  };
}

/** 31 December: our retainers end, with a word from each agent; the AI yards renew theirs. */
export function retainersYearEnd(world: World, date: IsoDate): World {
  if (date.slice(5) !== "12-31") return world;
  const playerId = world.player_stable_id;
  const next = `${Number(date.slice(0, 4)) + 1}`;
  let w: World = {
    ...world,
    people: world.people.map((p) =>
      p.role === "jockey" && !p.retired_on
        ? {
            ...p,
            retainers: (p.retainers ?? [])
              .filter((r) => r.ends >= date)
              .map((r) =>
                r.stable_id !== playerId && r.ends === date
                  ? { ...r, from: `${next}-01-01`, ends: `${next}-12-31`, passed_over: 0 }
                  : r,
              ),
          }
        : p,
    ),
  };
  for (const j of world.people) {
    if (j.role !== "jockey") continue;
    if (!(j.retainers ?? []).some((r) => r.stable_id === playerId && r.ends === date)) continue;
    const rng = createRng(`${world.seed}/retainer-lapse:${j.id}:${date}`);
    w = {
      ...w,
      messages: [
        ...w.messages,
        agentNote(
          w,
          j,
          date,
          `${j.last_name}'s retainer ends today`,
          pickLine(rng, LAPSED, j, "first", 0),
        ),
      ],
    };
  }
  return w;
}

/** A rider turns down our ride when their own yard has a runner in the race. */
export function ridingForOwnYard(world: World, j: Jockey, raceId: string): string | null {
  const playerId = world.player_stable_id;
  for (const r of retainersOf(j, world.current_date)) {
    if (r.stable_id === playerId || r.call !== "first") continue;
    const has = world.entries.some(
      (e) => e.race_id === raceId && e.stable_id === r.stable_id && e.withdrawn_reason === null,
    );
    if (has) return world.stables.find((s) => s.id === r.stable_id)?.name ?? "their own yard";
  }
  return null;
}

const MONTH = [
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

function agentNote(world: World, j: Jockey, date: IsoDate, subject: string, body: string): Message {
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id as string,
    date,
    kind: "booking",
    from_person: j.id,
    subject,
    body: `${body}\n\n— ${j.first_name} ${j.last_name}'s agent`,
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
}

function pickLine(
  rng: ReturnType<typeof createRng>,
  lines: readonly string[],
  j: Jockey,
  call: Call,
  fee: number,
): string {
  return (lines[rng.int(0, lines.length - 1)] ?? lines[0] ?? "")
    .replace(/\{rider\}/g, j.last_name)
    .replace(/\{full\}/g, `${j.first_name} ${j.last_name}`)
    .replace(/\{call\}/g, call)
    .replace(/\{fee\}/g, `£${fee.toLocaleString("en-GB")}`);
}

const SIGNED = [
  "Done. {full} is yours, {call} call, to the end of the year: {fee} a season.",
  "{rider} is delighted. {call} call it is, {fee} for the season.",
  "Signed: {call} call on {full} at {fee}. Let's ride some winners.",
  "{rider}'s been hoping you'd ask. {call} call, {fee}, done.",
  "Deal. {full} rides for you first ({call} call), {fee} a season.",
  "{rider} says thank you, and means it. {call} call, {fee}.",
  "Paperwork's signed: {rider}, {call} call, {fee} for the year.",
  "A good day for both of us. {full} on {call} call at {fee}.",
] as const;

const RELEASED = [
  "Understood. {rider} won't be riding for you on retainer from today.",
  "We'll part on good terms, I hope. {rider} is free from today.",
  "Sorry it didn't work out. {full} is released.",
  "{rider}'s disappointed, but these things happen.",
  "Noted. {rider} goes back to riding freelance.",
  "That's that, then. {full} is off the books.",
] as const;

const ASKED_GO = [
  "{rider} wants out. Three times passed over for rides on your horses: that's not what a retainer is for.",
  "I'll be blunt: {rider} feels used, and wants to be released.",
  "{full} has asked me to end the arrangement. You keep booking other riders.",
  "{rider} isn't happy, and I can't say I blame {rider}. We're done.",
  "No hard feelings, but {rider} won't stay retained to watch others ride your horses.",
  "Time to call it a day. {rider} asks to be released.",
] as const;

const LAPSED = [
  "{full}'s retainer runs out today. Happy to talk about next year.",
  "That's the season done. {rider} would ride for you again, if you'll have {rider}.",
  "The retainer ends tonight. Thanks for the year.",
  "{rider}'s arrangement with you ends today. Let's speak in the new year.",
  "End of the season, end of the retainer. {rider} enjoyed it.",
  "Today's the last day of {rider}'s retainer. The door's open for next year.",
] as const;

const TIPS = [
  "{rider} sat on {horse} in a gallop at {yard}'s: says {he}'s a good bit better than {his} mark.",
  "Keep an eye on {horse} ({yard}). {rider} reckons {he}'s well handicapped.",
  "A whisper from the weighing room: {horse}, trained by {yard}. Better than {he} looks.",
  "{rider} rode against {horse} last time out and didn't like how easily {he} travelled. {yard}'s.",
  "If you're in a handicap with {horse}, watch out. {rider} rates {him}.",
  "{horse}, from {yard}. {rider} thinks the handicapper's missed something.",
  "One for the notebook: {horse}. {rider} says {he}'s going the right way.",
  "{rider} wouldn't want to be against {horse} off {his} current mark. {yard} know it too.",
] as const;
