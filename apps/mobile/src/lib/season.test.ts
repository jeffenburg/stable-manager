import {
  addDays,
  enterHorse,
  generateWorld,
  rollIfDue,
  saleDays,
  setTarget,
  type World,
} from "@stable/sim";
import { describe, expect, it } from "vitest";
import { bigMeetings, entriesAhead, monthLabel, seasonMarkers } from "./season";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };
const mine = start.horses.find((h) => h.stable_id === player.id && h.status === "in_training");
if (!mine) throw new Error("no horse");

describe("the season's big meetings", () => {
  it("lists the named meetings still to come, soonest first, with their days and pattern races", () => {
    const rows = bigMeetings(start);
    expect(rows.length).toBeGreaterThan(3);
    for (let i = 1; i < rows.length; i++)
      expect((rows[i - 1]?.first ?? "") <= (rows[i]?.first ?? "")).toBe(true);
    for (const m of rows) {
      expect(m.last >= start.current_date).toBe(true);
      expect(m.days.length).toBeGreaterThan(0);
      for (let i = 1; i < m.big.length; i++)
        expect(m.big[i - 1]?.race.prize_fund ?? 0).toBeGreaterThanOrEqual(
          m.big[i]?.race.prize_fund ?? 0,
        );
      for (const b of m.big) expect(b.race.pattern_level).not.toBeNull();
    }
    // Once the season has moved past a meeting it drops off.
    const first = rows[0];
    if (first) {
      const later: World = { ...start, current_date: addDays(first.last, 1) };
      expect(bigMeetings(later).some((m) => m.key === first.key)).toBe(false);
    }
    expect(monthLabel("2026-06")).toBe("June 2026");
  });
});

describe("the year's other dates (5 Dec 2026)", () => {
  it("marks the turf start, the sale, the review and the year end still to come, in order", () => {
    const year = Number(start.current_date.slice(0, 4));
    const marks = seasonMarkers(start);
    const kinds = marks.map((m) => m.kind);
    expect(kinds).toContain("sale");
    expect(kinds).toContain("review");
    expect(kinds).toContain("year_end");
    for (let i = 1; i < marks.length; i++)
      expect((marks[i - 1]?.date ?? "") <= (marks[i]?.date ?? "")).toBe(true);
    const sale = marks.find((m) => m.kind === "sale");
    expect(sale?.date).toBe(saleDays(year)[0]);
    expect(sale?.href).toBeNull();
    // After the sale it has gone.
    const after: World = { ...start, current_date: `${year}-10-30` };
    expect(seasonMarkers(after).some((m) => m.key === `${year}/sale`)).toBe(false);
  });

  it("keeps this year's and next year's meeting of the same name apart", () => {
    const year = Number(start.current_date.slice(0, 4));
    const rolled = rollIfDue({ ...start, current_date: `${year}-10-01` }, `${year}-10-01`);
    const rows = bigMeetings(rolled);
    expect(rows.some((m) => m.first.startsWith(`${year + 1}-`))).toBe(true);
    for (const m of rows) expect(m.first.slice(0, 4)).toBe(m.last.slice(0, 4));
    // And next year's turf start and sale are marked once its calendar is out.
    const marks = seasonMarkers(rolled);
    expect(marks.some((m) => m.key === `${year + 1}/turf_start`)).toBe(true);
    expect(marks.some((m) => m.key === `${year + 1}/sale`)).toBe(true);
  }, 60_000);
});

describe("my entries", () => {
  it("lists entries and targets from today with the days to go, a target already entered shown once", () => {
    expect(entriesAhead(start)).toEqual([]);
    const fixtureDate = new Map(start.fixtures.map((f) => [f.id, f.date]));
    let w = start;
    let entered: string | null = null;
    for (const race of start.races) {
      const d = fixtureDate.get(race.fixture_id) ?? "";
      if (d < addDays(start.current_date, 6)) continue;
      const r = enterHorse(w, mine.id, race.id);
      if (r.ok) {
        w = r.world;
        entered = race.id;
        break;
      }
    }
    if (!entered) throw new Error("could not enter");
    const aimed = setTarget(w, mine.id, entered);
    const rows = entriesAhead(aimed);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.kind).toBe("entry");
    expect(rows[0]?.days).toBeGreaterThanOrEqual(6);
    expect(rows[0]?.status).toBe("Entered");
  });
});
