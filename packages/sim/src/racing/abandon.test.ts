import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { emptyFlow } from "../money/money";
import type { Fixture, World } from "../schema";
import { tickDay } from "../tick/day";
import { ABANDON, abandonFixtures, abandonReason } from "./abandon";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };

/** The first fixture after today with a turf race and at least one entry once declared. */
function turfFixture(w: World): Fixture {
  const f = w.fixtures
    .filter((x) => x.date > w.current_date && !x.abandoned)
    .sort((a, b) => a.date.localeCompare(b.date))
    .find((x) => {
      const track = w.tracks.find((t) => t.id === x.track_id);
      const races = w.races.filter((r) => r.fixture_id === x.id);
      return (
        races.length > 0 &&
        races.every((r) => track?.courses.find((c) => c.id === r.course_id)?.surface === "turf")
      );
    });
  if (!f) throw new Error("no turf fixture");
  return f;
}

describe("abandonments", () => {
  it("knows waterlogging and frost on turf, and never abandons the all-weather", () => {
    const f = turfFixture(start);
    const track = start.tracks.find((t) => t.id === f.track_id);
    const courses = track?.courses.filter((c) => c.surface === "turf") ?? [];
    expect(abandonReason(f, courses)).toBeNull();
    expect(
      abandonReason(
        { ...f, weather: { rainfall_mm: ABANDON.waterloggedMm, temperature_c: 12 } },
        courses,
      ),
    ).toBe("waterlogged");
    expect(
      abandonReason({ ...f, weather: { rainfall_mm: 1, temperature_c: ABANDON.frostC } }, courses),
    ).toBe("frost");
    const aw = start.tracks.flatMap((t) => t.courses).find((c) => c.surface !== "turf");
    if (aw)
      expect(
        abandonReason({ ...f, weather: { rainfall_mm: 60, temperature_c: -4 } }, [aw]),
      ).toBeNull();
    expect(abandonReason({ ...f, weather: { rainfall_mm: 60, temperature_c: -4 } }, [])).toBeNull();
  });

  it("abandons a waterlogged meeting on the morning: races off, entries refunded, the money conserved", () => {
    // Tick to the day before a turf fixture so its races are declared with entries, then soak it.
    let w = start;
    const target = turfFixture(w);
    while (w.current_date < target.date) {
      const next = tickDay(w).world;
      if (next.current_date >= target.date) break;
      w = next;
    }
    const soaked: World = {
      ...w,
      fixtures: w.fixtures.map((f) =>
        f.id === target.id ? { ...f, weather: { rainfall_mm: 45, temperature_c: 10 } } : f,
      ),
    };
    const races = soaked.races.filter((r) => r.fixture_id === target.id);
    const entries = soaked.entries.filter(
      (e) => races.some((r) => r.id === e.race_id) && e.withdrawn_reason === null,
    );
    const feesByStable = new Map<string, number>();
    for (const e of entries)
      feesByStable.set(e.stable_id, (feesByStable.get(e.stable_id) ?? 0) + e.fee);
    const flow = emptyFlow();
    const { world: after, events } = abandonFixtures(soaked, target.date, flow);
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe("waterlogged");
    expect(events[0]?.races).toBe(races.length);
    expect(after.fixtures.find((f) => f.id === target.id)?.abandoned).toBe(true);
    for (const r of races) expect(after.races.find((x) => x.id === r.id)?.status).toBe("abandoned");
    for (const e of entries)
      expect(after.entries.find((x) => x.id === e.id)?.withdrawn_reason).toBe("abandoned");
    // Every stable with an entry got its fees back.
    for (const [stableId, fees] of feesByStable) {
      const before = soaked.stables.find((s) => s.id === stableId)?.balance ?? 0;
      const now = after.stables.find((s) => s.id === stableId)?.balance ?? 0;
      expect(now - before).toBeCloseTo(fees, 6);
    }
    // Deterministic, and nothing happens on a dry day or twice.
    expect(abandonFixtures(soaked, target.date, emptyFlow())).toEqual({ world: after, events });
    expect(abandonFixtures(w, target.date, emptyFlow()).events).toEqual([]);
    expect(abandonFixtures(after, target.date, emptyFlow()).events).toEqual([]);
    // The tick itself abandons it and reports it.
    const ticked = tickDay(soaked);
    expect(ticked.events.some((e) => e.type === "abandoned")).toBe(true);
    expect(
      ticked.world.races
        .filter((r) => r.fixture_id === target.id)
        .every((r) => r.status === "abandoned"),
    ).toBe(true);
  });
});
