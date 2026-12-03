import { names as defaultNames, type NameLists } from "@stable/content";
import type { Rng } from "../rng";
import type { Facilities, Id, LatLng, Stable, Trainer } from "../schema";
import { clamp, normalClamped, round, weightedPick } from "./util";

export interface StableGenContext {
  id: Id;
  /** The trainer who runs the yard. The stable takes its name from them. */
  trainer: Trainer;
  /** Travel hub the yard sits near. Defaults to a Newmarket placeholder. */
  hub?: { id: Id; location: LatLng };
  names?: NameLists;
}

/** Placeholder until jurisdiction content supplies hubs (step 6). */
const DEFAULT_HUB = { id: "hub_newmarket", location: { lat: 52.245, lng: 0.405 } };

type SizeClass = "small" | "medium" | "large";
const SIZE_CLASSES: ReadonlyArray<readonly [SizeClass, number]> = [
  ["small", 45],
  ["medium", 40],
  ["large", 15],
];
const BOX_RANGE: Record<SizeClass, readonly [number, number]> = {
  small: [8, 20],
  medium: [21, 50],
  large: [51, 120],
};

/**
 * Generate an AI stable for a trainer. Deterministic for a given rng; each
 * concern draws from its own fork.
 */
export function generateStable(rng: Rng, ctx: StableGenContext): Stable {
  const nameLists = ctx.names ?? defaultNames;
  const hub = ctx.hub ?? DEFAULT_HUB;
  const idRng = rng.fork("identity");
  const sizeRng = rng.fork("size");
  const moneyRng = rng.fork("money");
  const facRng = rng.fork("facilities");

  const suffix = weightedPick(idRng, [
    ["Racing", 60],
    ["Racing Stables", 25],
    ["Stables", 15],
  ] as const);
  const yardSuffix = weightedPick(idRng, [
    ["Stables", 45],
    ["Yard", 20],
    ["Farm", 20],
    ["Lodge", 15],
  ] as const);

  // Bigger yards tend to belong to better-known trainers.
  const sizeClass = weightedPick(
    sizeRng,
    SIZE_CLASSES.map(([k, w]) => {
      const rep = ctx.trainer.reputation;
      const tilt = k === "large" ? rep / 40 : k === "small" ? (100 - rep) / 60 : 1;
      return [k, w * tilt] as const;
    }),
  );
  const [minBoxes, maxBoxes] = BOX_RANGE[sizeClass];
  const box_count = sizeRng.int(minBoxes, maxBoxes);

  const reputation = normalClamped(moneyRng, ctx.trainer.reputation, 5, 1, 100);
  const balance =
    Math.round((box_count * moneyRng.normal(1200, 400) + moneyRng.normal(0, 5000)) / 100) * 100;
  const overdraft_limit = Math.round((10000 + reputation * 600) / 500) * 500;
  const fee_per_day = Math.round(clamp(35 + reputation * 0.5 + moneyRng.normal(0, 5), 30, 120));

  return {
    id: ctx.id,
    name: `${ctx.trainer.last_name} ${suffix}`,
    trainer_person: ctx.trainer.id,
    is_player: false,
    yard: {
      name: `${idRng.pick(nameLists.places)} ${yardSuffix}`,
      location: {
        lat: round(hub.location.lat + idRng.normal(0, 0.15), 4),
        lng: round(hub.location.lng + idRng.normal(0, 0.2), 4),
      },
      nearest_hub: hub.id,
    },
    reputation,
    integrity: normalClamped(moneyRng, 85, 10, 40, 100),
    balance,
    overdraft_limit,
    box_count,
    facilities: generateFacilities(facRng, box_count, ctx.trainer.attributes.personality),
    fee_per_day,
    training_policy: null,
  };
}

function generateFacilities(
  rng: Rng,
  boxes: number,
  personality: Trainer["attributes"]["personality"],
): Facilities {
  const big = boxes / 120;
  const chance = (p: number) => rng.next() < p;
  const gallops: Facilities["gallops"] = ["grass"];
  if (chance(0.3 + big * 0.6) || personality === "all_weather_specialist")
    gallops.push("all_weather");
  if (chance(0.15 + big * 0.2)) gallops.push("woodchip");
  if (chance(0.1 + big * 0.4)) gallops.push("uphill");
  return {
    gallops,
    schooling_ground: chance(0.25),
    walker: chance(0.5 + big * 0.5),
    pool: chance(0.05 + big * 0.4),
    spa: chance(0.03 + big * 0.3),
    stalls: chance(0.6 + big * 0.4),
  };
}
