import { choosePlayerStable, enterHorse, generateWorld, tickDay, type World } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { runnerStateWords, upcomingRunners } from "./runners";

const generated = generateWorld("42");
const player = choosePlayerStable(generated);
const start: World = { ...generated, player_stable_id: player.id };

function entered(): { world: World; raceId: string; horseId: string } {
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
  return { world: res.world, raceId: race.id, horseId: horse.id };
}

describe("upcomingRunners", () => {
  it("is empty before any entry and lists ours once entered", () => {
    expect(upcomingRunners(start)).toEqual([]);
    const { world, raceId, horseId } = entered();
    const list = upcomingRunners(world);
    expect(list).toHaveLength(1);
    expect(list[0]?.race.id).toBe(raceId);
    expect(list[0]?.horse.id).toBe(horseId);
    expect(list[0]?.state).toEqual({ kind: "entered" });
  });

  it("follows the entry through declaration, race day and the result", () => {
    const { world, raceId } = entered();
    let w = world;
    const seen: string[] = [];
    for (let i = 0; i < 30; i++) {
      w = tickDay(w).world;
      const row = upcomingRunners(w).find((r) => r.race.id === raceId);
      const kind = row?.state.kind ?? "gone";
      if (seen[seen.length - 1] !== kind) seen.push(kind);
      if (kind === "gone") break;
    }
    expect(seen.join(" → ")).toMatch(/^(entered → )?declared → today → result → gone$/);
  });

  it("puts the state into words", () => {
    expect(runnerStateWords({ kind: "entered" })).toBe("Entered");
    expect(runnerStateWords({ kind: "declared", draw: 4 })).toBe("Declared · Dr 4");
    expect(runnerStateWords({ kind: "today", draw: 4 })).toBe("Runs today");
    expect(runnerStateWords({ kind: "result", position: 1, runners: 9 })).toBe("Won");
    expect(runnerStateWords({ kind: "result", position: 3, runners: 9 })).toBe("3rd of 9");
    expect(runnerStateWords({ kind: "balloted" })).toBe("Balloted out");
  });
});
