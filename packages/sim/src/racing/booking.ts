import { createRng } from "../rng";
import type { Entry, Horse, IsoDate, Jockey, Message, Race, World } from "../schema";
import { ASSISTANT, yardAssistant } from "../training/assistant-effects";
import { activeJockeys, jockeyStarsFromRides, overallStars, unavailableOn } from "./jockeys";
import { nextMessageId } from "./messages";
import { passedOver, ridingForOwnYard } from "./retainers";

/**
 * Booking a jockey (DESIGN.md §7 "Booking a jockey"; brief 6.8 part A §3, 5 Dec 2026). For the
 * player's runners a rider is asked from entry until declaration; the agent answers overnight,
 * accepting or declining with a reason; a runner unbooked at declaration gets the best rider the
 * office can find. Each rider keeps a relationship with the yard. Pure.
 */
export const BOOKING = {
  /** The agent's base willingness by the rider's standing (their skill): elite, good, the rest, apprentices. */
  base: { elite: 0.12, good: 0.45, journeyman: 0.8, apprentice: 0.9 },
  /** A point of the horse's public chance (rating against the class's usual, per 10 lb) is worth this. */
  perChance: 0.18,
  /** A Group or Listed race, and a class 1–2 race: the better riders want them. */
  bigRace: 0.25,
  goodRace: 0.1,
  /** The yard's tier: Licensed, Established, Leading, Champion. */
  tier: { licensed: 0, established: 0.1, leading: 0.2, champion: 0.35 },
  /** The relationship (−100..100) is worth this per 100. */
  perRelationship: 0.25,
  /** Each better-rated rival in the race takes this off a good or elite rider's yes (most three). */
  betterRide: 0.1,
  /** Likely and Maybe: the chance at or above these. */
  likely: 0.65,
  maybe: 0.3,
  /** Relationship: a ride, a winner, rebooked after a good run, jocked off after a win. */
  afterRide: 1,
  afterWin: 3,
  rebooked: 2,
  jockedOff: -10,
} as const;

/** The usual rating for a class, so a horse's public chance reads against it. */
const CLASS_PAR: Record<number, number> = { 1: 100, 2: 90, 3: 82, 4: 74, 5: 66, 6: 58, 7: 50 };

export type Standing = keyof typeof BOOKING.base;

/** A rider's standing in the weighing room, from their riding skills. */
export function standingOf(j: Jockey): Standing {
  if (j.apprentice) return "apprentice";
  const a = j.attributes;
  const skill = (a.pace_judgement + a.tactics + a.strength + a.timing) / 4;
  return skill >= 82 ? "elite" : skill >= 66 ? "good" : "journeyman";
}

function fixtureDate(world: World, race: Race): IsoDate {
  return world.fixtures.find((f) => f.id === race.fixture_id)?.date ?? world.current_date;
}

/** Riders booked or declared at another meeting on that day: they cannot be here too. */
function elsewhere(world: World, race: Race): Map<string, string> {
  const date = fixtureDate(world, race);
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  const raceFixture = new Map(world.races.map((r) => [r.id, r.fixture_id]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t.name.replace(/ \(.*\)$/, "")]));
  const out = new Map<string, string>();
  for (const e of world.entries) {
    if (e.withdrawn_reason !== null || !e.jockey_person) continue;
    const f = fixtures.get(raceFixture.get(e.race_id) ?? "");
    if (f && f.date === date && f.id !== race.fixture_id)
      out.set(e.jockey_person, tracks.get(f.track_id) ?? "another meeting");
  }
  return out;
}

/** The horse's public chance: its official rating against the class's usual, in tens of lb. */
function publicChance(horse: Horse, race: Race): number {
  const mark = horse.state.handicap_marks.find((m) => m.code === race.code)?.mark ?? null;
  const par = race.pattern_level ? 108 : (CLASS_PAR[race.class] ?? 70);
  return mark === null ? -0.5 : (mark - par) / 10;
}

/** Rivals in the race rated well above our horse: a good rider's better rides. */
function betterRides(world: World, race: Race, horse: Horse): number {
  const mark = horse.state.handicap_marks.find((m) => m.code === race.code)?.mark ?? 0;
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  return world.entries.filter((e) => {
    if (e.race_id !== race.id || e.withdrawn_reason !== null || e.horse_id === horse.id)
      return false;
    if (e.stable_id === world.player_stable_id) return false;
    const m = horses.get(e.horse_id)?.state.handicap_marks.find((x) => x.code === race.code)?.mark;
    return m !== undefined && m !== null && m >= mark + 5;
  }).length;
}

/**
 * What every rider's answer for one entry shares: the race, the horse, who is riding elsewhere
 * that day and the better rides in the race. Worked out once per entry, not once per rider
 * (7 Dec 2026: per rider, the rebooking scanned every entry and run of the season for each of
 * hundreds of riders, and a December day took seconds).
 */
export interface RideContext {
  race: Race;
  horse: Horse;
  away: Map<string, string>;
  /** Rivals rated well above ours; computed on first need. */
  better: () => number;
}

export function rideContext(world: World, entry: Entry): RideContext | null {
  const race = world.races.find((r) => r.id === entry.race_id);
  const horse = world.horses.find((h) => h.id === entry.horse_id);
  if (!race || !horse) return null;
  let better: number | null = null;
  return {
    race,
    horse,
    away: elsewhere(world, race),
    better: () => {
      better ??= betterRides(world, race, horse);
      return better;
    },
  };
}

/** The chance the rider's agent says yes to this ride, and the reason if they would say no. */
export function acceptChance(
  world: World,
  entry: Entry,
  jockey: Jockey,
  context: RideContext | null = rideContext(world, entry),
): { chance: number; no: string } {
  if (!context) return { chance: 0, no: "Not this time." };
  const { race, horse } = context;
  const away = context.away.get(jockey.id);
  if (away) return { chance: 0, no: `Riding at ${away} that day.` };
  // A retained rider rides for their own yard when it has a runner in the race.
  const own = ridingForOwnYard(world, jockey, race.id);
  if (own) return { chance: 0, no: `Rides for ${own} in that one.` };
  const standing = standingOf(jockey);
  const chance = publicChance(horse, race);
  const better = standing === "elite" || standing === "good" ? context.better() : 0;
  const tier = world.player?.tier ?? "licensed";
  let p =
    BOOKING.base[standing] +
    BOOKING.perChance * chance +
    (race.pattern_level ? BOOKING.bigRace : race.class <= 2 ? BOOKING.goodRace : 0) *
      (standing === "elite" || standing === "good" ? 1 : 0.3) +
    BOOKING.tier[tier] +
    (BOOKING.perRelationship * jockey.relationship_to_player) / 100 -
    BOOKING.betterRide * Math.min(3, better);
  p = Math.max(0.02, Math.min(0.98, p));
  const no =
    better > 0 && standing !== "journeyman"
      ? "Committed to the favourite."
      : chance < 0
        ? "Looking for something with a better chance."
        : standing === "elite"
          ? "Spoken for by a bigger yard that day."
          : "Not this time.";
  return { chance: Math.round(p * 100) / 100, no };
}

export type Likelihood = "Likely" | "Maybe" | "Unlikely";

export function likelihoodOf(chance: number): Likelihood {
  return chance >= BOOKING.likely ? "Likely" : chance >= BOOKING.maybe ? "Maybe" : "Unlikely";
}

/** One rider on the booking sheet, with what the yard knows of them for this ride. */
export interface RiderOption {
  jockey: Jockey;
  stars: number;
  /** This season: rides, wins. */
  season: { rides: number; wins: number };
  /** On this horse, and at this course, ever. */
  onHorse: { rides: number; wins: number };
  atCourse: { rides: number; wins: number };
  likelihood: Likelihood;
  chance: number;
  /** The assistant's reason, for the riders they would pick. */
  reason: string | null;
  /** The assistant's order of preference: higher first. */
  score: number;
  declined: boolean;
}

/**
 * The booking sheet for an entry of ours (DESIGN.md §7): the riders who can do the weight and are
 * free that day, each with stars, records and a likelihood, the assistant's preference first.
 */
export function riderOptions(world: World, entryId: string): RiderOption[] {
  const entry = world.entries.find((e) => e.id === entryId);
  const race = entry ? world.races.find((r) => r.id === entry.race_id) : undefined;
  const horse = entry ? world.horses.find((h) => h.id === entry.horse_id) : undefined;
  const context = entry ? rideContext(world, entry) : null;
  if (!entry || !race || !horse || !context) return [];
  const away = context.away;
  const day = fixtureDate(world, race);
  const weight = entry.weight_lb ?? 133;
  const year = world.current_date.slice(0, 4);
  const handicap = race.race_type === "handicap";
  const stats = new Map<
    string,
    { s: [number, number]; h: [number, number]; c: [number, number] }
  >();
  // Rides for the player's yard, which narrow the stars (as `jockeyStars` counts them).
  const ridesForUs = new Map<string, number>();
  for (const r of world.runs) {
    const x = stats.get(r.jockey_person) ?? { s: [0, 0], h: [0, 0], c: [0, 0] };
    const won = r.position === 1 ? 1 : 0;
    if (r.date.startsWith(year)) x.s = [x.s[0] + 1, x.s[1] + won];
    if (r.horse_id === horse.id) x.h = [x.h[0] + 1, x.h[1] + won];
    if (r.track_id === race.track_id) x.c = [x.c[0] + 1, x.c[1] + won];
    stats.set(r.jockey_person, x);
    if (r.stable_id === world.player_stable_id) {
      ridesForUs.set(r.jockey_person, (ridesForUs.get(r.jockey_person) ?? 0) + 1);
    }
  }
  const trackName =
    world.tracks.find((t) => t.id === race.track_id)?.name.replace(/ \(.*\)$/, "") ?? "";
  const she = horse.sex === "filly" || horse.sex === "mare";
  const asst = yardAssistant(world);
  const options = activeJockeys(world)
    .filter(
      (j) => j.attributes.riding_weight <= weight && !away.has(j.id) && !unavailableOn(j, day),
    )
    .map((j) => {
      const st = stats.get(j.id) ?? { s: [0, 0], h: [0, 0], c: [0, 0] };
      const stars = overallStars(jockeyStarsFromRides(world.seed, j, ridesForUs.get(j.id) ?? 0));
      const { chance } = acceptChance(world, entry, j, context);
      const claimHelps = handicap && j.attributes.claim > 0;
      // The assistant's judgement in the order (brief 6.8 part B).
      const noise = asst
        ? ASSISTANT.riderNoise *
          ((100 - asst.advice) / 100) *
          createRng(`${world.seed}/rider-pick:${entry.id}:${j.id}`).normal(0, 1)
        : 0;
      const score =
        stars +
        0.6 * st.h[1] +
        0.25 * Math.min(4, st.c[1]) +
        1.5 * chance +
        (claimHelps ? 0.4 : 0) +
        noise;
      const reason =
        st.h[1] >= 2
          ? `Has won on ${she ? "her" : "him"} ${st.h[1] === 2 ? "twice" : `${st.h[1]} times`}.`
          : st.h[1] === 1
            ? `Won on ${she ? "her" : "him"} before.`
            : st.c[1] >= 3
              ? `Rides ${trackName} better than most.`
              : claimHelps
                ? `Claims ${j.attributes.claim} lb, and ${she ? "she" : "he"}'s in a handicap.`
                : stars >= 4.5
                  ? "The best there is, if they'll ride for us."
                  : chance >= BOOKING.likely && stars >= 3.5
                    ? "Good rider, and likely to say yes."
                    : null;
      return {
        jockey: j,
        stars,
        season: { rides: st.s[0], wins: st.s[1] },
        onHorse: { rides: st.h[0], wins: st.h[1] },
        atCourse: { rides: st.c[0], wins: st.c[1] },
        likelihood: likelihoodOf(chance),
        chance,
        reason,
        score: Math.round(score * 100) / 100,
        declined: (entry.declined_by ?? []).includes(j.id),
      };
    });
  return options.sort((a, b) => b.score - a.score || (a.jockey.id < b.jockey.id ? -1 : 1));
}

/** Ask a rider for an entry of ours; the agent answers overnight. Replaces a question unanswered. */
export function askJockey(world: World, entryId: string, jockeyId: string, date: IsoDate): World {
  const entry = world.entries.find((e) => e.id === entryId);
  if (!entry || entry.stable_id !== world.player_stable_id || entry.declared) return world;
  if (!riderOptions(world, entryId).some((o) => o.jockey.id === jockeyId && !o.declined))
    return world;
  // Asking someone else when our first-call rider was free counts against us (DESIGN.md §7).
  const asked: World = {
    ...world,
    entries: world.entries.map((e) =>
      e.id === entryId ? { ...e, booking: { jockey_id: jockeyId, asked_on: date } } : e,
    ),
  };
  return passedOver(asked, entryId, jockeyId, date);
}

function agentMessage(
  world: World,
  jockey: Jockey,
  date: IsoDate,
  subject: string,
  body: string,
  entry: Entry,
): Message {
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id as string,
    date,
    kind: "booking",
    from_person: jockey.id,
    subject,
    body: `${body}\n\n— ${jockey.first_name} ${jockey.last_name}'s agent`,
    race_id: entry.race_id,
    horse_id: entry.horse_id,
    actions: [],
    read_at: null,
  };
}

function raceWords(world: World, race: Race): string {
  const date = fixtureDate(world, race);
  const track =
    world.tracks.find((t) => t.id === race.track_id)?.name.replace(/ \(.*\)$/, "") ?? "";
  return `the ${race.off_time} at ${track} on ${date.slice(8, 10).replace(/^0/, "")} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function adjustRelationship(world: World, jockeyId: string, delta: number): World {
  return {
    ...world,
    people: world.people.map((p) =>
      p.id === jockeyId
        ? {
            ...p,
            relationship_to_player: Math.max(-100, Math.min(100, p.relationship_to_player + delta)),
          }
        : p,
    ),
  };
}

/** Who rode the horse last time, and whether they won. */
function lastRide(
  world: World,
  horseId: string,
): { jockey: string; won: boolean; placed: boolean } | null {
  let last: (typeof world.runs)[number] | null = null;
  for (const r of world.runs) if (r.horse_id === horseId && (!last || r.date > last.date)) last = r;
  return last
    ? { jockey: last.jockey_person, won: last.position === 1, placed: last.position <= 3 }
    : null;
}

/**
 * Overnight (DESIGN.md §7): every question asked before today is answered. Yes books the rider
 * (and, if another rider has just won on the horse, they are jocked off, coldly); no leaves the
 * entry free to ask again. A message from the agent either way.
 */
export function answerBookings(world: World, date: IsoDate): World {
  let w = world;
  for (const entry of world.entries) {
    const b = entry.booking;
    if (!b || b.asked_on >= date || entry.declared || entry.withdrawn_reason !== null) continue;
    const jockey = w.people.find((p): p is Jockey => p.role === "jockey" && p.id === b.jockey_id);
    const race = w.races.find((r) => r.id === entry.race_id);
    const horse = w.horses.find((h) => h.id === entry.horse_id);
    const current = w.entries.find((e) => e.id === entry.id) as Entry;
    if (!jockey || !race || !horse) {
      w = {
        ...w,
        entries: w.entries.map((e) => (e.id === entry.id ? { ...e, booking: undefined } : e)),
      };
      continue;
    }
    const { chance, no } = acceptChance(w, current, jockey);
    const yes = createRng(`${w.seed}/book:${entry.id}:${jockey.id}:${date}`).next() < chance;
    const words = raceWords(w, race);
    if (yes) {
      const last = lastRide(w, horse.id);
      w = {
        ...w,
        entries: w.entries.map((e) =>
          e.id === entry.id ? { ...e, booking: undefined, jockey_person: jockey.id } : e,
        ),
      };
      w = {
        ...w,
        messages: [
          ...w.messages,
          agentMessage(
            w,
            jockey,
            date,
            `${jockey.last_name} rides ${horse.name}`,
            `Yes, ${jockey.first_name} ${jockey.last_name} will ride ${horse.name} in ${words}.`,
            current,
          ),
        ],
      };
      if (last && last.jockey === jockey.id && last.placed)
        w = adjustRelationship(w, jockey.id, BOOKING.rebooked);
      if (last && last.won && last.jockey !== jockey.id) {
        const old = w.people.find((p): p is Jockey => p.role === "jockey" && p.id === last.jockey);
        if (old) {
          w = adjustRelationship(w, old.id, BOOKING.jockedOff);
          w = {
            ...w,
            messages: [
              ...w.messages,
              agentMessage(
                w,
                old,
                date,
                `${old.last_name} jocked off ${horse.name}`,
                `We hear ${old.last_name} is off ${horse.name}, after winning on ${horse.sex === "filly" || horse.sex === "mare" ? "her" : "him"} last time. Noted.`,
                current,
              ),
            ],
          };
        }
      }
    } else {
      w = {
        ...w,
        entries: w.entries.map((e) =>
          e.id === entry.id
            ? {
                ...e,
                booking: undefined,
                declined_by: [...new Set([...(e.declined_by ?? []), jockey.id])].sort(),
              }
            : e,
        ),
      };
      w = {
        ...w,
        messages: [
          ...w.messages,
          agentMessage(
            w,
            jockey,
            date,
            `${jockey.last_name} can't ride ${horse.name}`,
            `Sorry, ${jockey.last_name} won't be riding ${horse.name} in ${words}. ${no}`,
            current,
          ),
        ],
      };
    }
  }
  return w;
}

/**
 * Declarations close today for these of our runners and none has a rider: the office books the
 * best the assistant would pick who says yes (DESIGN.md §7), and says who.
 */
export function officeBookings(world: World, date: IsoDate): World {
  let w = world;
  const races = new Map(world.races.map((r) => [r.id, r]));
  for (const entry of world.entries) {
    if (entry.stable_id !== world.player_stable_id || entry.withdrawn_reason !== null) continue;
    if (entry.declared || entry.jockey_person) continue;
    const race = races.get(entry.race_id);
    if (race?.status !== "entries_closed" || race.decs_close_at > date) continue;
    const options = riderOptions(w, entry.id).filter((o) => !o.declined);
    const rng = createRng(`${w.seed}/office-book:${entry.id}`);
    const pick =
      options.find((o, i) => rng.fork(`${i}`).next() < o.chance) ?? options[options.length - 1];
    if (!pick) continue;
    const horse = w.horses.find((h) => h.id === entry.horse_id);
    w = {
      ...w,
      entries: w.entries.map((e) =>
        e.id === entry.id ? { ...e, jockey_person: pick.jockey.id, booking: undefined } : e,
      ),
    };
    w = {
      ...w,
      messages: [
        ...w.messages,
        {
          id: nextMessageId(w),
          stable_id: w.player_stable_id as string,
          date,
          kind: "booking",
          from_person: null,
          subject: `${pick.jockey.last_name} booked for ${horse?.name ?? "our runner"}`,
          body: `Declarations closed with nobody booked for ${horse?.name ?? "our runner"} in ${race ? raceWords(w, race) : "the race"}, so the office has booked ${pick.jockey.first_name} ${pick.jockey.last_name}.`,
          race_id: entry.race_id,
          horse_id: entry.horse_id,
          actions: [],
          read_at: null,
        },
      ],
    };
  }
  return w;
}

/** After a race: each rider of ours a little closer to the yard, a winner more so. */
export function relationshipAfterRace(
  world: World,
  runs: ReadonlyArray<{ jockey_person: string; stable_id: string; position: number }>,
): World {
  let w = world;
  for (const r of runs) {
    if (r.stable_id !== world.player_stable_id) continue;
    // A retained rider warms to the yard twice as fast.
    const j = w.people.find((p) => p.id === r.jockey_person);
    const retained =
      j?.role === "jockey" &&
      (j.retainers ?? []).some((x) => x.stable_id === world.player_stable_id);
    w = adjustRelationship(
      w,
      r.jockey_person,
      (BOOKING.afterRide + (r.position === 1 ? BOOKING.afterWin : 0)) * (retained ? 2 : 1),
    );
  }
  return w;
}

/** How many times this rider has ridden this horse before. */
export function ridesOnHorse(world: World, jockeyId: string, horseId: string): number {
  return world.runs.filter((r) => r.jockey_person === jockeyId && r.horse_id === horseId).length;
}
