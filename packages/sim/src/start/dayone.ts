import { pedigreeName } from "../generate/names";
import { nextMessageId, yardVoice } from "../racing/messages";
import type { Fixture, Horse, IsoDate, LatLng, Message, Owner, Track, World } from "../schema";
import { addDays, racingAge } from "../time/date";
import { type HorseOrigin, originWords, ownerDisplayName } from "./owners";

/**
 * Day one (DESIGN.md §14 "New career flow"): the welcome from the assistant
 * (or the head lad, in a yard with no assistant), the first owner's note,
 * and the first week's local meetings. Pure and deterministic: templates
 * over the world, no draws.
 */

export const DAY_ONE = {
  /** A meeting counts as local within this many kilometres of the yard. */
  localKm: 150,
  /** How far ahead "this week" looks. */
  days: 7,
} as const;

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface LocalMeeting {
  fixture: Fixture;
  track: Track;
  races: number;
  km: number;
}

/** Meetings within reach of the yard over the next `days`, today included, soonest first. */
export function localMeetings(world: World, days: number = DAY_ONE.days): LocalMeeting[] {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  if (!stable) return [];
  const until = addDays(world.current_date, days - 1);
  const raceCount = new Map<string, number>();
  for (const r of world.races) raceCount.set(r.fixture_id, (raceCount.get(r.fixture_id) ?? 0) + 1);
  const out: LocalMeeting[] = [];
  for (const fixture of world.fixtures) {
    if (fixture.date < world.current_date || fixture.date > until) continue;
    const track = world.tracks.find((t) => t.id === fixture.track_id);
    if (!track) continue;
    const km = Math.round(distanceKm(stable.yard.location, track.location));
    if (km > DAY_ONE.localKm) continue;
    out.push({ fixture, track, races: raceCount.get(fixture.id) ?? 0, km });
  }
  return out.sort((a, b) => a.fixture.date.localeCompare(b.fixture.date) || a.km - b.km);
}

const NUMBER_WORDS = [
  "none",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

const AGE_WORDS = [
  "",
  "yearling",
  "two-year-old",
  "three-year-old",
  "four-year-old",
  "five-year-old",
  "six-year-old",
];

/** A horse as the yard speaks of it: its name, or "the Golden Harbour colt" while it has none. */
function callName(h: Horse): string {
  return h.unnamed ? `the ${pedigreeName(h.sire_text)} ${isFemale(h) ? "filly" : "colt"}` : h.name;
}

function isFemale(h: Horse): boolean {
  return h.sex === "filly" || h.sex === "mare";
}

/** "Steel Arrow, a three-year-old colt; an unnamed two-year-old filly by Expedition; and ..." */
function described(horses: readonly Horse[], date: IsoDate): string {
  const each = horses.map((h) => {
    const age = racingAge(h.dob, date);
    const ageWord = AGE_WORDS[age] ?? `${age}-year-old`;
    return h.unnamed
      ? `an unnamed ${ageWord} ${h.sex} by ${pedigreeName(h.sire_text)} out of ${pedigreeName(h.dam_text)}`
      : `${h.name}, a ${ageWord} ${h.sex}`;
  });
  if (each.length <= 1) return each[0] ?? "";
  return `${each.slice(0, -1).join("; ")}; and ${each[each.length - 1]}`;
}

function names(horses: readonly Horse[]): string {
  const list = horses.map(callName);
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/**
 * The messages waiting on day one: the welcome, and the owner's note when the
 * horses came from an owner. Appended to the world's inbox in id order.
 */
export function dayOne(world: World, origin: HorseOrigin | null = null): World {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const player = world.player;
  if (!stable || !player) return world;
  const yard = world.horses.filter((h) => h.stable_id === stable.id);
  const own = yard.filter((h) => h.owner_id === stable.trainer_person);
  const ownerIds = new Set(
    yard.map((h) => h.owner_id).filter((id) => id !== stable.trainer_person),
  );
  const owners = world.people.filter((p): p is Owner => p.role === "owner" && ownerIds.has(p.id));
  const voice = yardVoice(world);
  const date = world.current_date;

  // The welcome (rewritten 4 Dec 2026): short paragraphs, the boxes and who is in them by name,
  // who pays, and the first week; the local meetings line went, travel being no headline.
  const boxes =
    yard.length === 0
      ? `Welcome to your new yard. We've ${stable.box_count} boxes and none of them filled yet.`
      : `Welcome to your new yard. We've ${stable.box_count} boxes, and ${numberWord(yard.length)} ${yard.length === 1 ? "is" : "are"} filled: ${described(yard, date)}.`;
  const horsesLine =
    yard.length === 0
      ? "The boxes are empty. Owners will come once we have something to show them; until then, keep the overheads down."
      : player.start === "sales"
        ? own.length === 1
          ? `${capital(names(own))} is yours: ${isFemale(own[0] as Horse) ? "her" : "his"} keep is on us, about £1,100 a month, and everything ${isFemale(own[0] as Horse) ? "she wins" : "he wins"} stays here.`
          : `${capital(names(own))} are yours: their keep is on us, about £1,100 a month each, and everything they win stays here.`
        : `${names(yard)} ${yard.length === 1 ? "arrives" : "arrive"} today. ${owners[0] ? `${ownerDisplayName(owners[0])} pays the fees; we keep ten per cent of the prize money.` : ""}`;
  const welcome: Message = {
    id: nextMessageId(world),
    stable_id: stable.id,
    date,
    kind: "welcome",
    from_person: voice?.id ?? null,
    subject: `Welcome to ${stable.name}`,
    body: [
      boxes,
      horsesLine,
      yard.length === 0
        ? ""
        : yard.length === 1
          ? `Entries close five days out, so the first week is for working out what we have. I'll canter ${isFemale(yard[0] as Horse) ? "her" : "him"} and you'll have a work report by the weekend.`
          : "Entries close five days out, so the first week is for working out what we have. I'll canter them all and you'll have a work report on each by the weekend.",
      namingLine(yard),
      voice ? `I'll write after every run.\n\n— ${voice.first_name}` : "",
    ]
      .map((x) => x.trim())
      .filter((x) => x.length > 0)
      .join("\n\n"),
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
  const messages = [welcome];

  const owner = owners[0];
  if (owner && player.start === "first_owner") {
    const theirs = yard.filter((h) => h.owner_id === owner.id);
    const a = owner.attributes;
    const hope =
      a.ambition >= 65
        ? "I want a Saturday horse out of this, and I don't mind saying so."
        : a.ambition < 40
          ? "I'm in it for the days out; a winner anywhere would do me."
          : "A couple of wins this season would make me very happy.";
    const temper =
      a.patience < 38
        ? "I'll be straight with you: I don't hang about if things aren't working."
        : a.patience >= 62
          ? "Take your time with them; I'd rather they were right."
          : "Keep me posted and we'll get on fine.";
    messages.push({
      id: `msg_${String(world.messages.length + 2).padStart(6, "0")}`,
      stable_id: stable.id,
      date,
      kind: "owner_note",
      from_person: owner.id,
      subject: `${names(theirs)} are on their way`,
      body: `${origin ? originWords(origin) : "They arrive today."} ${hope} ${temper} The fees are £${stable.fee_per_day} a day each, paid monthly. — ${ownerDisplayName(owner)}`,
      race_id: null,
      horse_id: theirs[0]?.id ?? null,
      actions: [],
      read_at: null,
    });
  }
  return { ...world, messages: [...world.messages, ...messages] };
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The unnamed ones need names before they can run (DESIGN.md §11 "Naming"). */
function namingLine(yard: readonly Horse[]): string {
  const unnamed = yard.filter((h) => h.unnamed);
  if (unnamed.length === 0) return "";
  if (unnamed.length === 1) {
    const h = unnamed[0] as Horse;
    const she = isFemale(h);
    return `${capital(callName(h))} hasn't a name yet: give ${she ? "her" : "him"} one from ${she ? "her" : "his"} page. ${she ? "She" : "He"} can't be entered until ${she ? "she has" : "he has"}.`;
  }
  return `None of the unraced ones has a name yet: give each one from its page. They can't be entered until they have.`;
}
