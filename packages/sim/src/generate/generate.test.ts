import { describe, expect, it } from "vitest";
import { createRng, type Rng } from "../rng";
import {
  type Archetype,
  ArchetypeSchema,
  type Horse,
  HorseSchema,
  PersonSchema,
  RoleSchema,
  StableSchema,
  type Trainer,
} from "../schema";
import { overallAbility } from "./ability";
import { ARCHETYPES } from "./archetypes";
import { generateHorse, initialPerceptionSd } from "./horse";
import { generatePerson } from "./person";
import { generateStable } from "./stable";
import { round } from "./util";

const ARCHETYPE_KEYS = ArchetypeSchema.options;
const AGES = [2, 3, 4, 5, 6, 8, 10];

function horses(seed: string, archetype: Archetype, age: number, n: number): Horse[] {
  const rng = createRng(seed);
  return Array.from({ length: n }, (_, i) =>
    generateHorse(rng.fork(`horse:${i}`), archetype, age, {
      id: `horse_${i}`,
      owner_id: "owner_0",
      stable_id: "stable_0",
    }),
  );
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function correlation(xs: number[], ys: number[]): number {
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < xs.length; i++) {
    const a = (xs[i] ?? 0) - mx;
    const b = (ys[i] ?? 0) - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  return num / Math.sqrt(dx * dy);
}

function trainerFor(rng: Rng, id = "person_trainer_0"): Trainer {
  const p = generatePerson(rng, "trainer", { id });
  if (p.role !== "trainer") throw new Error("expected trainer");
  return p;
}

describe("generateHorse", () => {
  it("is deterministic", () => {
    const a = horses("det", "miler", 4, 20);
    const b = horses("det", "miler", 4, 20);
    expect(a).toEqual(b);
  });

  it("produces a valid Horse for every archetype and age", () => {
    for (const archetype of ARCHETYPE_KEYS) {
      for (const age of AGES) {
        for (const h of horses(`valid:${archetype}:${age}`, archetype, age, 5)) {
          expect(() => HorseSchema.parse(h)).not.toThrow();
          expect(h.archetype).toBe(archetype);
          expect(h.dob.startsWith(String(2026 - age))).toBe(true);
        }
      }
    }
  });

  it("rejects ages outside 1..12 (one is a yearling of the new crop)", () => {
    const ctx = { id: "h", owner_id: "o", stable_id: null };
    expect(() => generateHorse(createRng("x"), "miler", 0, ctx)).toThrow(RangeError);
    expect(() => generateHorse(createRng("x"), "miler", 13, ctx)).toThrow(RangeError);
    expect(generateHorse(createRng("x"), "miler", 1, ctx).state.handicap_marks[0]?.runs_count).toBe(
      0,
    );
    expect(() => generateHorse(createRng("x"), "miler", 2.5, ctx)).toThrow(RangeError);
  });

  it("archetypes have the right shape", () => {
    const n = 300;
    const sprinters = horses("shape", "sprinter", 4, n);
    const stayers = horses("shape", "stayer", 4, n);
    const mudlarks = horses("shape", "mudlark", 4, n);
    const aw = horses("shape", "all_weather_specialist", 4, n);
    const iron = horses("shape", "iron_horse", 4, n);
    const quirky = horses("shape", "quirky_talent", 4, n);
    const twoYos = horses("shape", "speedy_2yo", 2, n);

    const avg = (hs: Horse[], f: (h: Horse) => number) => mean(hs.map(f));

    expect(avg(sprinters, (h) => h.true_attributes.speed)).toBeGreaterThan(
      avg(stayers, (h) => h.true_attributes.speed) + 10,
    );
    expect(avg(stayers, (h) => h.true_attributes.stamina)).toBeGreaterThan(
      avg(sprinters, (h) => h.true_attributes.stamina) + 15,
    );
    expect(avg(sprinters, (h) => h.true_attributes.optimal_trip)).toBeLessThan(7);
    expect(avg(stayers, (h) => h.true_attributes.optimal_trip)).toBeGreaterThan(13);
    expect(avg(mudlarks, (h) => h.true_attributes.going_pref)).toBeGreaterThan(5.5);
    expect(avg(mudlarks, (h) => h.true_attributes.going_tolerance)).toBeLessThan(40);
    const fast = horses("shape", "fast_ground", 4, n);
    expect(avg(fast, (h) => h.true_attributes.going_pref)).toBeLessThan(3);
    expect(avg(fast, (h) => h.true_attributes.going_tolerance)).toBeLessThan(40);
    // Everyone else clusters on good ground with a wide curve.
    const milers = horses("shape", "miler", 4, n);
    expect(
      milers.filter((h) => h.true_attributes.going_pref >= 3 && h.true_attributes.going_pref <= 5)
        .length,
    ).toBeGreaterThan(n * 0.9);
    expect(avg(milers, (h) => h.true_attributes.going_tolerance)).toBeGreaterThan(55);
    expect(avg(aw, (h) => h.true_attributes.surface_pref.aw)).toBeGreaterThan(
      avg(aw, (h) => h.true_attributes.surface_pref.turf) + 0.3,
    );
    expect(avg(iron, (h) => h.true_attributes.soundness)).toBeGreaterThan(80);
    expect(avg(iron, (h) => h.true_attributes.constitution)).toBeGreaterThan(80);
    expect(avg(quirky, (h) => h.true_attributes.temperament)).toBeLessThan(35);
    expect(
      twoYos.filter((h) => h.true_attributes.development_curve === "early").length,
    ).toBeGreaterThan(n * 0.7);
  });

  it("performance attributes are positively correlated within an archetype", () => {
    const hs = horses("corr", "generic", 4, 500);
    const speed = hs.map((h) => h.true_attributes.speed);
    const cruising = hs.map((h) => h.true_attributes.cruising);
    const stamina = hs.map((h) => h.true_attributes.stamina);
    expect(correlation(speed, cruising)).toBeGreaterThan(0.2);
    expect(correlation(speed, stamina)).toBeGreaterThan(0.2);
  });

  it("young horses show less of their ability than mature ones", () => {
    const young = mean(
      horses("age", "middle_distance", 2, 300).map((h) => overallAbility(h.true_attributes)),
    );
    const prime = mean(
      horses("age", "middle_distance", 5, 300).map((h) => overallAbility(h.true_attributes)),
    );
    const old = mean(
      horses("age", "middle_distance", 10, 300).map((h) => overallAbility(h.true_attributes)),
    );
    expect(young).toBeLessThan(prime - 5);
    expect(old).toBeLessThan(prime);
  });

  it("potential is at or above current ability for young horses", () => {
    const hs = horses("potential", "miler", 2, 200);
    const below = hs.filter(
      (h) => h.true_attributes.potential < overallAbility(h.true_attributes) - 3,
    );
    expect(below.length).toBeLessThan(hs.length * 0.05);
  });

  it("perception is wide for two-year-olds and narrow for old horses", () => {
    expect(initialPerceptionSd(2)).toBe(15);
    expect(initialPerceptionSd(8)).toBe(3);
    const young = horses("perc", "miler", 2, 1)[0];
    const old = horses("perc", "miler", 8, 1)[0];
    expect(young?.perceived_attributes.speed.sd).toBe(15);
    expect(old?.perceived_attributes.speed.sd).toBe(3);
  });

  it("perceived means scatter around the truth by about the stated sd", () => {
    const hs = horses("perc-cal", "miler", 3, 500);
    const errors = hs.map((h) => h.perceived_attributes.stamina.mean - h.true_attributes.stamina);
    const rmse = Math.sqrt(mean(errors.map((e) => e * e)));
    const sd = initialPerceptionSd(3);
    // Clamping at 1 and 100 shaves the tails slightly, so allow a little under.
    expect(rmse).toBeGreaterThan(sd * 0.8);
    expect(rmse).toBeLessThan(sd * 1.15);
  });

  it("unraced two-year-olds have no mark and an unknown running style", () => {
    const hs = horses("unraced", "speedy_2yo", 2, 100);
    for (const h of hs) {
      const mark = h.state.handicap_marks[0];
      if ((mark?.runs_count ?? 0) === 0) {
        expect(mark?.mark).toBeNull();
        expect(h.running_style).toBe("unknown");
      }
    }
    const older = horses("raced", "miler", 6, 50);
    for (const h of older) {
      expect(h.state.handicap_marks[0]?.mark).not.toBeNull();
      expect(h.running_style).not.toBe("unknown");
    }
  });

  it("uses the archetype table that covers every schema archetype", () => {
    expect(Object.keys(ARCHETYPES).sort()).toEqual([...ARCHETYPE_KEYS].sort());
  });
});

describe("generatePerson", () => {
  it("is deterministic", () => {
    const a = generatePerson(createRng("p"), "jockey", { id: "j" });
    const b = generatePerson(createRng("p"), "jockey", { id: "j" });
    expect(a).toEqual(b);
  });

  it("produces a valid Person for every role", () => {
    for (const role of RoleSchema.options) {
      for (let i = 0; i < 30; i++) {
        const p = generatePerson(createRng(`role:${role}:${i}`), role, { id: `p_${i}` });
        expect(() => PersonSchema.parse(p)).not.toThrow();
        expect(p.role).toBe(role);
      }
    }
  });

  it("honours a requested staff role", () => {
    const p = generatePerson(createRng("s"), "staff", { id: "s", staff_role: "vet" });
    expect(p.role === "staff" && p.attributes.staff_role).toBe("vet");
  });

  it("gives apprentices a claim and senior jockeys none", () => {
    // Apprentices claim by winners (5 Dec 2026: 7 lb under 20, 5 under 50, 3 under 95).
    const apprentices = Array.from({ length: 300 }, (_, i) =>
      generatePerson(createRng(`claim:${i}`), "jockey", {
        id: `j_${i}`,
        jockey_tier: "apprentice",
      }),
    ).filter((p) => p.role === "jockey");
    expect([...new Set(apprentices.map((j) => j.attributes.claim))].sort()).toEqual([3, 5, 7]);
    const seniors = Array.from({ length: 100 }, (_, i) =>
      generatePerson(createRng(`senior:${i}`), "jockey", { id: `s_${i}`, jockey_tier: "good" }),
    ).filter((p) => p.role === "jockey");
    expect(seniors.every((j) => j.attributes.claim === 0 && !j.apprentice)).toBe(true);
  });
});

describe("generateStable", () => {
  it("is deterministic", () => {
    const t = trainerFor(createRng("t"));
    const a = generateStable(createRng("st"), { id: "s", trainer: t });
    const b = generateStable(createRng("st"), { id: "s", trainer: t });
    expect(a).toEqual(b);
  });

  it("produces a valid Stable named after its trainer", () => {
    for (let i = 0; i < 50; i++) {
      const t = trainerFor(createRng(`t:${i}`), `trainer_${i}`);
      const s = generateStable(createRng(`s:${i}`), { id: `stable_${i}`, trainer: t });
      expect(() => StableSchema.parse(s)).not.toThrow();
      expect(s.name.startsWith(t.last_name)).toBe(true);
      expect(s.trainer_person).toBe(t.id);
      expect(s.is_player).toBe(false);
      expect(s.box_count).toBeGreaterThanOrEqual(8);
      expect(s.box_count).toBeLessThanOrEqual(120);
      expect(s.facilities.gallops).toContain("grass");
    }
  });
});

describe("round", () => {
  it("never produces negative zero", () => {
    expect(Object.is(round(-0.04), -0)).toBe(false);
    expect(Object.is(round(-0.04), 0)).toBe(true);
    expect(round(-0.06)).toBe(-0.1);
    expect(round(2.345, 2)).toBe(2.35);
  });
});
