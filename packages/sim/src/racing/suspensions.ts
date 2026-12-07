import { createRng } from "../rng";
import type { Entry, IsoDate, Jockey, Message, Race, Run, World } from "../schema";
import { addDays } from "../time/date";
import { acceptChance, rideContext, riderOptions } from "./booking";
import { unavailableOn } from "./jockeys";
import { nextMessageId } from "./messages";

export { unavailableOn };

/**
 * Jockeys in the world (DESIGN.md §9 "The jockeys"; brief 6.8 part A §5, 5 Dec 2026): stewards'
 * bans for whip and careless riding (a small chance a ride, more for a strong rider short of
 * tactics, more in a tight finish), now and then an injury from a rough race; a rider out is out
 * everywhere, and a booked one is replaced by the office with a message. Pure.
 */
export const JSTEWARDS = {
  /** A ban: this chance a ride, × (1 + recklessness), × this in a finish within a length. */
  banPerRide: 0.004,
  closeFinish: 1.8,
  /** Days out for a ban, and for an injury. */
  banDays: [3, 10] as const,
  injuryPerRide: 0.0008,
  injuryDays: [7, 45] as const,
} as const;

/** How reckless a rider is: strength running ahead of tactics and judgement, 0 to 1. */
function recklessness(j: Jockey): number {
  const a = j.attributes;
  return Math.max(0, Math.min(1, (a.strength - (a.tactics + a.pace_judgement) / 2) / 40 + 0.2));
}

/** After a race: each rider may be banned, or now and then hurt. */
export function ridersAfterRace(
  world: World,
  race: Race,
  runs: readonly Run[],
  date: IsoDate,
): World {
  const rng = createRng(`${world.seed}/jstewards:${race.id}`);
  const out = new Map<string, { ban?: IsoDate; hurt?: IsoDate }>();
  const winnerMargin = runs.find((r) => r.position === 2)?.lengths_behind ?? 5;
  for (const run of runs) {
    const j = world.people.find(
      (p): p is Jockey => p.role === "jockey" && p.id === run.jockey_person,
    );
    if (!j) continue;
    const r = rng.fork(run.jockey_person);
    const tight = run.position <= 2 && winnerMargin <= 1 ? JSTEWARDS.closeFinish : 1;
    if (r.next() < JSTEWARDS.banPerRide * (1 + recklessness(j)) * tight) {
      out.set(j.id, { ban: addDays(date, r.int(JSTEWARDS.banDays[0], JSTEWARDS.banDays[1])) });
    } else if (r.fork("hurt").next() < JSTEWARDS.injuryPerRide) {
      out.set(j.id, {
        hurt: addDays(date, r.int(JSTEWARDS.injuryDays[0], JSTEWARDS.injuryDays[1])),
      });
    }
  }
  if (out.size === 0) return world;
  return {
    ...world,
    people: world.people.map((p) => {
      const o = out.get(p.id);
      if (!o || p.role !== "jockey") return p;
      return {
        ...p,
        ...(o.ban ? { banned_until: o.ban } : {}),
        ...(o.hurt ? { injured_until: o.hurt } : {}),
        attributes: o.ban
          ? { ...p.attributes, confidence: Math.max(1, p.attributes.confidence - 5) }
          : p.attributes,
      };
    }),
  };
}

const BANNED = [
  "{rider} has picked up a {days}-day ban from the stewards, so won't ride {horse} in {race}. The office has booked {new} instead.",
  "The stewards have stood {rider} down for {days} days. {new} rides {horse} in {race}.",
  "Bad news: {rider}'s banned ({days} days) and misses {race}. {new} takes the ride on {horse}.",
  "{rider} got {days} days for {offence}. We've switched {horse} to {new} for {race}.",
  "{rider} is suspended and can't ride {horse}. {new} steps in for {race}.",
  "A {days}-day ban for {rider}, so a change of rider on {horse}: {new}, in {race}.",
  "{rider}'s in the stewards' bad books: {days} days off. {new} rides {horse} instead.",
  "{offence} has cost {rider} {days} days. {new} picks up the ride on {horse} in {race}.",
] as const;

const HURT = [
  "{rider} took a heavy fall and is sidelined, so misses {horse}'s ride in {race}. The office has booked {new}.",
  "{rider} is hurt and out for a few weeks. {new} rides {horse} in {race}.",
  "We've lost {rider} for now: an injury. {new} takes over on {horse}.",
  "{rider} was knocked about in a rough race and can't ride {horse}. {new} steps in for {race}.",
  "Rider change on {horse}: {rider} is injured, {new} rides in {race}.",
  "{rider} is on the sidelines with an injury. {new} has the ride on {horse}.",
] as const;

const OFFENCES = [
  "careless riding",
  "using the whip above the permitted level",
  "causing interference",
  "misuse of the whip",
];

/**
 * Each day: a booked rider who is now out on the race day is replaced: our runners by the office
 * with a message, the AI yards' quietly from whoever is free.
 */
export function rebookUnavailable(world: World, date: IsoDate): World {
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const races = new Map(world.races.map((r) => [r.id, r]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  let w = world;
  for (const e of world.entries) {
    if (e.withdrawn_reason !== null || !e.jockey_person) continue;
    const race = races.get(e.race_id);
    if (!race || race.status === "run" || race.status === "abandoned") continue;
    const day = fixtures.get(race.fixture_id) ?? date;
    if (day < date) continue;
    const j = people.get(e.jockey_person);
    if (j?.role !== "jockey" || !unavailableOn(j, day)) continue;
    const current = w.entries.find((x) => x.id === e.id) as Entry;
    const options = riderOptions(w, e.id).filter(
      (o) => !o.declined && o.jockey.id !== j.id && !unavailableOn(o.jockey, day),
    );
    const rng = createRng(`${w.seed}/rebook:${e.id}:${date}`);
    const ours = e.stable_id === w.player_stable_id;
    const context = ours ? rideContext(w, current) : null;
    const pick = ours
      ? (options.find(
          (o, i) => rng.fork(`${i}`).next() < acceptChance(w, current, o.jockey, context).chance,
        ) ?? options[options.length - 1])
      : options[0];
    w = {
      ...w,
      entries: w.entries.map((x) =>
        x.id === e.id ? { ...x, jockey_person: pick?.jockey.id ?? null } : x,
      ),
    };
    if (e.stable_id !== w.player_stable_id || !pick) continue;
    const horse = w.horses.find((h) => h.id === e.horse_id);
    const banned = j.banned_until !== null && j.banned_until >= day;
    const pool = banned ? BANNED : HURT;
    const track = w.tracks.find((t) => t.id === race.track_id)?.name.replace(/ \(.*\)$/, "") ?? "";
    const days = j.banned_until
      ? Math.max(1, Math.round((Date.parse(j.banned_until) - Date.parse(date)) / 86_400_000))
      : 0;
    const line = (pool[rng.fork("words").int(0, pool.length - 1)] ?? pool[0])
      .replace(/\{rider\}/g, j.last_name)
      .replace(/\{new\}/g, `${pick.jockey.first_name} ${pick.jockey.last_name}`)
      .replace(/\{horse\}/g, horse?.name ?? "our runner")
      .replace(/\{race\}/g, `the ${race.off_time} at ${track}`)
      .replace(/\{days\}/g, String(days))
      .replace(
        /\{offence\}/g,
        OFFENCES[rng.fork("offence").int(0, OFFENCES.length - 1)] ?? "careless riding",
      );
    const message: Message = {
      id: nextMessageId(w),
      stable_id: w.player_stable_id as string,
      date,
      kind: "booking",
      from_person: null,
      subject: `${banned ? "Banned" : "Injured"}: ${j.last_name} off ${horse?.name ?? "our runner"}`,
      body: line,
      race_id: race.id,
      horse_id: e.horse_id,
      actions: [],
      read_at: null,
    };
    w = { ...w, messages: [...w.messages, message] };
  }
  return w;
}
