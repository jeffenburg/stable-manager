import { choosePlayerStable, enterHorse, generateWorld, tickDay, type World } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { ordinal, placingWords, tickLogLines } from "./tick-log";

const generated = generateWorld("42");
const player = choosePlayerStable(generated);
const start: World = { ...generated, player_stable_id: player.id };

describe("tickLogLines", () => {
  it("writes one line per kind of event from the sim's events", () => {
    const first = tickDay(start);
    const log = tickLogLines(first.world, first.events);
    expect(log.lines[0]).toMatch(/^Entries close: \d+ races/);
    expect(log.lines.some((l) => l.startsWith("Declarations: "))).toBe(true);
    expect(log.ourRuns).toEqual([]);
  });

  it("counts the day's racing by races and meetings", () => {
    let world = start;
    let events = tickDay(world).events;
    for (let i = 0; i < 12 && !events.some((e) => e.type === "race_run"); i++) {
      const t = tickDay(world);
      world = t.world;
      events = t.events;
    }
    const t = tickDay(world);
    const log = tickLogLines(t.world, t.events);
    const racing = log.lines.find((l) => l.startsWith("Racing: "));
    expect(racing).toMatch(/^Racing: \d+ races? at \d+ meetings?$/);
  });

  it("names our runner and its placing once the race is run", () => {
    // Enter one of ours in the first race that takes it, then tick until it runs.
    const horse = start.horses.find((h) => h.stable_id === player.id);
    if (!horse) throw new Error("horse");
    const fixtures = new Map(start.fixtures.map((f) => [f.id, f.date]));
    const race = [...start.races]
      .sort((a, b) =>
        (fixtures.get(a.fixture_id) ?? "").localeCompare(fixtures.get(b.fixture_id) ?? ""),
      )
      .find((r) => enterHorse(start, horse.id, r.id).ok);
    if (!race) throw new Error("no race");
    const entered = enterHorse(start, horse.id, race.id);
    if (!entered.ok) throw new Error(entered.reason);
    let world = entered.world;
    for (let i = 0; i < 30; i++) {
      const t = tickDay(world);
      world = t.world;
      const pending = t.events.find((e) => e.type === "race_pending" && e.race_id === race.id);
      if (pending) {
        const log = tickLogLines(world, t.events);
        // Named once, over the button, not in the log as well (7 Dec 2026).
        expect(log.lines.find((l) => l.startsWith("Our runner: "))).toBeUndefined();
        expect(log.ourRuns).toHaveLength(1);
        expect(log.ourRuns[0]?.horse_names).toEqual([horse.name]);
        expect(log.ourRuns[0]?.pending).toBe(true);
        // Left unstarted, it runs at the next Continue and the log says how it went.
        const next = tickDay(world);
        const after = tickLogLines(next.world, next.events);
        const ran = after.ourRuns.find((r) => r.race_id === race.id);
        expect(ran?.pending).toBe(false);
        expect(ran?.positions[0]).toBeGreaterThanOrEqual(1);
        expect(after.lines.find((l) => l.startsWith("Our runner: "))).toMatch(/won|of \d+/);
        return;
      }
    }
    throw new Error("our race never ran");
  });

  it("has a line for a quiet day", () => {
    expect(tickLogLines(start, []).lines).toEqual(["A quiet day in the yard"]);
  });
});

describe("placing words", () => {
  it("reads like a results page", () => {
    expect(placingWords(1, 11)).toBe("won");
    expect(placingWords(2, 11)).toBe("2nd of 11");
    expect(placingWords(3, 8)).toBe("3rd of 8");
    expect(placingWords(11, 11)).toBe("11th of 11");
    expect(ordinal(12)).toBe("12th");
    expect(ordinal(21)).toBe("21st");
  });
});
