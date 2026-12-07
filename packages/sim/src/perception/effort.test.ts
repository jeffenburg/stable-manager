import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { Horse } from "../schema";
import { EFFORT, effortWords, raceNote } from "./learn";

const horse = generateWorld("42", { horses: 50, stables: 4 }).horses.find(
  (h) => h.sex === "colt" || h.sex === "gelding",
) as Horse;

describe("the effort words (7 Dec 2026)", () => {
  it("only the hard and the easy races earn a word", () => {
    expect(effortWords(EFFORT.plenty, "him")).toBe("took plenty out of him");
    expect(effortWords(EFFORT.hard, "him")).toBe("a hard race");
    expect(effortWords(30, "him")).toBeNull();
    expect(effortWords(EFFORT.easy - 1, "him")).toBe("hardly blew");
  });

  it("an ordinary race with nothing learned has no note; a hard one says so", () => {
    expect(raceNote(horse, [], 30)).toBeNull();
    expect(raceNote(horse, [], EFFORT.easy - 2)).toBeNull();
    expect(raceNote(horse, [], EFFORT.hard + 1)).toBe("A hard race.");
    expect(raceNote(horse, [{ key: "speed", from: 50, to: 55 }], 30)).toBe(
      "More toe than we thought.",
    );
  });
});
