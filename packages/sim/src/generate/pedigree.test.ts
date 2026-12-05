import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { makeCrop } from "../season/crop";
import { catalogue } from "../season/october";
import { startingSales } from "../start/sales";
import { overallAbility } from "./ability";
import {
  damProfile,
  damRecordWords,
  furlongWords,
  PEDIGREE,
  pedigreeType,
  pedigreeWords,
  sireProfileWords,
  stallionRoster,
} from "./pedigree";
import { generateWorld } from "./world";

const world = generateWorld("42");
const crop = makeCrop(world, 2026, "2026-09-01");
const lots = catalogue(crop, 2026);

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
}

describe("pedigree (DESIGN.md §11, 5 Dec 2026)", () => {
  it("makes the same sixty stallions from the seed, whatever the world holds", () => {
    const roster = stallionRoster("42");
    expect(roster).toHaveLength(PEDIGREE.stallions);
    expect(new Set(roster.map((s) => s.name)).size).toBe(PEDIGREE.stallions);
    const small = generateWorld("42", { horses: 300, stables: 8 });
    expect(stallionRoster(small.seed)).toEqual(roster);
    expect(stallionRoster("7")).not.toEqual(roster);
    for (const s of roster) expect(s.name).toMatch(/ \((GB|IRE|FR|USA)\)$/);
    const kinds = new Set(roster.map((s) => pedigreeType(s.trip)));
    expect(kinds.size).toBe(4);
  });

  it("gives a dam the same record wherever she appears", () => {
    expect(damProfile("42", "Quiet Whisper (GB)")).toEqual(damProfile("42", "Quiet Whisper (GB)"));
    expect(furlongWords(12)).toBe("1m4f");
    expect(furlongWords(7)).toBe("7f");
    expect(furlongWords(16)).toBe("2m");
    expect(damRecordWords({ name: "x", class: -2, trip: 8 })).toBe("unraced");
    expect(damRecordWords({ name: "x", class: 2.5, trip: 12 })).toBe("won a Group 3 over 1m4f");
    expect(sireProfileWords({ name: "x", grade: 0, trip: 15, precocity: "late" })).toBe(
      "gets stayers · slow to mature",
    );
  });

  it("is a cause: a staying pedigree gets horses that want further, a good dam better ones", () => {
    const byType = (t: string) =>
      lots.filter((l) => l.pedigree?.type === t).map((l) => l.horse.true_attributes.optimal_trip);
    const sprint = mean(byType("sprint"));
    const staying = mean(byType("staying"));
    expect(byType("sprint").length).toBeGreaterThan(5);
    expect(byType("staying").length).toBeGreaterThan(5);
    expect(staying - sprint).toBeGreaterThan(3);
    const good = lots.filter((l) => damProfile("42", l.horse.dam_text).class > 1);
    const poor = lots.filter((l) => damProfile("42", l.horse.dam_text).class < -1);
    expect(mean(good.map((l) => l.horse.true_attributes.potential))).toBeGreaterThan(
      mean(poor.map((l) => l.horse.true_attributes.potential)) + 2,
    );
    for (const l of lots) {
      expect(l.pedigree).not.toBeNull();
      expect(l.pedigree?.typeWords).toMatch(/pedigree$/);
    }
  });

  it("spreads the crop's pedigrees as a British crop is spread, not all to the middle", () => {
    const share = (t: string) => lots.filter((l) => l.pedigree?.type === t).length / lots.length;
    expect(share("sprint")).toBeGreaterThan(0.18);
    expect(share("sprint")).toBeLessThan(0.38);
    expect(share("mile")).toBeGreaterThan(0.3);
    expect(share("middle")).toBeGreaterThan(0.12);
    expect(share("staying")).toBeGreaterThan(0.05);
    expect(share("staying")).toBeLessThan(0.16);
  });

  it("leans the career-start sale's unraced two-year-olds to forward stock", () => {
    let sprint = 0;
    let n = 0;
    for (const seed of ["101", "102", "103", "104", "105", "106"]) {
      const w = generateWorld(seed, { horses: 600, stables: 16 });
      for (const lot of startingSales(w, createRng(`${seed}/sale`)).lots) {
        if (lot.horse.state.handicap_marks[0]?.mark !== null) continue;
        n++;
        if (lot.pedigree?.type === "sprint") sprint++;
      }
    }
    expect(sprint / n).toBeGreaterThan(0.2);
  }, 60_000);

  it("the career-start lots take their sires from the roster and carry their pedigree", () => {
    const sale = startingSales(world, createRng("42/sale"));
    const names = new Set(stallionRoster("42").map((s) => s.name));
    for (const lot of sale.lots) {
      expect(names.has(lot.horse.sire_text)).toBe(true);
      expect(lot.pedigree).toEqual(pedigreeWords(world, lot.horse));
      expect(overallAbility(lot.horse.true_attributes)).toBeGreaterThan(0);
    }
  });
});
