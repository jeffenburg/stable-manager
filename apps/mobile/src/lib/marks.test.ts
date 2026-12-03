import type { Horse, MarkChange } from "@stable/sim";
import { generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { markArrow, markChangeAfter, markDelta, markHistory, recentMarkChange } from "./marks";

const world = generateWorld("42", { horses: 300, stables: 10 });
const base = world.horses.find((h) => h.state.handicap_marks[0]?.mark !== null);
if (!base) throw new Error("horse");
const basis: Horse = base;

function withHistory(history: MarkChange[]): Horse {
  return {
    ...basis,
    state: {
      ...basis.state,
      handicap_marks: basis.state.handicap_marks.map((m) => ({ ...m, history })),
    },
  } as Horse;
}

const up: MarkChange = {
  date: "2026-05-05",
  from: 70,
  to: 76,
  race_id: "race_00010",
  reason: "won",
};
const down: MarkChange = {
  date: "2026-06-02",
  from: 76,
  to: 74,
  race_id: "race_00020",
  reason: "beaten",
};
const first: MarkChange = {
  date: "2026-04-07",
  from: null,
  to: 70,
  race_id: "race_00005",
  reason: "first_mark",
};

describe("mark history for the screens", () => {
  it("finds the move that followed a race, latest first when a race moved it twice", () => {
    const h = withHistory([first, up, down]);
    expect(markHistory(h)).toHaveLength(3);
    expect(markChangeAfter(h, "race_00010")).toEqual(up);
    expect(markChangeAfter(h, "race_00020")).toEqual(down);
    expect(markChangeAfter(h, "race_00099")).toBeNull();
    expect(markChangeAfter(withHistory([]), "race_00010")).toBeNull();
  });

  it("keeps an arrow for a month, then settles", () => {
    const h = withHistory([first, up, down]);
    expect(recentMarkChange(h, "2026-06-20")).toEqual(down);
    expect(recentMarkChange(h, "2026-07-20")).toBeNull();
    expect(recentMarkChange(withHistory([]), "2026-06-20")).toBeNull();
  });

  it("puts a move into an arrow and a number", () => {
    expect(markDelta(up)).toBe(6);
    expect(markDelta(down)).toBe(-2);
    expect(markDelta(first)).toBe(0);
    expect(markDelta(null)).toBe(0);
    expect(markArrow(up)).toBe("▲6");
    expect(markArrow(down)).toBe("▼2");
    expect(markArrow(first)).toBe("");
  });
});
