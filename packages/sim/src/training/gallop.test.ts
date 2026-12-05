import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import { type Horse, RACE_EVENT, RaceLogSchema, type World } from "../schema";
import { GALLOP, gallopLots, watchGallop } from "./gallop";
import { applyTraining } from "./regimes";

const generated = startPlayerStable(generateWorld("42"));
const playerId = generated.player_stable_id as string;
const stable = generated.stables.find((s) => s.id === playerId);
const today = generated.current_date;

/** Five of the world's horses moved into our yard, with what they did this morning. */
function yard(
  work: Array<
    [kind: "work" | "strong_work" | "routine", gallop: "sprint" | "sustained" | "uphill" | null]
  >,
): {
  world: World;
  ids: string[];
} {
  const src = generated.horses
    .filter((h) => h.stable_id !== playerId && h.status === "in_training")
    .slice(0, work.length);
  const ours = src.map(
    (h, i): Horse => ({
      ...h,
      stable_id: playerId,
      owner_id: stable?.trainer_person ?? h.owner_id,
      state: {
        ...h.state,
        worked: { date: today, kind: work[i]?.[0] ?? "routine", gallop: work[i]?.[1] ?? null },
      },
    }),
  );
  return {
    world: {
      ...generated,
      horses: generated.horses.map((h) => ours.find((x) => x.id === h.id) ?? h),
    },
    ids: ours.map((h) => h.id).sort(),
  };
}

describe("viewing the gallops (DESIGN.md §6, 5 Dec 2026)", () => {
  it("the tick keeps what each of ours did this morning", () => {
    const { world } = yard([["work", "sustained"]]);
    const mine = world.horses.find((h) => h.stable_id === playerId) as Horse;
    const w = {
      ...world,
      horses: world.horses.map((h) =>
        h.id === mine.id
          ? {
              ...h,
              state: {
                ...h.state,
                regime: { kind: "work" as const, gallop: "uphill" as const },
                plan: { mode: "manual" as const, target_race_id: null },
                worked: undefined,
              },
            }
          : h,
      ),
    };
    const after = applyTraining(w, today, createRng("t"), new Set()).world;
    expect(after.horses.find((h) => h.id === mine.id)?.state.worked).toEqual({
      date: today,
      kind: "work",
      gallop: "uphill",
    });
  });

  it("groups the morning's work by level, two or three to a lot", () => {
    const { world, ids } = yard([
      ["work", "sustained"],
      ["work", "sprint"],
      ["work", "sustained"],
      ["strong_work", "uphill"],
      ["routine", null],
    ]);
    const lots = gallopLots(world);
    expect(lots).toHaveLength(1);
    expect(lots[0]?.pace).toBe("half_speed");
    expect(lots[0]?.horse_ids).toHaveLength(3);
    expect(lots[0]?.trip).toBe(GALLOP.trip.sustained);
    // Strong work alone has no lot; four go as two and two.
    const four = yard([
      ["strong_work", "uphill"],
      ["strong_work", "uphill"],
      ["strong_work", "sprint"],
      ["strong_work", "uphill"],
    ]);
    expect(gallopLots(four.world).map((l) => l.horse_ids.length)).toEqual([2, 2]);
    expect(gallopLots(four.world)[0]?.pace).toBe("gallop");
    expect(ids).toHaveLength(5);
  });

  it("watching shows class in how they go, sharpens the read, and brings the verdict once", () => {
    const { world } = yard([
      ["strong_work", "sustained"],
      ["strong_work", "sustained"],
      ["strong_work", "sustained"],
    ]);
    const lot = gallopLots(world)[0];
    if (!lot) throw new Error("no lot");
    const r = watchGallop(world, lot.id);
    if (!r) throw new Error("no gallop");
    expect(RaceLogSchema.safeParse(r.log).success).toBe(true);
    expect(r.lanes).toEqual(["Near side", "Middle", "Far side"]);
    const S = r.log.segments.length;
    // The best of them has the most left at the top; whoever is at work is the one finding it hard.
    const lastEnergy = r.log.runners.map((_, i) => r.log.energy[i * S + S - 1] ?? 0);
    const best = lastEnergy.indexOf(Math.max(...lastEnergy));
    expect(r.log.event.slice(best * S, (best + 1) * S).every((e) => e === RACE_EVENT.none)).toBe(
      true,
    );
    for (let i = 0; i < 3; i++) expect(new Set(r.log.slot.slice(i * S, (i + 1) * S)).size).toBe(1);
    expect(r.report).toMatch(/^Gallop over 7 furlongs up the gallop\./);
    expect(r.report).toContain("Near side: ");
    // Nothing but the read and the day: the work was done.
    for (const id of lot.horse_ids) {
      const before = world.horses.find((h) => h.id === id) as Horse;
      const after = r.world.horses.find((h) => h.id === id) as Horse;
      expect(after.state.fatigue).toBe(before.state.fatigue);
      expect(after.state.last_gallop).toBe(today);
      expect(after.perceived_attributes.speed.sd).toBeLessThanOrEqual(
        before.perceived_attributes.speed.sd,
      );
    }
    expect(r.world.messages.at(-1)?.kind).toBe("work_report");
    expect(watchGallop(world, lot.id)).toEqual(r);
    // Once: the lot is watched.
    expect(gallopLots(r.world)[0]?.watched).toBe(true);
    expect(watchGallop(r.world, lot.id)).toBeNull();
  });
});
