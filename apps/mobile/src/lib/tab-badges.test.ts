import { choosePlayerStable, generateWorld, tickDay, type World } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { tabBadges } from "./tab-badges";

describe("the bottom bar's badges", () => {
  const generated = generateWorld("42");
  const player = choosePlayerStable(generated);
  const world: World = { ...generated, player_stable_id: player.id };

  it("counts nothing on a fresh world with no runners today", () => {
    const badges = tabBadges(world);
    expect(badges.racing).toBe(0);
    expect(badges.index).toBeGreaterThanOrEqual(0);
  });

  it("counts only today's declared runners that have not run", () => {
    let w = world;
    for (let i = 0; i < 3; i++) w = tickDay(w).world;
    const badges = tabBadges(w);
    const ours = new Set(w.horses.filter((h) => h.stable_id === player.id).map((h) => h.id));
    const races = new Map(w.races.map((r) => [r.id, r]));
    const fixtures = new Map(w.fixtures.map((f) => [f.id, f]));
    const expected = w.entries.filter((e) => {
      const race = races.get(e.race_id);
      const date = race ? fixtures.get(race.fixture_id)?.date : undefined;
      return (
        ours.has(e.horse_id) &&
        date === w.current_date &&
        e.declared &&
        e.withdrawn_reason === null &&
        race?.status !== "run" &&
        race?.status !== "abandoned"
      );
    }).length;
    expect(badges.racing).toBe(expected);
  }, 60_000);
});
