import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate";
import { isValidHorseName } from "../generate/names";
import { PEDIGREE, stallionRoster } from "../generate/pedigree";
import { createRng } from "../rng";
import { type Owner, type World, WorldSchema, worldOrderingViolations } from "../schema";
import { tickDay } from "../tick/day";
import { racingAge } from "../time/date";
import { developHorse } from "../training/development";
import { breakYearlings, CROP, cropOf, makeCrop, readyDay, sendYearlings } from "./crop";

const generated = generateWorld("42");
const lastHorse = generated.horses[generated.horses.length - 1]?.id ?? "";
const made = makeCrop(generated, 2026, "2026-09-01");
const crop = cropOf(made, 2026);

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

describe("the new crop (brief 6.4 step 3)", () => {
  it("makes the generated world's share of two-year-olds, as unnamed yearlings with no yard", () => {
    expect(crop.length).toBe(Math.round(generated.stables.length * CROP.perStable));
    for (const h of crop) {
      expect(h.status).toBe("yearling");
      expect(h.stable_id).toBeNull();
      expect(h.unnamed).toBe(true);
      expect(h.name).toMatch(/ – .* (colt|filly)$/);
      expect(["colt", "filly"]).toContain(h.sex);
      expect(racingAge(h.dob, "2026-09-01")).toBe(1);
      expect(racingAge(h.dob, "2027-01-01")).toBe(2);
      expect(h.state.handicap_marks[0]?.runs_count).toBe(0);
      expect(h.id > lastHorse).toBe(true);
    }
    expect(worldOrderingViolations(made)).toEqual([]);
    expect(WorldSchema.safeParse(made).success).toBe(true);
    // The rest of the world is untouched.
    expect(made.horses.slice(0, generated.horses.length)).toEqual(generated.horses);
    expect(makeCrop(generated, 2026, "2026-09-01")).toEqual(made);
  });

  it("splits the crop: a fifth homebred, a tenth private, the rest for the sale", () => {
    const share = (r: string) => crop.filter((h) => h.crop_route === r).length / crop.length;
    expect(share("homebred")).toBeCloseTo(CROP.homebred, 2);
    expect(share("private")).toBeCloseTo(CROP.private, 2);
    expect(share("sale")).toBeCloseTo(1 - CROP.homebred - CROP.private, 2);
    const owners = new Map(
      generated.people.filter((p): p is Owner => p.role === "owner").map((o) => [o.id, o]),
    );
    for (const h of crop.filter((x) => x.crop_route === "homebred")) {
      const type = owners.get(h.owner_id)?.attributes.owner_type;
      expect(["farmer_breeder", "patron"]).toContain(type);
    }
    for (const h of crop.filter((x) => x.crop_route === "sale")) {
      expect(owners.get(h.owner_id)?.attributes.owner_type).toBe("farmer_breeder");
    }
  });

  it("gives them sires from the roster and each dam once, and the generated crop's quality", () => {
    const roster = stallionRoster(generated.seed);
    expect(roster).toHaveLength(PEDIGREE.stallions);
    const names = new Set(roster.map((s) => s.name));
    for (const h of crop) expect(names.has(h.sire_text)).toBe(true);
    expect(new Set(crop.map((h) => h.dam_text)).size).toBeGreaterThan(crop.length * 0.98);
    // Better sires cover more mares.
    const count = (n: string) => crop.filter((h) => h.sire_text === n).length;
    const top = roster.slice(0, 10).reduce((n, s) => n + count(s.name), 0);
    const bottom = roster.slice(-10).reduce((n, s) => n + count(s.name), 0);
    expect(top).toBeGreaterThan(bottom * 2);
    // Potential as the generated two-year-olds'.
    const twos = generated.horses.filter((h) => racingAge(h.dob, generated.current_date) === 2);
    const a = mean(crop.map((h) => h.true_attributes.potential));
    const b = mean(twos.map((h) => h.true_attributes.potential));
    expect(Math.abs(a - b)).toBeLessThan(1.5);
  });

  it("holds a yearling's development until the spring it turns two", () => {
    const h = crop[0];
    if (!h) throw new Error("no yearling");
    const rest = { kind: "box_rest" as const, gallop: null };
    const autumn = developHorse(h, 1.5, rest, createRng("x"));
    expect(autumn.speed).toBe(h.true_attributes.speed);
    const spring = developHorse(h, 2.2, rest, createRng("x"));
    expect(spring.speed).not.toBe(h.true_attributes.speed);
  });

  it("sends the homebreds and private sales on 1 November; the sale lots stay", () => {
    const sent = sendYearlings(made, "2026-11-01");
    const people = new Map(sent.people.map((p) => [p.id, p]));
    for (const h of cropOf(sent, 2026)) {
      if (h.crop_route === "sale") expect(h.stable_id).toBeNull();
      else expect(h.stable_id).toBe(people.get(h.owner_id)?.stable_id ?? null);
      expect(h.status).toBe("yearling");
    }
  });

  it("a homebred for a full player's yard goes elsewhere, and the owner says so", () => {
    const owner = generated.people.find(
      (p): p is Owner =>
        p.role === "owner" &&
        p.attributes.owner_type === "farmer_breeder" &&
        made.horses.some((h) => h.owner_id === p.id && h.crop_route === "homebred"),
    );
    if (!owner?.stable_id) throw new Error("no breeder");
    const yard = owner.stable_id;
    const full: World = {
      ...made,
      player_stable_id: yard,
      stables: made.stables.map((s) => (s.id === yard ? { ...s, box_count: 1 } : s)),
    };
    const sent = sendYearlings(full, "2026-11-01");
    const theirs = cropOf(sent, 2026).filter(
      (h) => h.owner_id === owner.id && h.crop_route === "homebred",
    );
    for (const h of theirs) expect(h.stable_id).not.toBe(yard);
    expect(sent.messages.some((m) => m.from_person === owner.id && /no box/.test(m.body))).toBe(
      true,
    );
  });

  it("breaks each in on its own day after 1 January; the AI owners name theirs, ours wait", () => {
    const sent = sendYearlings(made, "2026-11-01");
    const inYard = cropOf(sent, 2026).filter((h) => h.stable_id !== null);
    const first = inYard[0];
    if (!first) throw new Error("no yearling in a yard");
    expect(breakYearlings(sent, "2026-12-31")).toBe(sent);
    for (const h of inYard) {
      expect(readyDay(h) >= "2027-01-15").toBe(true);
      expect(readyDay(h) < "2027-03-16").toBe(true);
    }
    // Ours: the first yearling's yard is the player's.
    const w: World = { ...sent, player_stable_id: first.stable_id };
    const after = breakYearlings(w, "2027-03-20");
    const names = new Set<string>();
    for (const h of cropOf(after, 2026).filter((x) => x.stable_id !== null)) {
      expect(h.status).toBe("in_training");
      if (h.stable_id === first.stable_id) {
        expect(h.unnamed).toBe(true);
      } else {
        expect(h.unnamed).toBeUndefined();
        expect(isValidHorseName(h.name)).toBe(true);
        expect(names.has(h.name)).toBe(false);
        names.add(h.name);
      }
    }
    const generatedNames = new Set(generated.horses.map((h) => h.name.toLowerCase()));
    for (const n of names) expect(generatedNames.has(n.toLowerCase())).toBe(false);
    expect(after.messages.some((m) => /cantering/.test(m.subject))).toBe(true);
    expect(breakYearlings(w, "2027-03-20")).toEqual(after);
  });

  it("the tick makes the crop on 1 September", () => {
    // Only the fixtures from the day on, so the tick has no season of races to catch up.
    const fixtures = generated.fixtures.filter((f) => f.date >= "2026-08-31");
    const ids = new Set(fixtures.map((f) => f.id));
    const w: World = {
      ...generated,
      current_date: "2026-08-31",
      fixtures,
      races: generated.races.filter((r) => ids.has(r.fixture_id)),
      entries: [],
    };
    const next = tickDay(w).world;
    expect(next.current_date).toBe("2026-09-01");
    expect(cropOf(next, 2026)).toHaveLength(crop.length);
    expect(tickDay(next).world.horses.length).toBe(next.horses.length);
  }, 60_000);
});
