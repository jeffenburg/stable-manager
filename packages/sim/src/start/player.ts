import type { Player, Region, SilksSpec, World } from "../schema";

/**
 * Registering the player (DESIGN.md §14 "Who you are"): the player block on
 * the world, the player stable named and moved to the region's hub, and the
 * stable's trainer renamed, because that person is the player.
 */

export interface PlayerRegistration {
  name: string;
  stable_name: string;
  region: Region;
  silks: SilksSpec;
}

/** The travel hub each region puts the yard at. The Midlands has no hub of its own yet. */
export const REGION_HUB: Record<Region, string> = {
  newmarket: "hub_newmarket",
  north: "hub_malton",
  south: "hub_lambourn",
  midlands: "hub_lambourn",
};

/** "Mark Knight" → first "Mark", last "Knight"; one word is a surname. */
export function splitName(full: string): { first: string; last: string } {
  const words = full.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { first: "", last: "" };
  if (words.length === 1) return { first: "", last: words[0] ?? "" };
  return { first: words.slice(0, -1).join(" "), last: words[words.length - 1] ?? "" };
}

export function registerPlayer(world: World, input: PlayerRegistration): World {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  if (!stable) throw new Error("registerPlayer: the world has no player stable");
  const name = input.name.trim() || "The Trainer";
  const stable_name = input.stable_name.trim() || stable.name;
  const { first, last } = splitName(name);
  const hubId = REGION_HUB[input.region];
  const hub = world.jurisdictions.flatMap((j) => j.travel_hubs).find((h) => h.id === hubId);
  const player: Player = {
    name,
    stable_name,
    region: input.region,
    silks: input.silks,
    start: null,
    months_past_limit: 0,
    game_over_on: null,
    following: [],
    offers: [],
    sale_shortlist: [],
    sale_brief: null,
    sale_inspected: [],
    reviews: [],
    tier: "licensed",
    vacancy: null,
    applicants: [],
    poach: null,
    renewal: null,
    race_orders: [],
    following_jockeys: [],
  };
  return {
    ...world,
    player,
    stables: world.stables.map((s) =>
      s.id === stable.id
        ? {
            ...s,
            name: stable_name,
            is_player: true,
            yard: hub
              ? { ...s.yard, name: stable_name, nearest_hub: hub.id, location: hub.location }
              : { ...s.yard, name: stable_name },
          }
        : s,
    ),
    people: world.people.map((p) =>
      p.id === stable.trainer_person
        ? { ...p, first_name: first || p.first_name, last_name: last || p.last_name }
        : p,
    ),
  };
}
