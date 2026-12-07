import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { WorldSchema, worldOrderingViolations } from "../schema";
import { REGION_HUB, registerPlayer, splitName } from "./player";

const world = startPlayerStable(generateWorld("42"));
const silks = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
} as const;

describe("registerPlayer", () => {
  it("splits names", () => {
    expect(splitName("Mark Knight")).toEqual({ first: "Mark", last: "Knight" });
    expect(splitName("  Anne Marie  Duff ")).toEqual({ first: "Anne Marie", last: "Duff" });
    expect(splitName("Prince")).toEqual({ first: "", last: "Prince" });
    expect(splitName("")).toEqual({ first: "", last: "" });
  });

  it("sets the player block, names the stable and its trainer, and moves the yard", () => {
    const after = registerPlayer(world, {
      name: "Mark Knight",
      stable_name: "Knight Lodge",
      region: "north",
      silks,
    });
    expect(after.player).toEqual({
      name: "Mark Knight",
      stable_name: "Knight Lodge",
      region: "north",
      silks,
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
      following_jockeys: [],
      vacancy: null,
      applicants: [],
      poach: null,
      renewal: null,
      race_orders: [],
    });
    const stable = after.stables.find((s) => s.id === after.player_stable_id);
    expect(stable?.name).toBe("Knight Lodge");
    expect(stable?.is_player).toBe(true);
    expect(stable?.yard.nearest_hub).toBe(REGION_HUB.north);
    const trainer = after.people.find((p) => p.id === stable?.trainer_person);
    expect(trainer?.first_name).toBe("Mark");
    expect(trainer?.last_name).toBe("Knight");
    expect(WorldSchema.safeParse(after).success).toBe(true);
    expect(worldOrderingViolations(after)).toEqual([]);
    expect(
      registerPlayer(world, {
        name: "Mark Knight",
        stable_name: "Knight Lodge",
        region: "north",
        silks,
      }),
    ).toEqual(after);
  });

  it("keeps the generated names when the fields are blank", () => {
    const before = world.stables.find((s) => s.id === world.player_stable_id);
    const after = registerPlayer(world, {
      name: "  ",
      stable_name: "",
      region: "newmarket",
      silks,
    });
    const stable = after.stables.find((s) => s.id === after.player_stable_id);
    expect(stable?.name).toBe(before?.name);
    expect(after.player?.name).toBe("The Trainer");
    expect(after.player?.stable_name).toBe(before?.name);
  });
});
