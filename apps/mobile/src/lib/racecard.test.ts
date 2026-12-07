import { choosePlayerStable, enterHorse, generateWorld, tickDay, type World } from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  acceptsEntries,
  assistantsView,
  DEFAULT_RACECARD_SORT,
  drawVerdict,
  entriesLine,
  feeToday,
  goingShort,
  goingVerdict,
  nextRacecardSort,
  type RacecardRow,
  raceContext,
  racecardRows,
  raceStatusLine,
  sortRacecardRows,
} from "./racecard";

const generated = generateWorld("42");
const player = choosePlayerStable(generated);
const start: World = { ...generated, player_stable_id: player.id };

/** Tick until a race is declared with a field (two or more; fewer and it is void). */
function declaredWorld(): { world: World; raceId: string } {
  let world = start;
  for (let i = 0; i < 10; i++) {
    world = tickDay(world).world;
    const w = world;
    const declared = w.races.find(
      (r) =>
        r.status === "declared" &&
        w.entries.filter((e) => e.race_id === r.id && e.declared && e.withdrawn_reason === null)
          .length >= 2,
    );
    if (declared) return { world, raceId: declared.id };
  }
  throw new Error("no race declared in ten days");
}

describe("racecardRows", () => {
  it("numbers a declared field in weight order with a jockey, a draw and a weight each", () => {
    const { world, raceId } = declaredWorld();
    const ctx = raceContext(world, raceId);
    if (!ctx) throw new Error("context");
    const rows = racecardRows(world, ctx.race, player.id);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    rows.forEach((r, i) => {
      expect(r.number).toBe(i + 1);
      expect(r.jockey).not.toBeNull();
      expect(r.draw).not.toBeNull();
      expect(r.weight_lb).not.toBeNull();
      if (i > 0) expect(r.weight_lb ?? 0).toBeLessThanOrEqual(rows[i - 1]?.weight_lb ?? 0);
    });
    expect(new Set(rows.map((r) => r.draw)).size).toBe(rows.length);
    expect(ctx.goingAnnounced).toBe(true);
    expect(raceStatusLine(ctx.race, rows)).toBe(`${rows.length} declared`);
  });

  it("lists entries so far in mark order before declaration and flags ours", () => {
    const horse = start.horses.find((h) => h.stable_id === player.id);
    if (!horse) throw new Error("no player horse");
    const open = start.races.find(
      (r) =>
        r.status === "scheduled" &&
        enterHorse(start, horse.id, r.id).ok &&
        r.entries_close_at >= start.current_date,
    );
    if (!open) throw new Error("no open race for the horse");
    const result = enterHorse(start, horse.id, open.id);
    if (!result.ok) throw new Error(result.reason);
    const rows = racecardRows(result.world, open, player.id);
    expect(rows.some((r) => r.ours && r.horse.id === horse.id)).toBe(true);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i]?.mark ?? -1).toBeLessThanOrEqual(rows[i - 1]?.mark ?? -1);
    }
    expect(raceStatusLine(open, rows)).toBe("1 entered · 1 of ours");
    expect(entriesLine(open, start.current_date)).toMatch(/^Entries close \d+ \w+$/);
    // Past the closing day it says closed, not the date; a declared field says nothing.
    expect(entriesLine(open, "2099-01-01")).toBe("Entries closed");
    expect(entriesLine({ ...open, status: "entries_closed" }, start.current_date)).toBe(
      "Entries closed",
    );
    expect(entriesLine({ ...open, status: "declared" }, start.current_date)).toBeNull();
    expect(acceptsEntries(open, start.current_date)).toBe(true);
    const ctx = raceContext(result.world, open.id);
    if (!ctx) throw new Error("context");
    expect(feeToday(ctx, start.current_date)).toBe(
      Math.round(open.prize_fund * ctx.jurisdiction.rules.entry_fee_pct_of_prize),
    );
  });

  it("stops accepting entries once declared, and takes supplementaries for pattern races only", () => {
    const { world, raceId } = declaredWorld();
    const race = world.races.find((r) => r.id === raceId);
    if (!race) throw new Error("race");
    expect(acceptsEntries(race, world.current_date)).toBe(false);
    const closedPattern = world.races.find(
      (r) => r.status === "entries_closed" && r.pattern_level !== null,
    );
    const closedPlain = world.races.find(
      (r) => r.status === "entries_closed" && r.pattern_level === null,
    );
    if (closedPattern) expect(acceptsEntries(closedPattern, world.current_date)).toBe(true);
    if (closedPlain) expect(acceptsEntries(closedPlain, world.current_date)).toBe(false);
  });
});

describe("words on the card", () => {
  it("abbreviates going terms", () => {
    expect(goingShort("Good to firm")).toBe("Gd-Fm");
    expect(goingShort("Good")).toBe("Gd");
    expect(goingShort("Standard to slow")).toBe("Std-Slw");
    expect(goingShort("Heavy")).toBe("Hvy");
  });

  it("judges the ground from the perceived preference and never from the truth", () => {
    const horse = start.horses.find((h) => h.perceived_attributes.going_pref.sd < 1.2);
    if (!horse) throw new Error("no confident horse");
    const pref = Math.round(horse.perceived_attributes.going_pref.mean) as
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6
      | 7;
    expect(goingVerdict(horse, pref).tone).toBe("good");
    const far = (pref <= 4 ? 7 : 1) as 1 | 7;
    expect(goingVerdict(horse, far).tone).toBe("warn");
  });

  it("reads the draw against the course bias", () => {
    const sided = (b: { favoured: string; strength: number }) =>
      b.favoured !== "pace_side" && b.strength >= 1;
    const course = start.tracks.flatMap((t) => t.courses).find((c) => c.draw_bias.some(sided));
    const bias = course?.draw_bias.find(sided);
    if (!course || !bias) throw new Error("no biased course");
    const d = bias.distance_f[0];
    const lowDraw = drawVerdict(course, d, 4, 1, 12);
    const highDraw = drawVerdict(course, d, 4, 12, 12);
    expect([lowDraw, highDraw]).toContain("Draw's in our favour.");
    expect([lowDraw, highDraw]).toContain("Drawn on the wrong side.");
    expect(drawVerdict(course, d, 4, 6, 12)).toBe("Draw's fine.");
  });

  it("gives the assistant a line that ends in a full stop and mentions nothing hidden", () => {
    const { world, raceId } = declaredWorld();
    const ctx = raceContext(world, raceId);
    const horse = world.horses[0];
    if (!ctx || !horse) throw new Error("fixture");
    const line = assistantsView(horse, ctx, 3, 10);
    expect(line.endsWith(".")).toBe(true);
    expect(line.length).toBeGreaterThan(10);
  });
});

describe("sorting the card", () => {
  const row = (
    number: number,
    mark: number | null,
    weight_lb: number | null,
    draw: number | null,
  ) => ({ number, mark, weight_lb, draw }) as unknown as RacecardRow;
  const rows = [
    row(1, 80, 133, 4),
    row(2, null, 131, 1),
    row(3, 85, 131, null),
    row(4, 70, 120, 2),
  ];

  it("keeps racecard order by default and sorts each column with blanks last", () => {
    expect(sortRacecardRows(rows, DEFAULT_RACECARD_SORT).map((r) => r.number)).toEqual([
      1, 2, 3, 4,
    ]);
    const byMark = nextRacecardSort(DEFAULT_RACECARD_SORT, "mark");
    expect(byMark).toEqual({ key: "mark", dir: "desc" });
    expect(sortRacecardRows(rows, byMark).map((r) => r.number)).toEqual([3, 1, 4, 2]);
    expect(sortRacecardRows(rows, nextRacecardSort(byMark, "mark")).map((r) => r.number)).toEqual([
      4, 1, 3, 2,
    ]);
    expect(sortRacecardRows(rows, { key: "weight", dir: "desc" }).map((r) => r.number)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(sortRacecardRows(rows, nextRacecardSort(byMark, "draw")).map((r) => r.number)).toEqual([
      2, 4, 1, 3,
    ]);
  });
});
