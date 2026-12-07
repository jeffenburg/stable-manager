import {
  choosePlayerStable,
  generateWorld,
  type Horse,
  regimeIndex,
  setRegime,
  tickDay,
  type World,
} from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  COLUMNS,
  DEFAULT_SORT,
  formFigures,
  lastRunWords,
  nextSort,
  OWN_KEEP_PER_DAY,
  sortYard,
  splitTurnedOut,
  YARD_VIEWS,
  type YardContext,
} from "./yard-views";

const generated = generateWorld("42");
const player = choosePlayerStable(generated);
const world: World = { ...generated, player_stable_id: player.id };
const horses = world.horses.filter((h) => h.stable_id === player.id);
const ctx: YardContext = {
  world,
  ownerName: (h) => h.owner_id,
  feePerDay: 58,
  trainerPerson: player.trainer_person,
  earnings: new Map(),
  regimes: regimeIndex(world, world.current_date),
};

describe("yard views", () => {
  it("splits the turned-out horses into their own list, keeping the order (7 Dec 2026)", () => {
    const first = horses[0];
    if (!first) throw new Error("no horse");
    const w = setRegime(world, first.id, { kind: "turned_out", gallop: null });
    const c = { ...ctx, world: w, regimes: regimeIndex(w, w.current_date) };
    const mine = w.horses.filter((h) => h.stable_id === player.id);
    const { here, away } = splitTurnedOut(mine, c);
    expect(away.map((h) => h.id)).toEqual([first.id]);
    expect(here.length + away.length).toBe(mine.length);
    expect(here.map((h) => h.id)).toEqual(mine.filter((h) => h.id !== first.id).map((h) => h.id));
  });

  it("renders a cell for every column of every view without throwing", () => {
    for (const { key } of YARD_VIEWS) {
      for (const column of COLUMNS[key]) {
        for (const h of horses) {
          const cell = column.cell(h, ctx);
          expect(typeof cell.text).toBe("string");
        }
      }
    }
  });

  it("keeps every horse under every sort, nulls last, and reverses on a second tap", () => {
    for (const { key } of YARD_VIEWS) {
      const sorted = sortYard(horses, key, DEFAULT_SORT[key], ctx);
      expect(new Set(sorted.map((h) => h.id)).size).toBe(horses.length);
      const column = COLUMNS[key][0];
      if (!column) throw new Error("column");
      const first = nextSort(DEFAULT_SORT[key], column);
      const flipped = nextSort(first, column);
      expect(flipped.dir).not.toBe(first.dir);
      const asc = sortYard(horses, key, { key: column.key, dir: "asc" }, ctx);
      const desc = sortYard(horses, key, { key: column.key, dir: "desc" }, ctx);
      const values = (list: readonly Horse[]) =>
        list.map((h) => column.sortValue(h, ctx)).filter((v) => v !== null);
      expect(values(asc)).toEqual([...values(desc)].reverse());
    }
  });

  it("sorts the attributes view by perceived speed and shows ? for a wide band", () => {
    const sorted = sortYard(horses, "attributes", DEFAULT_SORT.attributes, ctx);
    const speeds = sorted.map((h) => h.perceived_attributes.speed.mean);
    expect(speeds).toEqual([...speeds].sort((a, b) => b - a));
    const wide = {
      ...horses[0],
      perceived_attributes: { ...horses[0]?.perceived_attributes, speed: { mean: 70, sd: 14 } },
    } as (typeof horses)[number];
    expect(COLUMNS.attributes[0]?.cell(wide, ctx).text).toBe("?");
  });

  it("shows the player's own horse as theirs on the owners view: You, its keep, Yours", () => {
    const base = horses[0];
    if (!base) throw new Error("no horse");
    const own = { ...base, owner_id: player.trainer_person, status: "in_training" } as Horse;
    const cell = (key: string, h: Horse) =>
      COLUMNS.owners.find((c) => c.key === key)?.cell(h, ctx).text;
    expect(cell("owner", own)).toBe("You");
    expect(cell("fee", own)).toBe(`−£${Math.round(OWN_KEEP_PER_DAY)}`);
    expect(cell("mood", own)).toBe("Yours");
    expect(cell("mood", { ...own, status: "for_sale" } as Horse)).toBe("For sale");
    // An owner's horse is unchanged: the fee in, the owner's mood.
    const theirs = { ...base, owner_id: "someone_else" } as Horse;
    expect(cell("fee", theirs)).toBe("£58");
    expect(["Happy", "Fine", "Unhappy"]).toContain(cell("mood", theirs));
  });

  it("writes last-run words and form figures once a horse has run", () => {
    let w = world;
    for (let i = 0; i < 12 && w.runs.length === 0; i++) w = tickDay(w).world;
    const run = w.runs[0];
    const horse = w.horses.find((h) => h.id === run?.horse_id);
    if (!run || !horse) throw new Error("no run");
    expect(lastRunWords(w, horse)).toMatch(/^(Won|\d+(st|nd|rd|th)) \w+ \d/);
    expect(formFigures(w, horse)).toMatch(/^\d*$/);
    expect(lastRunWords(world, horse)).toBe("—");
  });
});
