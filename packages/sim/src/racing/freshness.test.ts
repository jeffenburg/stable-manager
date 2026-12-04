import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Horse, World } from "../schema";
import { applyTraining, setRegime, TRAINING } from "../training/regimes";
import { effectiveRating, RATING } from "./rating";
import { freshnessCostOf, RESULT } from "./results";

const generated = generateWorld("42", { horses: 300, stables: 10 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };
const mine = start.horses.find(
  (h) => h.stable_id === playerId && h.status === "in_training",
) as Horse;
const course = start.tracks[0]?.courses[0];
if (!course) throw new Error("course");

const withFreshness = (h: Horse, freshness: number): Horse => ({
  ...h,
  state: { ...h.state, freshness },
});

describe("freshness bites", () => {
  it("a stale horse runs below itself, a fresh one does not", () => {
    const at = (f: number) =>
      effectiveRating(
        {
          true_attributes: mine.true_attributes,
          state: withFreshness(mine, f).state,
          weight_lb: 126,
        },
        course,
        4,
        8,
        0,
      );
    expect(at(80).rating).toBeCloseTo(at(50).rating, 6);
    expect(at(50).rating - at(30).rating).toBeCloseTo(20 / RATING.freshnessPerLb, 6);
    expect(at(30).freshness_lb).toBeCloseTo(-4, 6);
  });

  it("a run's cost follows how hard the race was", () => {
    expect(freshnessCostOf(20)).toBeCloseTo(RESULT.freshnessBase + 5, 6);
    expect(freshnessCostOf(44)).toBeGreaterThan(freshnessCostOf(20));
  });

  it("the head lad writes once, the morning a horse falls below the line", () => {
    const edge = TRAINING.staleBelow + 0.3;
    const w0: World = {
      ...start,
      horses: start.horses.map((h) => (h.id === mine.id ? withFreshness(h, edge) : h)),
    };
    const w = setRegime(w0, mine.id, { kind: "strong_work", gallop: "sustained" });
    const day = applyTraining(w, w.current_date, createRng("x"), new Set());
    const notes = day.world.messages.filter(
      (m) => m.kind === "yard_note" && m.horse_id === mine.id,
    );
    expect(notes).toHaveLength(1);
    expect(notes[0]?.subject).toContain("stale");
    const again = applyTraining(day.world, day.world.current_date, createRng("y"), new Set());
    expect(again.world.messages.filter((m) => m.kind === "yard_note")).toHaveLength(1);
  });
});
