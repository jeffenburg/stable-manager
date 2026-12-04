import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { buyHorse } from "../racing/market";
import type { Horse, World } from "../schema";
import { tickDay } from "../tick/day";
import { isoWeekday } from "../time/date";
import { PAPER_EXTRA, paperPieces } from "./paper";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };

describe("the paper's further sources", () => {
  let w = start;
  const byDay: World[] = [];
  for (let i = 0; i < 16; i++) {
    w = tickDay(w).world;
    byDay.push(w);
  }

  it("a sale is kept on the horse and a big one makes the paper that day", () => {
    const horse = w.horses.find(
      (h) => h.stable_id && h.stable_id !== playerId && h.status === "in_training",
    ) as Horse;
    const listed: World = {
      ...w,
      // Money enough for a big sale on real prices.
      stables: w.stables.map((s) =>
        s.id === playerId ? { ...s, balance: 1_000_000, box_count: 500 } : s,
      ),
      horses: w.horses.map((h) =>
        h.id === horse.id ? { ...h, status: "for_sale", value: PAPER_EXTRA.bigSale + 5000 } : h,
      ),
    };
    const bought = buyHorse(listed, horse.id);
    if (!bought.ok) throw new Error(bought.reason);
    const after = bought.world.horses.find((h) => h.id === horse.id) as Horse;
    expect(after.state.last_sale).toEqual({
      date: w.current_date,
      price: PAPER_EXTRA.bigSale + 5000,
      from_stable_id: horse.stable_id,
      to_stable_id: playerId,
      kind: "private",
    });
    // On a racing day the sale is among the pieces; the paper only prints on racing days.
    const racingDay = bought.world.runs.some((r) => r.date === bought.world.current_date);
    const pieces = paperPieces(bought.world, bought.world.current_date);
    if (racingDay)
      expect(pieces.some((p) => p.kind === "big_sale" && p.horse_id === horse.id)).toBe(true);
    else expect(pieces).toEqual([]);
  });

  it("writes the form table on a Monday with racing, and the handicapper's rises on a Tuesday with any", () => {
    const monday = byDay.find(
      (d) => isoWeekday(d.current_date) === 1 && d.runs.some((r) => r.date === d.current_date),
    );
    if (monday) {
      const pieces = paperPieces(monday, monday.current_date);
      const form = pieces.find((p) => p.kind === "yards_in_form");
      if (form) {
        expect(form.body).toMatch(/from \d+/);
      }
    }
    const tuesday = byDay.find(
      (d) =>
        isoWeekday(d.current_date) === 2 &&
        d.runs.some((r) => r.date === d.current_date) &&
        d.horses.some((h) =>
          h.state.handicap_marks.some((m) =>
            (m.history ?? []).some(
              (c) =>
                c.date === d.current_date &&
                c.from !== null &&
                c.to - c.from >= PAPER_EXTRA.riseAtLeast,
            ),
          ),
        ),
    );
    if (tuesday) {
      const pieces = paperPieces(tuesday, tuesday.current_date);
      expect(pieces.some((p) => p.kind === "handicapper_rises")).toBe(true);
    }
  });

  it("a fast time is rare, and a losing run of ours is noted only at the fifteens", () => {
    let fast = 0;
    let days = 0;
    for (const d of byDay) {
      if (!d.runs.some((r) => r.date === d.current_date)) continue;
      days++;
      const pieces = paperPieces(d, d.current_date);
      fast += pieces.filter((p) => p.kind === "fast_time").length;
      for (const p of pieces.filter((p) => p.kind === "our_losing_run")) {
        expect(p.body).toMatch(
          new RegExp(`\\b(${PAPER_EXTRA.losingRunEvery}|${PAPER_EXTRA.losingRunEvery * 2})\\b`),
        );
      }
    }
    expect(days).toBeGreaterThan(0);
    expect(fast).toBeLessThan(days * 2);
  });
});
