import { choosePlayerStable, generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { ageSex, flatMark, nextRun, typeCode } from "./horse";
import { sortHorses, YARD_SORTS } from "./yard-sort";

const world = generateWorld("42");
const player = choosePlayerStable(world);
const horses = world.horses.filter((h) => h.stable_id === player.id);
const ctx = { currentDate: world.current_date, ownerName: () => "Same Owner" };

describe("sortHorses", () => {
  it("keeps every horse under every sort", () => {
    for (const { key } of YARD_SORTS) {
      const sorted = sortHorses(horses, key, ctx);
      expect(sorted).toHaveLength(horses.length);
      expect(new Set(sorted.map((h) => h.id)).size).toBe(horses.length);
    }
  });

  it("orders fitness descending and marks descending with unraced last", () => {
    const byFitness = sortHorses(horses, "fitness", ctx).map((h) => h.state.fitness);
    expect(byFitness).toEqual([...byFitness].sort((a, b) => b - a));
    const byMark = sortHorses(horses, "mark", ctx).map(flatMark);
    const firstNull = byMark.indexOf(null);
    const marked = byMark.slice(0, firstNull === -1 ? undefined : firstNull) as number[];
    expect(marked).toEqual([...marked].sort((a, b) => b - a));
    if (firstNull !== -1) expect(byMark.slice(firstNull).every((m) => m === null)).toBe(true);
  });

  it("sorts by name when there is no next run to order by", () => {
    const names = sortHorses(horses, "next", ctx).map((h) => h.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("does not mutate the input", () => {
    const before = horses.map((h) => h.id);
    sortHorses(horses, "age", ctx);
    expect(horses.map((h) => h.id)).toEqual(before);
  });
});

describe("horse display helpers", () => {
  it("formats age and sex and the next-run column", () => {
    const h = horses[0];
    if (!h) throw new Error("fixture");
    expect(ageSex(h, world.current_date)).toMatch(/^\d{1,2} [cfghm]$/);
    expect(nextRun(h, { ...world, player_stable_id: player.id })).toEqual({
      kind: "none",
      text: "—",
    });
    expect(["SP", "SM", "M", "MD", "ST", "AW", "?"]).toContain(typeCode(h));
  });
});
