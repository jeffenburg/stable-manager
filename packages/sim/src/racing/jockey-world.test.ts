import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Jockey, RaceSetup, Run, World } from "../schema";
import { addDays } from "../time/date";
import { simulateRace } from "./engine";
import { syntheticField } from "./field";
import { jockeysTable, rideText, toggleFollowJockey } from "./jockey-news";
import { unavailableOn } from "./jockeys";
import { rebookUnavailable, ridersAfterRace } from "./suspensions";

const world = generateWorld("42");
const race = world.races[0];
if (!race) throw new Error("race");
const jockeys = world.people.filter((p): p is Jockey => p.role === "jockey");

function run(i: number, jockey: string, position: number, date = "2026-05-01"): Run {
  return {
    id: `run_w${i}`,
    race_id: race?.id ?? "r",
    horse_id: world.horses[i]?.id ?? "h",
    stable_id: world.stables[0]?.id ?? "s",
    jockey_person: jockey,
    date,
    track_id: race?.track_id ?? "t",
    course_id: race?.course_id ?? "c",
    distance_f: 8,
    going: 4,
    surface: "turf",
    class: 4,
    race_type: "handicap",
    pattern_level: null,
    position,
    runners: 10,
    lengths_behind: position === 1 ? 0 : 0.5,
    weight_lb: 126,
    phrase: "",
    fatigue_added: 20,
    fitness_change: 0,
    staff_note: null,
    stewards_flag: false,
  };
}

describe("jockeys in the world (DESIGN.md §9, brief 6.8 §5–7, 5 Dec 2026)", () => {
  it("the stewards ban a rider now and then; out is out", () => {
    let banned = 0;
    let w: World = world;
    for (let k = 0; k < 300; k++) {
      const runs = jockeys.slice(0, 10).map((j, i) => run(i, j.id, i + 1));
      w = ridersAfterRace(world, { ...race, id: `race_b${k}` }, runs, "2026-05-01");
      banned += w.people.filter((p) => p.role === "jockey" && p.banned_until !== null).length;
    }
    // About half a percent a ride, more for the reckless and in a tight finish: a handful in 3,000 rides.
    expect(banned).toBeGreaterThan(3);
    expect(banned).toBeLessThan(60);
    const j = { ...(jockeys[0] as Jockey), banned_until: "2026-05-05" };
    expect(unavailableOn(j, "2026-05-04")).toBe(true);
    expect(unavailableOn(j, "2026-05-06")).toBe(false);
  });

  it("a booked rider who is out is replaced", () => {
    const e = world.entries.find((x) => x.jockey_person) ?? null;
    if (!e) {
      // No bookings in a fresh world: rebooking leaves it alone.
      expect(rebookUnavailable(world, world.current_date)).toEqual(world);
      return;
    }
    const out = world.people.map((p) =>
      p.id === e.jockey_person && p.role === "jockey"
        ? { ...p, banned_until: addDays(world.current_date, 60) }
        : p,
    );
    const w = rebookUnavailable({ ...world, people: out }, world.current_date);
    expect(w.entries.find((x) => x.id === e.id)?.jockey_person).not.toBe(e.jockey_person);
  });

  it("the championship goes by winners; a rider can be followed", () => {
    const runs = [
      run(0, jockeys[0]?.id ?? "", 1),
      run(1, jockeys[0]?.id ?? "", 1),
      run(2, jockeys[1]?.id ?? "", 1),
    ];
    const table = jockeysTable({ ...world, runs }, 2026);
    expect(table[0]?.jockey.id).toBe(jockeys[0]?.id);
    expect(table[0]?.record.wins).toBe(2);
    const p = {
      ...world,
      player: { ...(world.player ?? ({} as NonNullable<World["player"]>)), following_jockeys: [] },
    };
    const f = toggleFollowJockey(p, jockeys[0]?.id ?? "");
    expect(f.player?.following_jockeys).toEqual([jockeys[0]?.id]);
    expect(toggleFollowJockey(f, jockeys[0]?.id ?? "").player?.following_jockeys).toEqual([]);
  });

  it("the debrief says what the jockey did, and the jockey has a line, varied", () => {
    const field = syntheticField(world, race, createRng("ride-text"), { size: 8 }) as RaceSetup;
    const texts = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const log = simulateRace(field, `rt:${i}`);
      const idx = 0;
      const pos = log.result.order.indexOf(idx) + 1;
      const r: Run = {
        ...run(0, field.runners[0]?.jockey_id ?? "", pos),
        id: `run_rt${i}`,
        horse_id: field.runners[0]?.horse_id ?? "h",
      };
      const t = rideText(world, r, log, idx);
      expect(t).toMatch(/," says /);
      texts.add(t);
    }
    expect(texts.size).toBeGreaterThan(10);
  });
});
