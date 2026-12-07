import { generateWorld, startPlayerStable } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { ownerLine, ownerName } from "./horse";

describe("ownerLine (the profile's third line, 7 Dec 2026)", () => {
  const world = startPlayerStable(generateWorld("owner-line"));
  const me = world.stables.find((s) => s.id === world.player_stable_id);
  const theirs = world.horses.find((h) => h.stable_id && h.stable_id !== world.player_stable_id);
  if (!me || !theirs) throw new Error("no player stable or AI horse");
  const yard = world.stables.find((s) => s.id === theirs.stable_id);

  it("says so when the horse is the player's own", () => {
    const mine = { ...theirs, stable_id: me.id, owner_id: me.trainer_person };
    expect(ownerLine(world, mine)).toBe("Owned by you");
  });

  it("names an owner's horse in our yard, without the trainer", () => {
    const owners = { ...theirs, stable_id: me.id };
    expect(ownerLine(world, owners)).toBe(`Owned by ${ownerName(world, theirs)}`);
  });

  it("adds who trains another yard's horse", () => {
    expect(ownerLine(world, theirs)).toBe(
      `Owned by ${ownerName(world, theirs)} · trained by ${yard?.name}`,
    );
  });
});
