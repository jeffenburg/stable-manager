import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { SilksSpecSchema, silksKey, silksProblems } from "../schema";
import { drawSilks, generateSilks, silksFor, trainerSilks } from "./silks";
import { generateWorld } from "./world";

describe("generateSilks", () => {
  it("is deterministic and sound", () => {
    const a = generateSilks(createRng("owner-7"), new Set());
    const b = generateSilks(createRng("owner-7"), new Set());
    expect(a).toEqual(b);
    expect(SilksSpecSchema.safeParse(a).success).toBe(true);
    for (let i = 0; i < 2000; i++) expect(silksProblems(drawSilks(createRng(`d${i}`)))).toEqual([]);
  });

  it("never repeats a spec within one world", () => {
    const taken = new Set<string>();
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const key = silksKey(generateSilks(createRng(`u${i}`), taken));
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    expect(taken.size).toBe(3000);
  });

  it("every owner in a generated world has distinct silks, and horses find them", () => {
    const world = generateWorld("42");
    const owners = world.people.filter((p) => p.role === "owner");
    expect(owners.length).toBeGreaterThan(300);
    const keys = new Set(owners.map((o) => (o.role === "owner" ? silksKey(o.silks) : "")));
    expect(keys.size).toBe(owners.length);
    const horse = world.horses[0];
    if (!horse) throw new Error("no horses");
    const owner = owners.find((o) => o.id === horse.owner_id);
    expect(silksFor(world, horse)).toEqual(owner?.role === "owner" ? owner.silks : null);
  });
});

describe("a trainer's own horses (7 Dec 2026)", () => {
  it("race in the trainer's colours, the same every time", () => {
    const world = generateWorld("42", { horses: 400, stables: 12 });
    const trainer = world.people.find((p) => p.role === "trainer");
    const horse = world.horses.find((h) => h.stable_id !== null);
    if (!trainer || !horse) throw new Error("setup");
    // One the yard bought or claimed: its owner is now the trainer.
    const theirs = { ...horse, owner_id: trainer.id };
    const spec = silksFor(world, theirs);
    expect(spec).not.toBeNull();
    expect(spec).toEqual(trainerSilks(world.seed, trainer.id));
    expect(silksProblems(spec as NonNullable<typeof spec>)).toEqual([]);
    expect(trainerSilks(world.seed, trainer.id)).toEqual(spec);
  });
});
