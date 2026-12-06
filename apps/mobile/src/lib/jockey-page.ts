import {
  type Jockey,
  jockeyRecord,
  jockeyStars,
  type Run,
  racingAge,
  type StarredAttribute,
  standingOf,
  type World,
} from "@stable/sim";

/**
 * The jockey page and list (DESIGN.md §9 "The jockeys", screens; brief 6.8 §6–7, 5 Dec 2026):
 * the public view only: stars and records, strengths in words, never the attributes. Pure.
 */

export const STAR_LABEL: Record<StarredAttribute, string> = {
  pace_judgement: "Judge of pace",
  tactics: "Tactics",
  strength: "Finishing",
  timing: "Timing",
  starts: "From the stalls",
  big_race_temperament: "Big-race nerve",
  horse_handling: "Settling a keen one",
  green_horses: "Educating young horses",
};

const STRENGTH: Record<StarredAttribute, string> = {
  pace_judgement: "a fine judge of pace",
  tactics: "always in the right place",
  strength: "a strong finisher",
  timing: "times it to perfection",
  starts: "quick from the stalls",
  big_race_temperament: "ice-cool on the big days",
  horse_handling: "settles a keen horse",
  green_horses: "good with young horses",
};

const WEAKNESS: Record<StarredAttribute, string> = {
  pace_judgement: "can go too fast in front",
  tactics: "can get stuck in a big field",
  strength: "not the strongest in a finish",
  timing: "can get there too soon",
  starts: "can be slow away",
  big_race_temperament: "can freeze on the big days",
  horse_handling: "struggles to settle a hard puller",
  green_horses: "rough on a young horse",
};

/** "Strong finisher, quick from the stalls; can get there too soon." */
export function strengthsWords(world: World, j: Jockey): string {
  const stars = jockeyStars(world, j);
  const keys = Object.keys(stars) as StarredAttribute[];
  const best = keys.filter((k) => stars[k] >= 4).slice(0, 2);
  const worst = keys.filter((k) => stars[k] <= 2).slice(0, 1);
  const good = best.map((k) => STRENGTH[k]);
  const bad = worst.map((k) => WEAKNESS[k]);
  const first = good.length > 0 ? good.join(", ") : "a sound, workmanlike rider";
  const text = bad.length > 0 ? `${first}; ${bad.join(", ")}` : first;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

export const STANDING_LABEL = {
  elite: "Elite",
  good: "Good",
  journeyman: "Journeyman",
  apprentice: "Apprentice",
} as const;

/** "Warm", "Friendly", "Neutral", "Cool", "Cold" for the relationship. */
export function relationshipWords(r: number): string {
  return r >= 40 ? "Warm" : r >= 15 ? "Friendly" : r > -15 ? "Neutral" : r > -40 ? "Cool" : "Cold";
}

export interface Tally {
  key: string;
  rides: number;
  wins: number;
}

function tally(runs: readonly Run[], keyOf: (r: Run) => string): Tally[] {
  const m = new Map<string, Tally>();
  for (const r of runs) {
    const k = keyOf(r);
    const t = m.get(k) ?? { key: k, rides: 0, wins: 0 };
    t.rides++;
    if (r.position === 1) t.wins++;
    m.set(k, t);
  }
  return [...m.values()].sort(
    (a, b) => b.wins - a.wins || b.rides - a.rides || (a.key < b.key ? -1 : 1),
  );
}

function band(d: number): string {
  return d <= 6 ? "5f–6f" : d <= 8 ? "7f–1m" : d <= 11 ? "9f–1m3f" : "1m4f and up";
}

/** The Record tab: this season and last, by course and by distance, and the big races won. */
export function jockeyRecordView(world: World, j: Jockey) {
  const year = Number(world.current_date.slice(0, 4));
  const runs = world.runs.filter((r) => r.jockey_person === j.id);
  const tracks = new Map(world.tracks.map((t) => [t.id, t.name.replace(/ \(.*\)$/, "")]));
  const races = new Map(world.races.map((r) => [r.id, r]));
  const horses = new Map(world.horses.map((h) => [h.id, h.name]));
  return {
    thisSeason: jockeyRecord(world, j.id, year),
    lastSeason: jockeyRecord(world, j.id, year - 1),
    byCourse: tally(runs, (r) => tracks.get(r.track_id) ?? "?").slice(0, 6),
    byDistance: tally(runs, (r) => band(r.distance_f)),
    bigWins: runs
      .filter((r) => r.position === 1 && r.pattern_level)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 10)
      .map((r) => ({
        id: r.id,
        race: races.get(r.race_id)?.name ?? "",
        horse: horses.get(r.horse_id) ?? "",
        date: r.date,
      })),
  };
}

/** The With us tab: rides for our yard, latest first, with the form book's line. */
export function ridesWithUs(world: World, j: Jockey) {
  const races = new Map(world.races.map((r) => [r.id, r]));
  const horses = new Map(world.horses.map((h) => [h.id, h.name]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t.name.replace(/ \(.*\)$/, "")]));
  return world.runs
    .filter((r) => r.jockey_person === j.id && r.stable_id === world.player_stable_id)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 20)
    .map((r) => ({
      id: r.id,
      date: r.date,
      horse: horses.get(r.horse_id) ?? "",
      race: races.get(r.race_id)?.name ?? "",
      track: tracks.get(r.track_id) ?? "",
      place: `${r.position}/${r.runners}`,
      phrase: r.phrase,
    }));
}

/** The header facts. */
export function jockeyHeader(world: World, j: Jockey) {
  const first = (j.retainers ?? []).find(
    (r) => r.call === "first" && r.from <= world.current_date && r.ends >= world.current_date,
  );
  const yard = first ? (world.stables.find((s) => s.id === first.stable_id)?.name ?? null) : null;
  const out =
    j.banned_until && j.banned_until >= world.current_date
      ? `Banned until ${j.banned_until}`
      : j.injured_until && j.injured_until >= world.current_date
        ? `Injured until ${j.injured_until}`
        : null;
  return {
    age: racingAge(j.dob, world.current_date),
    standing: STANDING_LABEL[standingOf(j)],
    firstCall: yard,
    relationship: relationshipWords(j.relationship_to_player),
    out,
  };
}
