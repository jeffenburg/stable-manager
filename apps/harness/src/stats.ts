import { type Archetype, ArchetypeSchema, overallAbility, type World } from "@stable/sim";

/**
 * World statistics for the tuning loop (DESIGN.md §17). Pure: takes a World,
 * returns numbers. The CLI formats them; tests assert on them.
 */

export interface AgeRow {
  age: number;
  count: number;
  mean_ability: number;
  mean_potential: number;
}

export interface ArchetypeRow {
  archetype: Archetype;
  count: number;
  share: number;
  mean_ability: number;
}

export interface WorldStats {
  seed: string;
  counts: {
    tracks: number;
    stables: number;
    horses: number;
    trainers: number;
    jockeys: number;
    owners: number;
    staff: number;
    fixtures: number;
    races: number;
    pattern_races: number;
  };
  horses_per_stable: { min: number; median: number; max: number };
  by_age: AgeRow[];
  by_archetype: ArchetypeRow[];
}

export function worldStats(world: World): WorldStats {
  const seasonYear = Number(world.current_date.slice(0, 4));
  const ageOf = (dob: string) => seasonYear - Number(dob.slice(0, 4));

  const roles = { trainer: 0, jockey: 0, owner: 0, staff: 0 };
  for (const p of world.people) roles[p.role]++;

  const perStable = world.stables
    .map((s) => world.horses.filter((h) => h.stable_id === s.id).length)
    .sort((a, b) => a - b);

  const byAge = new Map<number, { ability: number[]; potential: number[] }>();
  const byArchetype = new Map<Archetype, number[]>();
  for (const h of world.horses) {
    const ability = overallAbility(h.true_attributes);
    const age = ageOf(h.dob);
    const a = byAge.get(age) ?? { ability: [], potential: [] };
    a.ability.push(ability);
    a.potential.push(h.true_attributes.potential);
    byAge.set(age, a);
    byArchetype.set(h.archetype, [...(byArchetype.get(h.archetype) ?? []), ability]);
  }

  return {
    seed: world.seed,
    counts: {
      tracks: world.tracks.length,
      stables: world.stables.length,
      horses: world.horses.length,
      trainers: roles.trainer,
      jockeys: roles.jockey,
      owners: roles.owner,
      staff: roles.staff,
      fixtures: world.fixtures.length,
      races: world.races.length,
      pattern_races: world.races.filter((r) => r.pattern_level !== null).length,
    },
    horses_per_stable: {
      min: perStable[0] ?? 0,
      median: perStable[Math.floor(perStable.length / 2)] ?? 0,
      max: perStable[perStable.length - 1] ?? 0,
    },
    by_age: [...byAge.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([age, v]) => ({
        age,
        count: v.ability.length,
        mean_ability: round1(mean(v.ability)),
        mean_potential: round1(mean(v.potential)),
      })),
    by_archetype: ArchetypeSchema.options.map((archetype) => {
      const xs = byArchetype.get(archetype) ?? [];
      return {
        archetype,
        count: xs.length,
        share: world.horses.length === 0 ? 0 : round1((100 * xs.length) / world.horses.length),
        mean_ability: xs.length === 0 ? 0 : round1(mean(xs)),
      };
    }),
  };
}

function mean(xs: number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}
