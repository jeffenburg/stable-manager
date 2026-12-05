import { names } from "@stable/content";
import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import {
  generateHorseName,
  horseNameProblem,
  isReservedHorseName,
  isValidHorseName,
  MAX_HORSE_NAME_LENGTH,
  nameHorse,
  pedigreeName,
  suggestHorseNames,
  unnamedTitle,
} from "./names";
import { generateWorld } from "./world";

const SAMPLE = 4000;
const sample = Array.from({ length: SAMPLE }, (_, i) =>
  generateHorseName(createRng("names").fork(`h:${i}`), names),
);

function share(pred: (n: string) => boolean): number {
  return sample.filter(pred).length / SAMPLE;
}

describe("generateHorseName", () => {
  it("is deterministic", () => {
    const a = Array.from({ length: 50 }, (_, i) => generateHorseName(createRng(`d:${i}`), names));
    const b = Array.from({ length: 50 }, (_, i) => generateHorseName(createRng(`d:${i}`), names));
    expect(a).toEqual(b);
  });

  it("obeys the Weatherbys limit of 18 characters including spaces", () => {
    for (const n of sample) {
      expect(n.length).toBeLessThanOrEqual(MAX_HORSE_NAME_LENGTH);
      expect(isValidHorseName(n)).toBe(true);
    }
  });

  it("mixes patterns in roughly the intended proportions", () => {
    const words = (n: string) => n.split(" ").length;
    const playful = new Set(names.horsePlayful);
    // Playful names can be one, two or three words, so count them first.
    const playfulShare = share((n) => playful.has(n));
    const single = share((n) => words(n) === 1 && !playful.has(n));
    const two = share((n) => words(n) === 2 && !playful.has(n));
    const three = share((n) => words(n) === 3 && !playful.has(n));
    expect(playfulShare).toBeGreaterThan(0.02);
    expect(playfulShare).toBeLessThan(0.09);
    expect(single).toBeGreaterThan(0.3);
    expect(single).toBeLessThan(0.45);
    expect(two).toBeGreaterThan(0.38);
    expect(two).toBeLessThan(0.52);
    expect(three).toBeGreaterThan(0.08);
    expect(three).toBeLessThan(0.2);
  });

  it("produces the three-word shapes", () => {
    expect(sample.some((n) => / The /.test(n))).toBe(true);
    expect(sample.some((n) => / Of /.test(n))).toBe(true);
    expect(sample.some((n) => /^The /.test(n))).toBe(true);
  });
});

describe("name lists", () => {
  it("every single and playful entry is a valid name with no duplicates", () => {
    for (const list of [names.horseSingle, names.horsePlayful]) {
      expect(new Set(list).size).toBe(list.length);
      for (const n of list) expect(isValidHorseName(n), n).toBe(true);
    }
    expect(names.horseSingle.length).toBeGreaterThanOrEqual(800);
    expect(names.horsePlayful.length).toBeGreaterThanOrEqual(20);
  });
});

describe("isValidHorseName", () => {
  it("rejects long, empty, punctuated or oddly spaced names", () => {
    expect(isValidHorseName("Canter Be Bothered")).toBe(true);
    expect(isValidHorseName("Canter Be Botheredd")).toBe(false);
    expect(isValidHorseName("")).toBe(false);
    expect(isValidHorseName("Hoof-Hearted")).toBe(false);
    expect(isValidHorseName("Double  Space")).toBe(false);
    expect(isValidHorseName(" Leading")).toBe(false);
  });
});

describe("naming a horse (4 Dec 2026)", () => {
  const world = generateWorld("42", { horses: 300, stables: 8 });
  const first = world.horses[0];
  const second = world.horses[1];
  if (!first || !second) throw new Error("no horses");
  const yearling = {
    ...first,
    name: unnamedTitle(first.sire_text, first.dam_text, first.sex),
    unnamed: true,
  };
  const w = { ...world, horses: [yearling, ...world.horses.slice(1)] };

  it("has room for many years of crops", () => {
    expect(names.horsePrefixes.length * names.horseNouns.length).toBeGreaterThan(100_000);
    expect(names.horseSingle.length).toBeGreaterThan(1400);
    // Single words run out over the years and a taken name is redrawn, so the two-word
    // space is what lasts: ten thousand draws of it, few repeats.
    const many = Array.from({ length: 10_000 }, (_, i) =>
      generateHorseName(createRng("many").fork(`h:${i}`), names, "two_words"),
    );
    expect(new Set(many).size).toBeGreaterThan(9_400);
  });

  it("never draws a protected name", () => {
    expect(isReservedHorseName("Frankel")).toBe(true);
    expect(isReservedHorseName("northern dancer")).toBe(true);
    for (const n of sample) expect(isReservedHorseName(n)).toBe(false);
  });

  it("checks a name: letters, length, protected, taken", () => {
    expect(horseNameProblem(w, "Quiet Thunder", yearling.id)).toBeNull();
    expect(horseNameProblem(w, "", yearling.id)).toMatch(/name/);
    expect(horseNameProblem(w, "A Very Long Name Indeed", yearling.id)).toMatch(/18/);
    expect(horseNameProblem(w, "R2 D2", yearling.id)).toMatch(/Letters/);
    expect(horseNameProblem(w, "Frankel", yearling.id)).toMatch(/protected/);
    expect(horseNameProblem(w, second.name.toUpperCase(), yearling.id)).toMatch(/already/);
  });

  it("suggests free names, some from the pedigree, the same every time", () => {
    const a = suggestHorseNames(w, yearling, 0);
    expect(a).toHaveLength(5);
    expect(suggestHorseNames(w, yearling, 0)).toEqual(a);
    expect(suggestHorseNames(w, yearling, 1)).not.toEqual(a);
    for (const n of a) expect(horseNameProblem(w, n, yearling.id)).toBeNull();
    const words = new Set(
      [pedigreeName(yearling.sire_text), pedigreeName(yearling.dam_text)].join(" ").split(" "),
    );
    expect(a.slice(0, 2).some((n) => n.split(" ").every((x) => words.has(x)))).toBe(true);
  });

  it("names an unnamed horse once, tidied, and refuses a bad name", () => {
    const bad = nameHorse(w, yearling.id, second.name);
    expect(bad.problem).toMatch(/already/);
    expect(bad.world).toBe(w);
    const good = nameHorse(w, yearling.id, "  quiet   thunder ");
    expect(good.problem).toBeNull();
    const named = good.world.horses[0];
    expect(named?.name).toBe("Quiet Thunder");
    expect(named?.unnamed).toBeUndefined();
    expect(nameHorse(good.world, yearling.id, "Other Name").problem).toMatch(/Already/);
    expect(yearling.name).toMatch(/ – .* (colt|filly)$/);
  });
});
