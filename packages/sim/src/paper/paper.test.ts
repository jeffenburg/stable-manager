import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { World } from "../schema";
import { tickDay } from "../tick/day";
import { lengthsWords, PAPER_RULES, paperPieces } from "./paper";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };

/** Tick to the first day with results, and on to a day with a pattern race if one comes soon. */
function daysWithRacing(w: World, days: number): { world: World; dates: string[] }[] {
  const out: { world: World; dates: string[] }[] = [];
  let x = w;
  for (let i = 0; i < days; i++) {
    x = tickDay(x).world;
    const dates = [...new Set(x.runs.filter((r) => r.date === x.current_date).map((r) => r.date))];
    if (dates.length > 0) out.push({ world: x, dates });
  }
  return out;
}

describe("the paper's writers", () => {
  const days = daysWithRacing(start, 12);
  it("prints two to four pieces on a day with racing, lead first, from the results alone", () => {
    expect(days.length).toBeGreaterThan(0);
    for (const { world, dates } of days) {
      const pieces = paperPieces(world, dates[0] as string);
      expect(pieces.length).toBeGreaterThanOrEqual(PAPER_RULES.piecesPerDay.min);
      expect(pieces.length).toBeLessThanOrEqual(PAPER_RULES.piecesPerDay.bigDay);
      for (let i = 1; i < pieces.length; i++)
        expect(pieces[i - 1]?.weight ?? 0).toBeGreaterThanOrEqual(pieces[i]?.weight ?? 0);
      for (const p of pieces) {
        expect(p.headline.length).toBeGreaterThan(8);
        expect(p.body.length).toBeGreaterThan(60);
        expect(p.body).toMatch(/\.$/);
        expect(p.kicker).toContain("·");
        expect(p.race_id || p.horse_id || p.stable_id).toBeTruthy();
      }
    }
  });

  it("writes about a pattern race when there is one, and never about our routine", () => {
    const withPattern = days.find(({ world, dates }) =>
      world.runs.some((r) => r.date === dates[0] && r.pattern_level !== null),
    );
    if (withPattern) {
      const pieces = paperPieces(withPattern.world, withPattern.dates[0] as string);
      expect(pieces.some((p) => p.kind === "pattern_result")).toBe(true);
      expect(pieces[0]?.kind === "pattern_result" || pieces[0]?.ours).toBe(true);
    }
    for (const { world, dates } of days) {
      const ourRuns = world.runs.filter(
        (r) => r.date === dates[0] && r.stable_id === world.player_stable_id,
      );
      const ourPieces = paperPieces(world, dates[0] as string).filter((p) =>
        p.kind.startsWith("our_"),
      );
      // A piece about us needs a moment that earned it.
      for (const p of ourPieces) {
        const run = ourRuns.find((r) => r.race_id === p.race_id);
        expect(run?.moment).toBeTruthy();
        expect(
          run?.moment?.tier === "career_day" ||
            run?.moment?.tier === "big_day" ||
            run?.moment?.reasons.includes("first_winner"),
        ).toBe(true);
      }
    }
  });

  it("is deterministic and reads nothing on a day without racing", () => {
    const { world, dates } = days[0] as { world: World; dates: string[] };
    expect(paperPieces(world, dates[0] as string)).toEqual(paperPieces(world, dates[0] as string));
    expect(paperPieces(start, start.current_date)).toEqual([]);
    expect(lengthsWords(0.5)).toBe("a neck");
    expect(lengthsWords(3.5)).toBe("3½ lengths");
    expect(lengthsWords(1)).toBe("1 length");
  });
});
