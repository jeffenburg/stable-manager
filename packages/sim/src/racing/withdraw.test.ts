import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { activeEntries, enterHorse, withdrawEntry } from "./entries";

describe("withdrawEntry", () => {
  const world = startPlayerStable(generateWorld("42"), 2);
  const mine = world.horses.filter((h) => h.stable_id === world.player_stable_id);

  function firstEntry() {
    for (const horse of mine) {
      for (const race of world.races) {
        const r = enterHorse(world, horse.id, race.id);
        if (r.ok) return r;
      }
    }
    throw new Error("nothing to enter");
  }

  it("takes a runner out at any time before the race is run, keeping the fee paid", () => {
    const entered = firstEntry();
    const balanceAfterEntry = entered.world.stables.find(
      (s) => s.id === world.player_stable_id,
    )?.balance;
    const out = withdrawEntry(entered.world, entered.entry.id);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const entry = out.world.entries.find((e) => e.id === entered.entry.id);
    expect(entry?.withdrawn_reason).toBe("withdrawn");
    expect(activeEntries(out.world, entered.entry.race_id)).toHaveLength(0);
    expect(out.world.stables.find((s) => s.id === world.player_stable_id)?.balance).toBe(
      balanceAfterEntry,
    );
    expect(withdrawEntry(out.world, entered.entry.id)).toMatchObject({ ok: false });
    expect(withdrawEntry(out.world, "entry_nope")).toMatchObject({ ok: false });
    expect(withdrawEntry(entered.world, entered.entry.id)).toEqual(out);
  });

  it("refuses once the race has been run", () => {
    const entered = firstEntry();
    const run = {
      ...entered.world,
      races: entered.world.races.map((r) =>
        r.id === entered.entry.race_id ? { ...r, status: "run" as const } : r,
      ),
    };
    expect(withdrawEntry(run, entered.entry.id)).toMatchObject({ ok: false });
  });
});
