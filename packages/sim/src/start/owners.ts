import { generateHorse } from "../generate/horse";
import { generatePerson } from "../generate/person";
import { generateSilks } from "../generate/silks";
import { pickArchetype } from "../generate/world";
import type { Rng } from "../rng";
import type { Horse, Owner, OwnerType, World } from "../schema";
import { sortById } from "../schema/ordering";
import { silksKey } from "../schema/silks";
import { ID_PAD } from "./ids";
import { START } from "./sales";

/**
 * The first owner (DESIGN.md §14 "New career flow", the gentler start): three
 * owners of different types, each sending two horses and paying the fees.
 * Owners and horses are generated for the purpose, so choosing one never
 * disturbs the generated world. The horses come from the breeder or from a
 * yard that is closing, never out of an AI stable.
 */

export type HorseOrigin = "breeder" | "closing_yard" | "private_purchase";

export interface FirstOwnerOption {
  owner: Owner;
  horses: [Horse, Horse];
  /** What the owner pays per horse per day. */
  fee_per_day: number;
  origin: HorseOrigin;
}

/** Types offered, with the value band their horses sit in. */
const OFFERED: ReadonlyArray<readonly [OwnerType, number, number]> = [
  // On real prices (4 Dec 2026): a little better than the sale's lots, a businessman best.
  ["farmer_breeder", 6_000, 22_000],
  ["businessman", 15_000, 45_000],
  ["syndicate", 5_000, 18_000],
  ["hobby", 5_000, 15_000],
];

export const OWNER_TYPE_LABEL: Record<OwnerType, string> = {
  hobby: "Hobby owner",
  syndicate: "Small syndicate",
  businessman: "Businessman",
  farmer_breeder: "Farmer-breeder",
  patron: "Major owner",
  overseas: "Overseas operation",
};

export function patienceWords(patience: number): string {
  return patience < 38 ? "impatient" : patience < 62 ? "fair-minded" : "patient";
}

export function ambitionWords(ambition: number): string {
  return ambition < 40 ? "fun first" : ambition < 65 ? "modest ambition" : "wants Saturdays";
}

export function loyaltyWords(loyalty: number): string {
  return loyalty < 38 ? "restless" : loyalty < 62 ? "fair" : "loyal";
}

/** "Farmer-breeder · patient · modest ambition · £55/day" */
export function ownerTraitLine(option: FirstOwnerOption): string {
  const a = option.owner.attributes;
  const second =
    option.owner.attributes.owner_type === "syndicate"
      ? loyaltyWords(a.loyalty)
      : patienceWords(a.patience);
  return `${OWNER_TYPE_LABEL[a.owner_type]} · ${second} · ${ambitionWords(a.ambition)} · £${option.fee_per_day}/day`;
}

/** Syndicates go by a partnership name; everyone else by initial and surname. */
export function ownerDisplayName(owner: Owner): string {
  if (owner.attributes.owner_type === "syndicate") return `The ${owner.last_name} Partnership`;
  return `${owner.first_name.charAt(0)}. ${owner.last_name}`;
}

/** The daily fee an owner of this wealth is content to pay. */
export function feeForWealth(wealth: number): number {
  return Math.round(35 + wealth * 0.45);
}

function pad(n: number): string {
  return String(n).padStart(ID_PAD, "0");
}

/** A horse in the band: redrawn up to 24 times, then whatever came last. */
function horseInBand(
  rng: Rng,
  id: string,
  ownerId: string,
  stableId: string,
  kind: "young" | "in_training",
  band: readonly [number, number],
  seasonYear: number,
): Horse {
  let last: Horse | null = null;
  for (let attempt = 0; attempt < 24; attempt++) {
    const r = rng.fork(`try:${attempt}`);
    const age = kind === "young" ? r.fork("age").int(2, 3) : r.fork("age").int(4, 7);
    const horse = generateHorse(r.fork("horse"), pickArchetype(r.fork("archetype"), age), age, {
      id,
      owner_id: ownerId,
      stable_id: stableId,
      season_year: seasonYear,
    });
    last = horse;
    if (horse.value < band[0] || horse.value > band[1]) continue;
    const mark = horse.state.handicap_marks[0]?.mark ?? null;
    if (kind === "in_training" && mark === null) continue;
    return horse;
  }
  return last as Horse;
}

/**
 * Three offers: distinct owner types, two horses each (one young, one in
 * training with a mark), silks unique against the world's owners. Ids follow
 * the sale lots' so both can come from the same world.
 */
export function startingOwners(world: World, rng: Rng): FirstOwnerOption[] {
  const stableId = world.player_stable_id;
  if (!stableId) throw new Error("startingOwners: the world has no player stable");
  const seasonYear = Number(world.current_date.slice(0, 4));
  const taken = new Set<string>();
  for (const p of world.people) if (p.role === "owner") taken.add(silksKey(p.silks));

  // Three distinct types, the farmer-breeder and the businessman usually among them.
  const pool = [...OFFERED];
  const chosen: (typeof OFFERED)[number][] = [];
  const typeRng = rng.fork("types");
  while (chosen.length < 3 && pool.length > 0) {
    const weights = pool.map((o) => (o[0] === "hobby" ? 0.6 : 1));
    let r = typeRng.next() * weights.reduce((a, b) => a + b, 0);
    let idx = 0;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i] ?? 0;
      if (r < 0) {
        idx = i;
        break;
      }
    }
    chosen.push(pool.splice(idx, 1)[0] as (typeof OFFERED)[number]);
  }

  const nextPerson = world.people.length + 1;
  const nextHorse = world.horses.length + 1 + START.lots;
  return chosen.map(([type, lo, hi], i) => {
    const r = rng.fork(`owner:${i}`);
    const owner = generatePerson(r.fork("person"), "owner", {
      id: `person_${pad(nextPerson + i)}`,
      season_year: seasonYear,
      stable_id: stableId,
      owner_type: type,
    }) as Owner;
    owner.silks = generateSilks(r.fork("silks"), taken);
    const band = [lo, hi] as const;
    const young = horseInBand(
      r.fork("young"),
      `horse_${pad(nextHorse + i * 2)}`,
      owner.id,
      stableId,
      "young",
      band,
      seasonYear,
    );
    const older = horseInBand(
      r.fork("older"),
      `horse_${pad(nextHorse + i * 2 + 1)}`,
      owner.id,
      stableId,
      "in_training",
      band,
      seasonYear,
    );
    const origin: HorseOrigin =
      type === "farmer_breeder"
        ? "breeder"
        : r.fork("origin").next() < 0.6
          ? "closing_yard"
          : "private_purchase";
    return {
      owner,
      horses: [young, older],
      fee_per_day: feeForWealth(owner.attributes.wealth),
      origin,
    };
  });
}

/** Where the horses are coming from, for the owner's first message. */
export function originWords(origin: HorseOrigin): string {
  switch (origin) {
    case "breeder":
      return "They are homebreds; they come to you straight from the farm.";
    case "closing_yard":
      return "They are moving from a yard that is closing at the end of the month.";
    case "private_purchase":
      return "They were bought privately last month and have never been with a trainer.";
  }
}

/**
 * Take the owner: they join the world's people with the player's stable, their
 * two horses join the yard, the balance is the cash in the bank, and the start
 * is recorded. The fee is the stable's fee from here on.
 */
export function chooseFirstOwner(world: World, option: FirstOwnerOption): World {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  if (!stable) throw new Error("chooseFirstOwner: no player stable");
  return {
    ...world,
    people: sortById([...world.people, option.owner]),
    horses: sortById([...world.horses, ...option.horses]),
    stables: world.stables.map((s) =>
      s.id === stable.id
        ? { ...s, balance: world.difficulty.starting_cash, fee_per_day: option.fee_per_day }
        : s,
    ),
    player: world.player ? { ...world.player, start: "first_owner" } : null,
  };
}
