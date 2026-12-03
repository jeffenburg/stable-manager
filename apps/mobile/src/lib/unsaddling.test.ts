import { choosePlayerStable, enterHorse, generateWorld, tickDay, type World } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { conditionWords, placingLabel, splitDebrief, unsaddlingFor } from "./unsaddling";

// A smaller world: these tests tick to a race day and the projection does not care how many yards there are.
const generated = generateWorld("42", { horses: 1500, stables: 40 });
const player = choosePlayerStable(generated);
const start: World = { ...generated, player_stable_id: player.id };

function raceDay(): { world: World; raceId: string; horseId: string } {
  const horse = start.horses.find((h) => h.stable_id === player.id);
  if (!horse) throw new Error("horse");
  const fixtures = new Map(start.fixtures.map((f) => [f.id, f.date]));
  const race = [...start.races]
    .sort((a, b) =>
      (fixtures.get(a.fixture_id) ?? "").localeCompare(fixtures.get(b.fixture_id) ?? ""),
    )
    .find((r) => enterHorse(start, horse.id, r.id).ok);
  if (!race) throw new Error("race");
  const res = enterHorse(start, horse.id, race.id);
  if (!res.ok) throw new Error(res.reason);
  let w = res.world;
  for (let i = 0; i < 30; i++) {
    if (w.runs.some((r) => r.race_id === race.id && r.horse_id === horse.id)) break;
    w = tickDay(w).world;
  }
  return { world: w, raceId: race.id, horseId: horse.id };
}

describe("unsaddling", () => {
  it("is empty before the race and tells the story of our run after it", () => {
    expect(unsaddlingFor(start, "race_00001")).toEqual([]);
    const { world, raceId, horseId } = raceDay();
    const rows = unsaddlingFor(world, raceId);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    if (!row) throw new Error("row");
    expect(row.horse.id).toBe(horseId);
    expect(row.run.position).toBeGreaterThanOrEqual(1);
    expect(row.run.position).toBeLessThanOrEqual(row.run.runners);
    expect(row.against === null || row.against.length > 0).toBe(true);
    expect(row.margin).toBeGreaterThanOrEqual(0);
    expect(row.prizeToYard).toBeLessThanOrEqual(row.prizeGross);
    // The debrief that went to the inbox is the one shown, owner's line split off.
    expect(row.debrief?.length ?? 0).toBeGreaterThan(20);
    expect(row.debrief ?? "").not.toMatch(/: ".*"$/);
    expect(row.condition.length).toBeGreaterThan(0);
    expect(unsaddlingFor(world, raceId)).toEqual(rows);
  });

  it("splits the owner's line off the debrief", () => {
    expect(splitDebrief('Not fit enough.\n\nJo Bloggs: "Next time."')).toEqual({
      debrief: "Not fit enough.",
      ownerLine: "Next time.",
    });
    expect(splitDebrief("Just the assistant.")).toEqual({
      debrief: "Just the assistant.",
      ownerLine: null,
    });
    expect(splitDebrief(null)).toEqual({ debrief: null, ownerLine: null });
  });

  it("puts placings and condition into words", () => {
    expect(placingLabel(1)).toBe("Won");
    expect(placingLabel(2)).toBe("2nd");
    expect(placingLabel(3)).toBe("3rd");
    expect(placingLabel(4)).toBe("4th");
    expect(placingLabel(11)).toBe("11th");
    expect(placingLabel(12)).toBe("12th");
    expect(placingLabel(21)).toBe("21st");
    expect(conditionWords(45)).toContain("fortnight");
    expect(conditionWords(10)).toContain("Hardly");
  });
});
