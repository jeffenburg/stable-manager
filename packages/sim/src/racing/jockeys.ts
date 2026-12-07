import { claimFor, generatePerson, type JockeyTier } from "../generate/person";
import { createRng } from "../rng";
import type { IsoDate, Jockey, World } from "../schema";
import { ID_PAD } from "../start/ids";
import { addDays, racingAge } from "../time/date";

/**
 * The jockeys (DESIGN.md §9 "The jockeys", brief 6.8 part A §1; 5 Dec 2026): their records from
 * the runs, form and confidence by the week, a career by the year (apprentices improving and
 * losing their claim, seniors peaking and declining, retirements and new apprentices), and the
 * public view of their attributes as stars. Pure.
 */
export const JOCKEYS = {
  /** The attributes shown as stars, in the order the screens list them. */
  starred: [
    "pace_judgement",
    "tactics",
    "strength",
    "timing",
    "starts",
    "big_race_temperament",
    "horse_handling",
    "green_horses",
  ] as const,
  /** The stars' noise (attribute points) before a ride for the yard; it narrows with each. */
  starSd: 7,
  starRidesHalf: 4,
  /** Form: the strike rate over this many days, scaled so a fifth of rides won reads 50. */
  formDays: 30,
  formPerStrike: 250,
  /** Confidence: up this much a winner, down after a week of rides without one, back toward 55. */
  confidenceWin: 2,
  confidenceBlank: 3,
  confidenceDrift: 0.1,
  confidenceMiddle: 55,
  /** A year's development by age: improvement while young, a plateau, then decline. */
  improveUntil: 27,
  improvePerYear: [1, 4] as const,
  declineFrom: 38,
  declinePerYear: [0, 2] as const,
  /** Retirement at the turn of the year: the chance rises from this age; at the last, certain. */
  retireFrom: 40,
  retirePerYear: 0.15,
  retireAt: 50,
} as const;

export type StarredAttribute = (typeof JOCKEYS.starred)[number];

/** Riders still riding, by id. */
export function activeJockeys(world: World): Jockey[] {
  return world.people.filter(
    (p): p is Jockey => p.role === "jockey" && (p.retired_on ?? null) === null,
  );
}

/** A jockey's record in a year: rides, wins, places, strike rate, prize money won by the mounts, big races. */
export interface JockeyRecord {
  rides: number;
  wins: number;
  places: number;
  strike_rate: number;
  prize: number;
  /** Group and Listed wins. */
  pattern_wins: number;
}

export function jockeyRecord(world: World, jockeyId: string, year: number): JockeyRecord {
  const prefix = `${year}-`;
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const rules = new Map(world.jurisdictions.map((j) => [j.code, j.rules.prize_distribution]));
  const out: JockeyRecord = {
    rides: 0,
    wins: 0,
    places: 0,
    strike_rate: 0,
    prize: 0,
    pattern_wins: 0,
  };
  for (const run of world.runs) {
    if (run.jockey_person !== jockeyId || !run.date.startsWith(prefix)) continue;
    out.rides++;
    if (run.position === 1) {
      out.wins++;
      if (run.pattern_level) out.pattern_wins++;
    } else if (run.position <= 3) out.places++;
    const track = tracks.get(run.track_id);
    const share = track ? (rules.get(track.jurisdiction)?.[run.position - 1] ?? 0) : 0;
    out.prize += Math.round((races.get(run.race_id)?.prize_fund ?? 0) * share);
  }
  out.strike_rate = out.rides > 0 ? Math.round((out.wins / out.rides) * 100) : 0;
  return out;
}

/** Every rider's record in a year at once, for the lists. */
export function jockeyRecords(world: World, year: number): Map<string, JockeyRecord> {
  const out = new Map<string, JockeyRecord>();
  for (const j of world.people)
    if (j.role === "jockey") out.set(j.id, jockeyRecord(world, j.id, year));
  return out;
}

/** A fixed standard-normal draw for one jockey's attribute, from the world's seed. */
function z(seed: string, jockeyId: string, key: string): number {
  return createRng(`${seed}/jstars:${jockeyId}:${key}`).normal(0, 1);
}

/** 1–100 to one to five stars: 85 and up five, the 70s four, the middle three, 35 and below two. */
export function starsFor(value: number): number {
  return value >= 82 ? 5 : value >= 67 ? 4 : value >= 45 ? 3 : value >= 30 ? 2 : 1;
}

/**
 * The public view of a jockey (DESIGN.md §9): each attribute as stars, read from the truth with
 * a little noise that narrows with every ride for the player's yard. Jockeys are public figures,
 * so the noise is small from the start.
 */
export function jockeyStars(world: World, jockey: Jockey): Record<StarredAttribute, number> {
  const rides = world.runs.filter(
    (r) => r.jockey_person === jockey.id && r.stable_id === world.player_stable_id,
  ).length;
  return jockeyStarsFromRides(world.seed, jockey, rides);
}

/** `jockeyStars` with the rides for the player's yard already counted (for many riders at once). */
export function jockeyStarsFromRides(
  seed: string,
  jockey: Jockey,
  rides: number,
): Record<StarredAttribute, number> {
  const sd = JOCKEYS.starSd / Math.sqrt(1 + rides / JOCKEYS.starRidesHalf);
  const out = {} as Record<StarredAttribute, number>;
  for (const key of JOCKEYS.starred) {
    out[key] = starsFor(jockey.attributes[key] + z(seed, jockey.id, key) * sd);
  }
  return out;
}

/** The overall stars: the mean of a rider's stars, to the nearest half. */
export function overallStars(stars: Record<StarredAttribute, number>): number {
  const v = Object.values(stars);
  return Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 2) / 2;
}

/** An apprentice's claim by career winners (the GB thresholds: 20, 50, 95). */
export const claimForWins = claimFor;

/**
 * Monday (DESIGN.md §9): each rider's winners of the week counted to their career, the claim
 * cut at its thresholds, form read from the last thirty days and confidence moved by the week.
 */
export function jockeyWeek(world: World, date: IsoDate): World {
  const weekFrom = addDays(date, -7);
  const formFrom = addDays(date, -JOCKEYS.formDays);
  const week = new Map<string, { rides: number; wins: number }>();
  const form = new Map<string, { rides: number; wins: number }>();
  for (const r of world.runs) {
    if (r.date >= date) continue;
    if (r.date >= formFrom) {
      const f = form.get(r.jockey_person) ?? { rides: 0, wins: 0 };
      f.rides++;
      if (r.position === 1) f.wins++;
      form.set(r.jockey_person, f);
    }
    if (r.date >= weekFrom) {
      const w = week.get(r.jockey_person) ?? { rides: 0, wins: 0 };
      w.rides++;
      if (r.position === 1) w.wins++;
      week.set(r.jockey_person, w);
    }
  }
  return {
    ...world,
    people: world.people.map((p) => {
      if (p.role !== "jockey" || p.retired_on) return p;
      const w = week.get(p.id) ?? { rides: 0, wins: 0 };
      const f = form.get(p.id);
      const career_wins = p.career_wins + w.wins;
      const apprentice = p.apprentice && career_wins < 95;
      let confidence = p.attributes.confidence;
      confidence += w.wins * JOCKEYS.confidenceWin;
      if (w.rides >= 5 && w.wins === 0) confidence -= JOCKEYS.confidenceBlank;
      confidence += (JOCKEYS.confidenceMiddle - confidence) * JOCKEYS.confidenceDrift;
      return {
        ...p,
        career_wins,
        apprentice,
        attributes: {
          ...p.attributes,
          claim: claimForWins(apprentice, career_wins),
          form:
            f && f.rides > 0
              ? Math.round(Math.max(1, Math.min(100, (f.wins / f.rides) * JOCKEYS.formPerStrike)))
              : p.attributes.form,
          confidence: Math.round(Math.max(1, Math.min(100, confidence))),
        },
      };
    }),
  };
}

/**
 * 1 January (DESIGN.md §9): a year of a career for every rider: the young improve, the old
 * decline, some of the oldest retire, and as many new apprentices come in as went out.
 */
export function jockeysNewYear(world: World, date: IsoDate): World {
  if (date.slice(5) !== "01-01") return world;
  const year = date.slice(0, 4);
  let retired = 0;
  const people = world.people.map((p) => {
    if (p.role !== "jockey" || p.retired_on) return p;
    const rng = createRng(`${world.seed}/jockey-year:${year}:${p.id}`);
    const age = racingAge(p.dob, date);
    if (
      age >= JOCKEYS.retireAt ||
      (age >= JOCKEYS.retireFrom &&
        rng.fork("retire").next() < JOCKEYS.retirePerYear * (age - JOCKEYS.retireFrom + 1))
    ) {
      retired++;
      return { ...p, retired_on: date };
    }
    const attributes = { ...p.attributes };
    for (const k of JOCKEYS.starred) {
      const r = rng.fork(k);
      const delta =
        age < JOCKEYS.improveUntil
          ? r.int(JOCKEYS.improvePerYear[0], JOCKEYS.improvePerYear[1])
          : age >= JOCKEYS.declineFrom
            ? -r.int(JOCKEYS.declinePerYear[0], JOCKEYS.declinePerYear[1])
            : 0;
      attributes[k] = Math.max(1, Math.min(100, attributes[k] + delta));
    }
    return { ...p, attributes };
  });
  if (retired === 0) return { ...world, people };
  // New apprentices, with ids after everyone's, so the world's order holds.
  const maxId = people.reduce((m, p) => Math.max(m, Number(p.id.replace(/\D/g, "")) || 0), 0);
  const fresh = Array.from({ length: retired }, (_, i) =>
    generatePerson(createRng(`${world.seed}/apprentice:${year}:${i}`), "jockey", {
      id: `person_${String(maxId + 1 + i).padStart(ID_PAD, "0")}`,
      season_year: Number(year),
      stable_id: null,
      jockey_tier: "apprentice" as JockeyTier,
    }),
  ).map((j) =>
    j.role === "jockey"
      ? {
          ...j,
          career_wins: 0,
          apprentice: true,
          attributes: { ...j.attributes, claim: 7 as const },
        }
      : j,
  );
  return { ...world, people: [...people, ...fresh] };
}

/** Whether a rider is out (banned or hurt) on a day. */
export function unavailableOn(j: Jockey, date: IsoDate): boolean {
  return (
    (j.banned_until !== null && j.banned_until !== undefined && j.banned_until >= date) ||
    (j.injured_until !== null && j.injured_until !== undefined && j.injured_until >= date)
  );
}
