import { names } from "@stable/content";
import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { generateHorseName, isValidHorseName, MAX_HORSE_NAME_LENGTH } from "./names";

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
    expect(names.horseSingle.length).toBeGreaterThanOrEqual(60);
    expect(names.horsePlayful.length).toBeGreaterThanOrEqual(20);
  });

  it("no word appears in more than one horse list", () => {
    const seen = new Map<string, string>();
    const lists = {
      prefixes: names.horsePrefixes,
      nouns: names.horseNouns,
      single: names.horseSingle,
    };
    for (const [listName, list] of Object.entries(lists)) {
      for (const word of list) {
        expect(seen.get(word), `${word} in ${seen.get(word)} and ${listName}`).toBeUndefined();
        seen.set(word, listName);
      }
    }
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
