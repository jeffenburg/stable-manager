import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import type { World } from "../schema";
import { tickDay } from "../tick/day";
import { addDays } from "../time/date";
import { paperPieces } from "./paper";
import { PREVIEW, previewPieces } from "./preview";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };

describe("the paper's build-up to a named meeting", () => {
  // The first named meeting with a few days' run-in: find it, tick to the end of its window.
  const named = start.fixtures
    .filter((f) => f.meeting_name && f.date > addDays(start.current_date, PREVIEW.windowDays + 2))
    .sort((a, b) => a.date.localeCompare(b.date));
  const candidate = named[0];
  if (!candidate) throw new Error("no named meeting");
  // The meeting's true first day, not merely the first of its days far enough ahead.
  const first = start.fixtures
    .filter((f) => f.meeting_name === candidate.meeting_name)
    .sort((a, b) => a.date.localeCompare(b.date))[0] as typeof candidate;
  const windowStart = addDays(first.date, -PREVIEW.windowDays);
  const worlds = new Map<string, World>();
  let w = start;
  while (w.current_date < first.date) {
    w = tickDay(w).world;
    worlds.set(w.current_date, w);
  }

  it("prints once, on the first racing day of the week before, naming the meeting and its big races", () => {
    const printed: string[] = [];
    for (const [date, world] of worlds) {
      const pieces = previewPieces(world, date);
      const mine = pieces.filter((p) => p.id.startsWith(`${first.meeting_name}:`));
      if (mine.length > 0) printed.push(date);
      for (const p of mine) {
        expect(p.body.toLowerCase()).toContain((first.meeting_name as string).toLowerCase());
        expect(p.kicker.startsWith("Next week")).toBe(true);
        expect(p.race_id).toBeTruthy();
        // The preview is in the paper's pieces too, near the top.
        const inPaper = paperPieces(world, date);
        expect(inPaper.some((x) => x.id === p.id)).toBe(true);
      }
    }
    expect(printed.length).toBe(1);
    const day = printed[0] as string;
    expect(day >= windowStart && day < first.date).toBe(true);
    const before = worlds.get(addDays(windowStart, -1));
    if (before) expect(previewPieces(before, before.current_date)).toEqual([]);
  });

  it("is deterministic", () => {
    const [date, world] = [...worlds.entries()].find(([d]) => d >= windowStart) as [string, World];
    expect(previewPieces(world, date)).toEqual(previewPieces(world, date));
  });
});
