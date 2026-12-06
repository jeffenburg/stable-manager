import { names as defaultNames } from "@stable/content";
import { loadJurisdiction, loadTracks, loadWfa, loadYearTemplate } from "../content";
import { createRng, type Rng } from "../rng";
import type {
  Archetype,
  Difficulty,
  Horse,
  IsoDate,
  Jockey,
  Owner,
  Person,
  Stable,
  StaffRole,
  Trainer,
  World,
} from "../schema";
import { sortById } from "../schema/ordering";
import { addDays } from "../time/date";
import { ARCHETYPE_WEIGHTS } from "./archetypes";
import { generateCalendar } from "./calendar";
import { generateHorse } from "./horse";
import { classifyHorseName, generateHorseName, MAX_HORSE_NAME_LENGTH } from "./names";
import { generatePerson, type JockeyTier } from "./person";
import { generateSilks } from "./silks";
import { generateStable } from "./stable";
import { weightedPick } from "./util";

/**
 * generateWorld(seed): the Phase 0 gate (DESIGN.md §18). Produces the
 * vertical-slice world: 28 tracks, 64 stables, 3,000 horses with owners,
 * jockeys and staff, and a 16-week summer calendar. Same seed, same world.
 *
 * Every entity draws from a fork named after the entity, so adding a draw to
 * one generator never shifts another entity's values.
 */

export interface WorldGenOptions {
  /** World id. Defaults to `world_<seed>`; the API passes a UUID so saves are globally unique. */
  id?: string;
  stables?: number;
  horses?: number;
  /** A Monday. Default 2026-04-27, so week 1 ends with the spring classics. */
  season_start?: IsoDate;
  jurisdiction?: string;
  difficulty?: Difficulty;
}

export const DEFAULT_WORLD_OPTIONS: Required<Omit<WorldGenOptions, "id">> = {
  stables: 64,
  horses: 3000,
  season_start: "2026-04-27",
  jurisdiction: "GB",
  difficulty: {
    preset: "classic",
    starting_cash: 18000,
    perception_noise: 1,
    world_competence: 0.7,
    allow_reload: true,
  },
};

/** Age mix of horses in training at the start of a flat season (DESIGN.md §3: aged 2–10). */
const AGE_WEIGHTS: ReadonlyArray<readonly [number, number]> = [
  [2, 25],
  [3, 30],
  [4, 20],
  [5, 12],
  [6, 7],
  [7, 3.5],
  [8, 1.5],
  [9, 0.7],
  [10, 0.3],
];

/** Where yards sit, by travel hub. Newmarket and Lambourn dominate the flat. */
const HUB_WEIGHTS: Record<string, number> = {
  hub_newmarket: 35,
  hub_lambourn: 20,
  hub_malton: 15,
  hub_middleham: 15,
  hub_epsom: 15,
};

/** Zero-padding width for sequential ids, so string order equals numeric order up to 99,999. */
export const ID_PAD = 5;

const OWNERS_PER_HORSE = 0.3;
/** The jockeys' pyramid for a 64-yard world (DESIGN.md §9; 5 Dec 2026). */
export const JOCKEY_PYRAMID = { elite: 6, good: 15, journeyman: 39, apprentice: 30 } as const;

export function generateWorld(seed: string, options: WorldGenOptions = {}): World {
  const opts = { ...DEFAULT_WORLD_OPTIONS, ...options };
  const seasonYear = Number(opts.season_start.slice(0, 4));
  const rng = createRng(seed);

  const jurisdiction = loadJurisdiction(opts.jurisdiction);
  // Ordering invariant (schema/ordering.ts): every array sorted by id, courses too.
  const tracks = sortById(loadTracks().filter((t) => t.jurisdiction === jurisdiction.code)).map(
    (t) => ({ ...t, courses: sortById(t.courses) }),
  );
  const hubs = jurisdiction.travel_hubs.map((h) => [h, HUB_WEIGHTS[h.id] ?? 10] as const);

  const pad = (n: number) => String(n).padStart(ID_PAD, "0");
  const people: Person[] = [];
  const stables: Stable[] = [];
  const horses: Horse[] = [];

  // 1. Trainers and their stables.
  const trainers: Trainer[] = [];
  for (let i = 0; i < opts.stables; i++) {
    const stableId = `stable_${pad(i + 1)}`;
    const trainerRng = rng.fork(`trainer:${i}`);
    const trainer = generatePerson(trainerRng, "trainer", {
      id: `person_${pad(people.length + 1)}`,
      season_year: seasonYear,
      stable_id: stableId,
    }) as Trainer;
    const hub = weightedPick(trainerRng.fork("hub"), hubs);
    const stable = generateStable(rng.fork(`stable:${i}`), {
      id: stableId,
      trainer,
      hub: { id: hub.id, location: hub.location },
    });
    trainers.push(trainer);
    people.push(trainer);
    stables.push(stable);
  }

  // 2. Horses per stable, proportional to box count, totalling exactly opts.horses.
  const allocation = allocateProportionally(
    stables.map((s) => s.box_count),
    opts.horses,
  );
  for (const [i, stable] of stables.entries()) {
    const n = allocation[i] ?? 0;
    if (n > stable.box_count) stable.box_count = n + rng.fork(`boxes:${i}`).int(0, 3);
  }

  // 3. Owners, horses and staff for each stable. Silks are unique across the world.
  const usedNames = new Set<string>();
  const usedSilks = new Set<string>();
  for (const [i, stable] of stables.entries()) {
    const horseCount = allocation[i] ?? 0;
    const stableRng = rng.fork(`yard:${i}`);

    const ownerCount = Math.max(1, Math.round(horseCount * OWNERS_PER_HORSE));
    const owners: Owner[] = [];
    for (let o = 0; o < ownerCount; o++) {
      const owner = generatePerson(stableRng.fork(`owner:${o}`), "owner", {
        id: `person_${pad(people.length + 1)}`,
        season_year: seasonYear,
        stable_id: stable.id,
      }) as Owner;
      owner.silks = generateSilks(stableRng.fork(`silks:${o}`), usedSilks);
      owners.push(owner);
      people.push(owner);
    }

    for (let h = 0; h < horseCount; h++) {
      const horseRng = stableRng.fork(`horse:${h}`);
      const age = weightedPick(horseRng.fork("age"), AGE_WEIGHTS);
      const archetype = pickArchetype(horseRng.fork("archetype"), age);
      // The first owners each get one horse; the rest go by wealth.
      const owner =
        h < owners.length
          ? (owners[h] as Owner)
          : weightedPick(
              horseRng.fork("owner"),
              owners.map((o) => [o, o.attributes.wealth] as const),
            );
      const horse = generateHorse(horseRng, archetype, age, {
        id: `horse_${pad(horses.length + 1)}`,
        owner_id: owner.id,
        stable_id: stable.id,
        season_year: seasonYear,
      });
      horse.name = uniqueName(horse.name, usedNames, horseRng.fork("rename"));
      for (const mark of horse.state.handicap_marks) {
        if (mark.mark !== null) mark.last_assessed = addDays(opts.season_start, -7);
      }
      horses.push(horse);
    }

    for (const role of staffPlan(stable.box_count, horseCount)) {
      const staff = generatePerson(stableRng.fork(`staff:${people.length}`), "staff", {
        id: `person_${pad(people.length + 1)}`,
        season_year: seasonYear,
        stable_id: stable.id,
        staff_role: role,
      });
      people.push(staff);
    }
  }

  // 4. Freelance jockeys, in a pyramid (DESIGN.md §9 "The jockeys"; 5 Dec 2026): for 64 yards
  // six elite, fifteen good, thirty-nine journeymen and thirty apprentices; fewer for a smaller world.
  const scale = Math.max(0.5, opts.stables / 64);
  const plan: Array<[JockeyTier, number]> = [
    ["elite", Math.max(2, Math.round(JOCKEY_PYRAMID.elite * scale))],
    ["good", Math.max(4, Math.round(JOCKEY_PYRAMID.good * scale))],
    ["journeyman", Math.max(10, Math.round(JOCKEY_PYRAMID.journeyman * scale))],
    ["apprentice", Math.max(8, Math.round(JOCKEY_PYRAMID.apprentice * scale))],
  ];
  let j = 0;
  for (const [tier, count] of plan) {
    for (let k = 0; k < count; k++, j++) {
      people.push(
        generatePerson(rng.fork(`jockey:${j}`), "jockey", {
          id: `person_${pad(people.length + 1)}`,
          season_year: seasonYear,
          stable_id: null,
          jockey_tier: tier,
        }),
      );
    }
  }

  // 4b. The AI yards' retainers (DESIGN.md §7; 5 Dec 2026): the best yards hold first call on
  // most of the elite riders, the next ones on half the good ones, for the year.
  {
    const byRep = [...stables].sort(
      (a, b) => b.reputation - a.reputation || (a.id < b.id ? -1 : 1),
    );
    const riders = people.filter((p): p is Jockey => p.role === "jockey");
    const skill = (j: Jockey) =>
      (j.attributes.pace_judgement +
        j.attributes.tactics +
        j.attributes.strength +
        j.attributes.timing) /
      4;
    const elite = riders
      .filter((j) => !j.apprentice && skill(j) >= 82)
      .sort((a, b) => skill(b) - skill(a));
    const good = riders
      .filter((j) => !j.apprentice && skill(j) >= 66 && skill(j) < 82)
      .sort((a, b) => skill(b) - skill(a));
    const retained = [
      ...elite.slice(0, Math.max(1, elite.length - 1)).map((j) => [j, 55_000] as const),
      ...good.filter((_, i) => i % 2 === 0).map((j) => [j, 14_000] as const),
    ];
    retained.forEach(([j, fee], i) => {
      const yard = byRep[i];
      if (!yard) return;
      j.retainers = [
        {
          stable_id: yard.id,
          call: "first",
          fee,
          from: seasonYear + "-01-01",
          ends: seasonYear + "-12-31",
          passed_over: 0,
        },
      ];
    });
  }

  // 5. Calendar.
  // The rest of this calendar year from the turf start (DESIGN.md §4 "The racing year").
  const { fixtures, races } = generateCalendar(rng.fork("calendar"), loadYearTemplate(), {
    year: Number(opts.season_start.slice(0, 4)),
    from: opts.season_start,
    rules: jurisdiction.rules,
    tracks,
    default_penalties: loadWfa().pattern_penalties_lb,
  });

  return {
    id: options.id ?? `world_${seed}`,
    seed,
    current_date: opts.season_start,
    rating_scale: 2,
    economy_version: 2,
    difficulty: opts.difficulty,
    player_stable_id: null,
    player: null,
    jurisdictions: [jurisdiction],
    tracks,
    stables,
    people,
    horses,
    fixtures,
    races,
    entries: [],
    runs: [],
    race_logs: [],
    messages: [],
    transactions: [],
  };
}

// ---------------------------------------------------------------------------

/** Archetype mix by age: speedy two-year-olds are a juvenile phenomenon. */
export function pickArchetype(rng: Rng, age: number): Archetype {
  const weights = ARCHETYPE_WEIGHTS.map(([key, w]) => {
    if (key === "speedy_2yo") return [key, age === 2 ? w * 3 : age === 3 ? w : 0] as const;
    if (key === "stayer" && age === 2) return [key, w * 0.3] as const;
    return [key, w] as const;
  });
  return weightedPick(rng, weights);
}

/** Largest-remainder apportionment: integer shares of `total` proportional to `weights`. */
export function allocateProportionally(weights: readonly number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / sum) * total);
  const shares = raw.map(Math.floor);
  let remaining = total - shares.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => [r - Math.floor(r), i] as const)
    .sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (remaining <= 0) break;
    shares[i] = (shares[i] ?? 0) + 1;
    remaining--;
  }
  return shares;
}

/** Staff a yard needs for its size (DESIGN.md §9 "Stable staff"). */
export function staffPlan(boxes: number, horses: number): StaffRole[] {
  const plan: StaffRole[] = ["head_lad", "vet", "farrier"];
  if (boxes >= 30) plan.push("assistant_trainer");
  if (boxes >= 25) plan.push("travelling_head");
  if (boxes >= 20) plan.push("secretary");
  if (boxes >= 40) plan.push("physio");
  for (let i = 0; i < Math.max(1, Math.ceil(horses / 12)); i++) plan.push("work_rider");
  for (let i = 0; i < Math.max(1, Math.ceil(horses / 4)); i++) plan.push("stable_hand");
  return plan;
}

/**
 * Keep horse names unique within the world: redraw from the pattern generator,
 * then as a last resort suffix a numeral (still within 18 characters).
 */
function uniqueName(name: string, used: Set<string>, rng: Rng): string {
  let candidate = name;
  // Redraw in the same pattern first so the pattern mix survives collisions,
  // then fall back to any pattern.
  const pattern = classifyHorseName(name, defaultNames);
  for (let attempt = 0; used.has(candidate) && attempt < 40; attempt++) {
    candidate = generateHorseName(
      rng.fork(`retry:${attempt}`),
      defaultNames,
      attempt < 12 ? pattern : undefined,
    );
  }
  const numerals = ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  for (let k = 0; used.has(candidate); k++) {
    const suffix = numerals[k] ?? String(k + 2);
    const base = name.slice(0, MAX_HORSE_NAME_LENGTH - suffix.length - 1).trimEnd();
    candidate = `${base} ${suffix}`;
  }
  used.add(candidate);
  return candidate;
}
