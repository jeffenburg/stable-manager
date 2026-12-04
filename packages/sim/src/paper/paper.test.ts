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

  it("writes up a shock winner and a beaten favourite from the starting prices", () => {
    const day = days.find(({ world, dates }) => {
      const runs = world.runs.filter((r) => r.date === dates[0] && r.pattern_level === null);
      return runs.length >= 6;
    });
    if (!day) throw new Error("no day with an ordinary race");
    const date = day.dates[0] as string;
    const race = day.world.runs.find((r) => r.date === date && r.pattern_level === null)
      ?.race_id as string;
    const inRace = day.world.runs.filter((r) => r.race_id === race);
    expect(inRace.length).toBeGreaterThanOrEqual(2);
    // Every run carries a price (the market at the off).
    for (const r of inRace) expect(r.sp).toBeGreaterThan(1);
    // The winner at 33/1, the runner-up the 6/4 favourite.
    const priced: World = {
      ...day.world,
      runs: day.world.runs.map((r) => {
        // Every other race priced flat, so this race's shock and favourite are the day's only ones.
        if (r.race_id !== race) return { ...r, sp: 9 };
        if (r.position === 1) return { ...r, sp: 34 };
        if (r.position === inRace.length) return { ...r, sp: 2.5 };
        return { ...r, sp: 9 };
      }),
    };
    const pieces = paperPieces(priced, date);
    const shock = pieces.find((p) => p.kind === "shock_result" && p.race_id === race);
    expect(shock, pieces.map((p) => `${p.kind}:${p.headline}`).join(" | ")).toBeDefined();
    expect(`${shock?.headline} ${shock?.body}`).toContain("33/1");
    const fav = pieces.find((p) => p.kind === "beaten_favourite" && p.race_id === race);
    expect(fav).toBeDefined();
    expect(`${fav?.headline} ${fav?.body}`).toContain("6/4");
    expect(fav?.horse_id).toBe(inRace.find((r) => r.position === inRace.length)?.horse_id);
    // Deterministic.
    expect(paperPieces(priced, date)).toEqual(pieces);
    // The 6/4 favourite finishing second is not a story.
    const second: World = {
      ...day.world,
      runs: day.world.runs.map((r) => ({
        ...r,
        sp: r.race_id === race && r.position === 2 ? 2.5 : 9,
      })),
    };
    expect(
      paperPieces(second, date).some((p) => p.kind === "beaten_favourite" && p.race_id === race),
    ).toBe(false);
  });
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
