import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { SaleBrief, SilksSpec, World } from "../schema";
import { makeCrop } from "./crop";
import { catalogue, yearlingValue } from "./october";
import {
  briefFit,
  inspectionReport,
  inspectionsAllowed,
  inspectionsUsed,
  inspectLot,
  isInspected,
  lotFacts,
  SHOPPING,
  setSaleBrief,
} from "./shopping";

const started = startPlayerStable(generateWorld("42"));
const world: World = {
  ...makeCrop(started, 2026, "2026-09-01"),
  player: {
    name: "Test",
    stable_name: "Test House",
    region: "newmarket",
    silks: (started.people.find((p) => p.role === "owner") as { silks: SilksSpec }).silks,
    start: "sales",
    months_past_limit: 0,
    game_over_on: null,
    following: [],
    offers: [],
    sale_shortlist: [],
    sale_brief: null,
    sale_inspected: [],
    reviews: [],
    tier: "licensed",
    vacancy: null,
    applicants: [],
    poach: null,
    renewal: null,
    race_orders: [],
    following_jockeys: [],
  },
};
const lots = catalogue(world, 2026);
const ids = lots.map((l) => l.horse.id);

describe("shopping with a brief (5 Dec 2026)", () => {
  it("fits a lot on its public facts: trip, sex, maturity, price", () => {
    const brief: SaleBrief = {
      trip: "staying",
      sex: "colt",
      maturity: "any",
      experience: "any",
      max_price: 30_000,
    };
    const fits = lots.filter((l) => briefFit(brief, lotFacts(world, l.horse, l.estimate_low)).fits);
    expect(fits.length).toBeGreaterThan(0);
    for (const l of fits) {
      expect(l.pedigree?.type).toBe("staying");
      expect(l.horse.sex).toBe("colt");
      expect(l.estimate_low).toBeLessThanOrEqual(30_000);
    }
    const one = lots.find((l) => l.pedigree?.type === "sprint" && l.horse.sex === "filly");
    if (!one) throw new Error("no sprint filly");
    expect(briefFit(brief, lotFacts(world, one.horse, one.estimate_low)).misses).toEqual(
      expect.arrayContaining(["trip", "sex"]),
    );
    expect(briefFit(null, lotFacts(world, one.horse, 0)).fits).toBe(false);
    // Every yearling is unraced: a brief for a raced horse fits none of them.
    expect(
      lots.some(
        (l) =>
          briefFit({ ...brief, experience: "raced" }, lotFacts(world, l.horse, l.estimate_low))
            .fits,
      ),
    ).toBe(false);
    const w = setSaleBrief(world, brief);
    expect(w.player?.sale_brief).toEqual(brief);
  });

  it("allows a few visits a sale, and counts them", () => {
    expect(inspectionsAllowed(world, "october")).toBe(SHOPPING.inspections.october);
    expect(inspectionsAllowed(world, "start")).toBe(SHOPPING.inspections.start);
    let w = world;
    for (let i = 0; i < SHOPPING.inspections.start; i++) {
      const r = inspectLot(w, ids[i] ?? "", ids.slice(0, 10), "start");
      if ("problem" in r) throw new Error(r.problem);
      w = r.world;
    }
    expect(inspectionsUsed(w, ids.slice(0, 10))).toBe(SHOPPING.inspections.start);
    expect(isInspected(w, ids[0] ?? "")).toBe(true);
    const again = inspectLot(w, ids[0] ?? "", ids.slice(0, 10), "start");
    expect("world" in again && again.world).toBe(w);
    const over = inspectLot(w, ids[5] ?? "", ids.slice(0, 10), "start");
    expect("problem" in over && over.problem).toMatch(/no visits/);
  });

  it("the look reads quality, trip, how forward and the vet, sharper with a better eye", () => {
    const lot = lots[0];
    if (!lot) throw new Error("no lot");
    const report = inspectionReport(world, lot.horse, {
      basis: "potential",
      price: yearlingValue,
      estimateHigh: lot.estimate_high,
    });
    expect(report.ceiling).toBeGreaterThan(0);
    expect(report.words).toContain("£");
    expect(report.trip).toMatch(/\d(f|m)/);
    expect(report.forward).toMatch(/June|autumn|midsummer/);
    expect(
      inspectionReport(world, lot.horse, {
        basis: "potential",
        price: yearlingValue,
        estimateHigh: lot.estimate_high,
      }),
    ).toEqual(report);
    // The vet speaks only for an unsound horse.
    const unsound = {
      ...lot.horse,
      true_attributes: { ...lot.horse.true_attributes, soundness: 30 },
    };
    expect(
      inspectionReport(world, unsound, {
        basis: "potential",
        price: yearlingValue,
        estimateHigh: 1,
      }).vet,
    ).toMatch(/The vet found/);
    // Under-priced when the ceiling is well over the high estimate.
    expect(
      inspectionReport(world, lot.horse, { basis: "potential", price: () => 100, estimateHigh: 10 })
        .underpriced,
    ).toBe(true);
    // Across the catalogue, the look's ceilings track the truth.
    let agree = 0;
    const sample = lots.slice(0, 120);
    for (const l of sample) {
      const r = inspectionReport(world, l.horse, {
        basis: "potential",
        price: yearlingValue,
        estimateHigh: l.estimate_high,
      });
      const truth = yearlingValue(l.horse.true_attributes.potential);
      if (r.ceiling > truth * 0.6 && r.ceiling < truth * 1.7) agree++;
    }
    expect(agree / sample.length).toBeGreaterThan(0.7);
  });
});

describe("the look's ceiling (7 Dec 2026)", () => {
  const lot = lots[0];
  if (!lot) throw new Error("no lot");
  const look = (w: World, price: (r: number) => number) =>
    inspectionReport(w, lot.horse, { basis: "potential", price, estimateHigh: 135_000 });

  it("is never more than 2.5 times the top of the estimate; under-priced still says so", () => {
    const r = look(world, () => 2_945_000);
    expect(r.ceiling).toBeLessThanOrEqual(135_000 * SHOPPING.ceilingOverEstimate);
    expect(r.underpriced).toBe(true);
    expect(look(world, () => 90_000).ceiling).toBe(90_000);
  });

  it("says what the yard can stretch to when the ceiling is more than it has", () => {
    const playerId = world.player_stable_id;
    const poor: World = {
      ...world,
      stables: world.stables.map((s) =>
        s.id === playerId ? { ...s, balance: 150_000, overdraft_limit: 20_000 } : s,
      ),
    };
    const r = look(poor, () => 300_000);
    expect(r.words).toContain("if we had it");
    expect(r.words).toContain("£170,000 is all we can stretch to");
    const rich: World = {
      ...world,
      stables: world.stables.map((s) => (s.id === playerId ? { ...s, balance: 2_000_000 } : s)),
    };
    expect(look(rich, () => 300_000).words).toMatch(/^I'd go to £300,000 and not a penny more\.$/);
  });
});
