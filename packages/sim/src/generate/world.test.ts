import { describe, expect, it } from "vitest";
import { loadYearTemplate } from "../content";
import {
  ArchetypeSchema,
  normalizeWorldOrder,
  type World,
  WorldSchema,
  worldOrderingViolations,
} from "../schema";
import { daysBetween, isoWeekday } from "../time/date";
import { overallAbility } from "./ability";
import { racingYearOf } from "./calendar";
import { isValidHorseName } from "./names";
import { allocateProportionally, DEFAULT_WORLD_OPTIONS, generateWorld, staffPlan } from "./world";

/** FNV-1a 32-bit over the JSON form: a compact fingerprint of a whole world. */
function fingerprint(world: World): string {
  const s = JSON.stringify(world);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

const world = generateWorld("42");
const ageOf = (dob: string) =>
  Number(DEFAULT_WORLD_OPTIONS.season_start.slice(0, 4)) - Number(dob.slice(0, 4));

describe("generateWorld determinism (Phase 0 gate)", () => {
  it("generates the same world twice from the same seed", () => {
    expect(generateWorld("42")).toEqual(world);
  });

  it("generates a different world from a different seed", () => {
    const other = generateWorld("43");
    expect(other.horses[0]?.name).not.toBe(world.horses[0]?.name);
    expect(fingerprint(other)).not.toBe(fingerprint(world));
  });

  it("matches the pinned fingerprint for seed 42 (update only on purpose)", () => {
    // Any change to a generator, the RNG or the content changes this. That is
    // the point: a snapshot change must be a conscious decision.
    expect(fingerprint(world)).toMatchSnapshot();
  });

  it("is a valid World", () => {
    expect(() => WorldSchema.parse(world)).not.toThrow();
  });
});

describe("generateWorld counts", () => {
  it("has 28 tracks, 64 stables and 3,000 horses", () => {
    expect(world.tracks).toHaveLength(28);
    expect(world.stables).toHaveLength(64);
    expect(world.horses).toHaveLength(3000);
    expect(world.jurisdictions).toHaveLength(1);
    expect(world.entries).toHaveLength(0);
  });

  it("has people in sensible proportions", () => {
    const byRole = (role: string) => world.people.filter((p) => p.role === role);
    expect(byRole("trainer")).toHaveLength(64);
    expect(byRole("jockey").length).toBeGreaterThanOrEqual(50);
    expect(byRole("owner").length).toBeGreaterThan(600);
    expect(byRole("owner").length).toBeLessThan(1200);
    expect(byRole("staff").length).toBeGreaterThan(800);
    expect(byRole("staff").every((p) => p.stable_id !== null)).toBe(true);
    expect(byRole("jockey").every((p) => p.stable_id === null)).toBe(true);
  });

  it("has unique ids and horse names", () => {
    const ids = [
      ...world.horses.map((h) => h.id),
      ...world.people.map((p) => p.id),
      ...world.stables.map((s) => s.id),
      ...world.fixtures.map((f) => f.id),
      ...world.races.map((r) => r.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    const names = world.horses.map((h) => h.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(isValidHorseName(n), n).toBe(true);
  });
});

describe("generateWorld referential integrity", () => {
  const stableIds = new Set(world.stables.map((s) => s.id));
  const peopleById = new Map(world.people.map((p) => [p.id, p]));

  it("every horse is in an existing stable with an owner attached to that stable", () => {
    for (const h of world.horses) {
      expect(h.stable_id !== null && stableIds.has(h.stable_id)).toBe(true);
      const owner = peopleById.get(h.owner_id);
      expect(owner?.role).toBe("owner");
      expect(owner?.stable_id).toBe(h.stable_id);
    }
  });

  it("every stable has its trainer and fits its horses", () => {
    for (const s of world.stables) {
      const trainer = peopleById.get(s.trainer_person);
      expect(trainer?.role).toBe("trainer");
      expect(trainer?.stable_id).toBe(s.id);
      const count = world.horses.filter((h) => h.stable_id === s.id).length;
      expect(count).toBeGreaterThanOrEqual(3);
      expect(count).toBeLessThanOrEqual(s.box_count);
    }
  });

  it("every race belongs to a fixture at a track whose course offers the distance", () => {
    const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
    const tracks = new Map(world.tracks.map((t) => [t.id, t]));
    for (const r of world.races) {
      const fixture = fixtures.get(r.fixture_id);
      expect(fixture?.track_id).toBe(r.track_id);
      const track = tracks.get(r.track_id);
      const course = track?.courses.find((c) => c.id === r.course_id);
      expect(course?.distances_f).toContain(r.distance_f);
    }
  });
});

describe("generateWorld distributions", () => {
  it("has a realistic age spread", () => {
    const ages = world.horses.map((h) => ageOf(h.dob));
    const share = (pred: (a: number) => boolean) => ages.filter(pred).length / ages.length;
    expect(share((a) => a === 2)).toBeGreaterThan(0.2);
    expect(share((a) => a === 2)).toBeLessThan(0.3);
    expect(share((a) => a === 3)).toBeGreaterThan(0.25);
    expect(share((a) => a === 3)).toBeLessThan(0.35);
    expect(share((a) => a >= 7)).toBeLessThan(0.08);
    expect(Math.min(...ages)).toBe(2);
    expect(Math.max(...ages)).toBeLessThanOrEqual(10);
  });

  it("uses every archetype, none dominant, and speedy two-year-olds are young", () => {
    const counts = new Map<string, number>();
    for (const h of world.horses) counts.set(h.archetype, (counts.get(h.archetype) ?? 0) + 1);
    for (const a of ArchetypeSchema.options) expect(counts.get(a) ?? 0).toBeGreaterThan(0);
    for (const n of counts.values()) expect(n / world.horses.length).toBeLessThan(0.3);
    for (const h of world.horses) {
      if (h.archetype === "speedy_2yo") expect(ageOf(h.dob)).toBeLessThanOrEqual(3);
    }
  });

  it("has horses per stable spread from small yards to big ones", () => {
    const counts = world.stables.map(
      (s) => world.horses.filter((h) => h.stable_id === s.id).length,
    );
    expect(Math.min(...counts)).toBeLessThan(15);
    expect(Math.max(...counts)).toBeGreaterThan(60);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(3000);
  });

  it("mean ability rises from two to five then falls", () => {
    const meanAt = (age: number) => {
      const xs = world.horses
        .filter((h) => ageOf(h.dob) === age)
        .map((h) => overallAbility(h.true_attributes));
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    expect(meanAt(2)).toBeLessThan(meanAt(4));
    expect(meanAt(4)).toBeLessThan(meanAt(5) + 1);
    expect(meanAt(5)).toBeGreaterThan(meanAt(8));
  });
});

describe("generateWorld calendar", () => {
  const template = loadYearTemplate();

  it("instantiates every template fixture and race once per week from the turf start to the year end", () => {
    // A new world starts at the turf start (week 17) and runs to the end of that calendar year.
    const fromWeek = 17;
    const expectedFixtures = template.fixtures.reduce(
      (n: number, f: { weeks: number[] }) => n + f.weeks.filter((w) => w >= fromWeek).length,
      0,
    );
    const expectedRaces = template.fixtures.reduce(
      (n: number, f: { weeks: number[]; races: unknown[] }) =>
        n + f.weeks.filter((w) => w >= fromWeek).length * f.races.length,
      0,
    );
    expect(world.fixtures).toHaveLength(expectedFixtures);
    expect(world.races).toHaveLength(expectedRaces);
  });

  it("falls between the turf start (a Monday) and the end of the year, sorted by date", () => {
    const start = DEFAULT_WORLD_OPTIONS.season_start;
    expect(isoWeekday(start)).toBe(1);
    expect(world.current_date).toBe(start);
    let prev = "";
    for (const f of world.fixtures) {
      const offset = daysBetween(start, f.date);
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(racingYearOf(f.date)).toBe(Number(start.slice(0, 4)));
      expect(offset).toBeLessThan(36 * 7);
      expect(f.date >= prev).toBe(true);
      prev = f.date;
    }
  });

  it("closes entries before declarations before the race", () => {
    const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
    for (const r of world.races) {
      const date = fixtures.get(r.fixture_id)?.date ?? "";
      expect(r.entries_close_at < r.decs_close_at).toBe(true);
      expect(r.decs_close_at < date).toBe(true);
      expect(r.status).toBe("scheduled");
      expect(r.off_time).toMatch(/^\d{2}:\d{2}$/);
    }
  });

  it("names pattern races from the template and ordinary races generically", () => {
    const pattern = world.races.filter((r) => r.pattern_level !== null);
    expect(pattern.length).toBeGreaterThan(50);
    for (const r of pattern) {
      expect(r.class).toBe(1);
      expect(r.name.startsWith("Class ")).toBe(false);
    }
    const ordinary = world.races.find(
      (r) => r.race_type === "handicap" && r.distance_f === 7 && r.conditions.age !== "2yo",
    );
    const nursery = world.races.find(
      (r) => r.race_type === "handicap" && r.conditions.age === "2yo",
    );
    expect(nursery?.name).toMatch(/^Class \d Nursery Handicap, /);
    expect(ordinary?.name).toMatch(/^Class \d Handicap, 7f$/);
    const mile = world.races.find((r) => r.race_type === "maiden" && r.distance_f === 8);
    expect(mile?.name).toMatch(/Maiden Stakes, 1m$/);
  });
});

describe("helpers", () => {
  it("allocateProportionally hits the total exactly and respects proportions", () => {
    const shares = allocateProportionally([10, 20, 30, 40], 1500);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1500);
    expect(shares).toEqual([150, 300, 450, 600]);
    expect(allocateProportionally([1, 1, 1], 10).reduce((a, b) => a + b, 0)).toBe(10);
  });

  it("staffPlan scales with yard size", () => {
    const small = staffPlan(12, 10);
    const large = staffPlan(100, 90);
    expect(small).toContain("head_lad");
    expect(small).not.toContain("assistant_trainer");
    expect(large).toContain("assistant_trainer");
    expect(large.filter((r) => r === "stable_hand").length).toBe(23);
  });
});

describe("ordering invariant", () => {
  it("every array in a generated world is sorted by id (courses and jurisdictions too)", () => {
    expect(worldOrderingViolations(world)).toEqual([]);
    expect(worldOrderingViolations(generateWorld("7", { stables: 5, horses: 60 }))).toEqual([]);
  });

  it("ids are zero-padded so string order equals numeric order", () => {
    expect(world.horses[0]?.id).toBe("horse_00001");
    expect(world.horses[1499]?.id).toBe("horse_01500");
    expect(world.races[0]?.id).toBe("race_00001");
  });

  it("normalizeWorldOrder repairs a scrambled world and is a no-op on an ordered one", () => {
    const scrambled: World = { ...world, horses: [...world.horses].reverse() };
    expect(worldOrderingViolations(scrambled)).toEqual(["horses"]);
    expect(normalizeWorldOrder(scrambled)).toEqual(world);
    expect(normalizeWorldOrder(world)).toEqual(world);
  });

  it("accepts an explicit world id", () => {
    expect(generateWorld("42", { id: "abc" }).id).toBe("abc");
    expect(world.id).toBe("world_42");
  });
});
