import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { World } from "../schema";
import { tickDay } from "../tick/day";
import { isoWeekday } from "../time/date";
import { columnDay, columnDays, columnFor, columnist } from "./column";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };

describe("the Saturday column", () => {
  let w = start;
  for (let i = 0; i < 13; i++) w = tickDay(w).world;

  it("is written by one named writer for the world, on the Saturday on or before the date", () => {
    expect(columnist(start)).toBe(columnist(w));
    expect(columnist(start).length).toBeGreaterThan(5);
    expect(isoWeekday(columnDay(w.current_date))).toBe(6);
    expect(columnDay("2026-05-02")).toBe("2026-05-02");
    expect(columnDay("2026-05-03")).toBe("2026-05-02");
    expect(columnDay("2026-05-06")).toBe("2026-05-02");
  });

  it("has three to five paragraphs keyed on the week, and a tip when a horse earned it", () => {
    const c = columnFor(w);
    expect(c).not.toBeNull();
    if (!c) return;
    expect(c.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(c.paragraphs.length).toBeLessThanOrEqual(5);
    expect(c.headline.length).toBeGreaterThan(4);
    for (const p of c.paragraphs) {
      expect(p.text.length).toBeGreaterThan(60);
      expect(p.text).toMatch(/\.$/);
    }
    if (c.tip) {
      expect(
        c.paragraphs.some((p) => p.topic === "one_to_follow" && p.horse_id === c.tip?.horse_id),
      ).toBe(true);
      expect(w.horses.find((h) => h.id === c.tip?.horse_id)?.name).toBe(c.tip.name);
    }
    // The player appears only with a big week or a blank one of four or more runs.
    const mention = c.paragraphs.find((p) => p.topic === "the_player");
    if (mention) {
      const weekRuns = w.runs.filter(
        (r) =>
          r.stable_id === w.player_stable_id &&
          r.date <= c.date &&
          r.date > `${c.date.slice(0, 8)}00`,
      );
      expect(weekRuns.length).toBeGreaterThan(0);
    }
  });

  it("is deterministic, lists its Saturdays newest first, and is silent before the season", () => {
    expect(columnFor(w)).toEqual(columnFor(w));
    const days = columnDays(w);
    expect(days.length).toBeGreaterThan(0);
    for (let i = 1; i < days.length; i++) expect(days[i - 1]! > days[i]!).toBe(true);
    expect(columnFor(start)).toBeNull();
  });
});
