import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { Horse, World } from "../schema";
import { isWinter, turfEndDate } from "../season/turf";
import {
  backFromTheWinter,
  PADDOCK_SUBJECT,
  paddockWeek,
  TURN_OUT_ACTION,
  turnOutForWinter,
  winterPlans,
} from "../season/winter";
import { registerPlayer } from "../start/player";
import { addDays } from "../time/date";
import {
  chooseRegime,
  planOf,
  REGIMES,
  regimeIndex,
  setPlanMode,
  setRegime,
  TURN_OUT,
  winterHoliday,
} from "./regimes";

const base = registerPlayer(startPlayerStable(generateWorld("42")), {
  name: "Mark Knight",
  stable_name: "Knight Lodge",
  region: "newmarket",
  silks: {
    body: "sash",
    body_colour: "royal blue",
    body_colour_2: "white",
    sleeves: "plain",
    sleeve_colour: "royal blue",
    cap: "plain",
    cap_colour: "white",
  },
});
const year = Number(base.current_date.slice(0, 4));
const end = turfEndDate(base, year) as string;

/** A horse the yard reads as a turf horse, idle and fresh. */
function turfHorse(h: Horse): Horse {
  const p = h.perceived_attributes;
  return {
    ...h,
    status: "in_training",
    perceived_attributes: {
      ...p,
      surface_pref: {
        ...p.surface_pref,
        turf: { ...p.surface_pref.turf, mean: 0.8 },
        aw: { ...p.surface_pref.aw, mean: 0.5 },
      },
    },
    state: { ...h.state, fitness: 70, fatigue: 10, freshness: 80, plan: undefined },
  };
}

describe("the winter holiday (DESIGN.md §6 'Turned out', 5 Dec 2026)", () => {
  it("the winter runs from the day after the last turf meeting to 31 January", () => {
    expect(isWinter(base, end)).toBe(false);
    expect(isWinter(base, addDays(end, 1))).toBe(true);
    expect(isWinter(base, `${year}-12-25`)).toBe(true);
    expect(isWinter(base, `${year}-01-31`)).toBe(true);
    expect(isWinter(base, `${year}-02-01`)).toBe(false);
    expect(isWinter(base, `${year}-07-01`)).toBe(false);
  });

  it("turns out a turf horse with nothing coming, not in summer, not at an all-weather yard", () => {
    const src = base.horses.find(
      (h) => h.stable_id !== null && h.status === "in_training",
    ) as Horse;
    const horse = turfHorse(src);
    const w: World = { ...base, horses: base.horses.map((h) => (h.id === horse.id ? horse : h)) };
    const date = `${year}-12-10`;
    const index = {
      ...regimeIndex(w, date),
      lastRun: new Map<string, string>(),
      runningSoon: new Set<string>(),
      targets: new Map(),
    };
    const yard = index.yards.get(horse.stable_id as string);
    expect(winterHoliday(horse, yard)).toBe(true);
    expect(chooseRegime(horse, yard, index, date)).toEqual({
      regime: { kind: "turned_out", gallop: null },
      reason: "wintering",
    });
    // Not in the summer; not with a run coming; not at an all-weather yard.
    expect(chooseRegime(horse, yard, { ...index, winter: false }, date).regime.kind).not.toBe(
      "turned_out",
    );
    expect(
      chooseRegime(horse, yard, { ...index, runningSoon: new Set([horse.id]) }, date).regime.kind,
    ).not.toBe("turned_out");
    const aw = yard ? { ...yard, personality: "all_weather_specialist" as const } : undefined;
    expect(winterHoliday(horse, aw)).toBe(false);
    // An all-weather type of moderate ability stays in.
    const p = horse.perceived_attributes.surface_pref;
    const awType: Horse = {
      ...horse,
      perceived_attributes: {
        ...horse.perceived_attributes,
        surface_pref: { ...p, turf: { ...p.turf, mean: 0.5 }, aw: { ...p.aw, mean: 0.7 } },
      },
    };
    expect(winterHoliday(awType, yard)).toBe(false);
  });

  it("is a holiday: fitness falls, freshness and fatigue recover fastest of all", () => {
    const to = REGIMES.turned_out;
    expect(to.ceiling).toBeLessThan(REGIMES.box_rest.ceiling);
    expect(to.recoveryMult).toBeGreaterThan(REGIMES.box_rest.recoveryMult);
    expect(to.freshnessPerDay).toBeGreaterThan(REGIMES.box_rest.freshnessPerDay);
    expect(to.work).toBe(false);
    expect(TURN_OUT.rested).toBe(85);
  });

  it("the stand-in writes the winter plans on the review day", () => {
    const playerId = base.player_stable_id as string;
    const src = base.horses.filter((h) => h.stable_id !== playerId && h.status === "in_training");
    const a = { ...turfHorse(src[0] as Horse), stable_id: playerId };
    const b = { ...turfHorse(src[1] as Horse), stable_id: playerId };
    const day = addDays(end, 1);
    let w: World = {
      ...base,
      horses: base.horses.map((h) => (h.id === a.id ? a : h.id === b.id ? b : h)),
    };
    expect(winterPlans(w, day)).toBe(w);
    const review = { date: day } as NonNullable<World["player"]>["reviews"][number];
    w = { ...w, player: w.player ? { ...w.player, reviews: [review] } : null };
    const m = winterPlans(w, day).messages.at(-1);
    expect(m?.subject).toBe("Winter plans");
    expect(m?.body).toContain(a.name);
    expect(m?.body).toMatch(/turning .* out for the winter/);
  });
});

describe("turning the trainer's own out, and the February reminder (7 Dec 2026)", () => {
  const playerId = base.player_stable_id as string;
  const src = base.horses.filter((h) => h.stable_id !== playerId && h.status === "in_training");
  const mine = { ...turfHorse(src[2] as Horse), stable_id: playerId };
  const day = addDays(end, 1);
  const review = { date: day } as NonNullable<World["player"]>["reviews"][number];
  const start: World = setRegime(
    {
      ...base,
      current_date: day,
      horses: base.horses.map((h) => (h.id === mine.id ? mine : h)),
      player: base.player ? { ...base.player, reviews: [review] } : null,
    },
    mine.id,
    { kind: "routine", gallop: null },
  );

  it("the winter plans offer to turn out a horse in the trainer's hands, and the button does it", () => {
    const planned = winterPlans(start, day);
    const m = planned.messages.at(-1);
    expect(m?.actions).toContain(TURN_OUT_ACTION);
    expect(m?.body).toContain(mine.name);
    const out = turnOutForWinter(planned, m?.id ?? "");
    const h = out.horses.find((x) => x.id === mine.id);
    expect(h?.state.regime?.kind).toBe("turned_out");
    expect(planOf(h as Horse).mode).toBe("manual");
    const after = out.messages.find((x) => x.id === m?.id);
    expect(after?.actions).not.toContain(TURN_OUT_ACTION);
    expect(after?.body).toContain(`Turned out: ${mine.name}`);
    // A second press changes nothing.
    expect(turnOutForWinter(out, m?.id ?? "")).toBe(out);
  });

  it("on 1 February the yard names the trainer's own still out with nothing in view", () => {
    const out = setRegime(start, mine.id, { kind: "turned_out", gallop: null });
    const feb = `${year + 1}-02-01`;
    expect(backFromTheWinter(out, `${year + 1}-01-31`)).toBe(out);
    const m = backFromTheWinter(out, feb).messages.at(-1);
    expect(m?.subject).toBe("Back from the paddock?");
    expect(m?.body).toContain(mine.name);
    // Not one in the assistant's hands: the assistant brings those in itself.
    expect(backFromTheWinter(setPlanMode(out, mine.id, "assistant"), feb)).toEqual(
      setPlanMode(out, mine.id, "assistant"),
    );
  });
});

describe("the Monday paddock note (7 Dec 2026)", () => {
  const playerId = base.player_stable_id as string;
  const src = base.horses.filter((h) => h.stable_id !== playerId && h.status === "in_training");
  const a = { ...turfHorse(src[3] as Horse), stable_id: playerId };
  const b = { ...turfHorse(src[4] as Horse), stable_id: playerId };
  const monday = "2026-12-07";
  const w0: World = {
    ...base,
    current_date: monday,
    horses: base.horses.map((h) => (h.id === a.id ? a : h.id === b.id ? b : h)),
  };

  it("lists the horses out in the paddock on a Monday, one note at a time", () => {
    // A summer Monday: nobody is out.
    const summer = { ...w0, current_date: "2026-07-06" };
    expect(paddockWeek(summer, "2026-07-06")).toBe(summer);
    const out = setPlanMode(
      setRegime(w0, a.id, { kind: "turned_out", gallop: null }),
      b.id,
      "assistant",
    );
    const outB = setRegime(out, b.id, { kind: "turned_out", gallop: null });
    const both = setPlanMode(outB, b.id, "assistant");
    expect(paddockWeek(both, "2026-12-08")).toBe(both);
    const first = paddockWeek(both, monday);
    const note = first.messages.at(-1);
    expect(note?.subject).toBe(PADDOCK_SUBJECT);
    expect(note?.body).toContain(`${a.name}: `);
    expect(note?.body).toMatch(/in your hands/i);
    expect(note?.body).toMatch(/back in work in February/i);
    // Next Monday's replaces it.
    const next = paddockWeek({ ...first, current_date: "2026-12-14" }, "2026-12-14");
    expect(next.messages.filter((m) => m.subject === PADDOCK_SUBJECT)).toHaveLength(1);
  });
});
