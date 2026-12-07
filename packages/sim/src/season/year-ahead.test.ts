import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { World } from "../schema";
import { registerPlayer } from "../start/player";
import { targetOf } from "../training/target";
import { latestCalendarYear, rollSeason } from "./roll";
import {
  acceptYearAhead,
  YEAR_AHEAD_ACTION,
  YEAR_AHEAD_SUBJECT,
  yearAhead,
  yearAheadView,
} from "./year-ahead";

const registered = registerPlayer(startPlayerStable(generateWorld("42")), {
  name: "Test Trainer",
  stable_name: "Test Lodge",
  region: "newmarket",
  silks: {
    body: "plain",
    body_colour: "royal blue",
    body_colour_2: "white",
    sleeves: "plain",
    sleeve_colour: "royal blue",
    cap: "plain",
    cap_colour: "white",
  },
});
const rolled = rollSeason(registered);
const year = latestCalendarYear(rolled);
const day = `${year}-01-03`;
const playerId = rolled.player_stable_id as string;
// Three horses from an AI yard become ours, in training.
const taken = new Set(
  rolled.horses
    .filter((h) => h.stable_id !== playerId && h.status === "in_training")
    .slice(0, 3)
    .map((h) => h.id),
);
const world: World = {
  ...rolled,
  current_date: day,
  horses: rolled.horses.map((h) => (taken.has(h.id) ? { ...h, stable_id: playerId } : h)),
};

describe("the year ahead (7 Dec 2026)", () => {
  it("writes a short note once in January that opens the screen", () => {
    const y = yearAhead(world, day);
    const m = y.messages.at(-1);
    expect(m?.subject).toBe(YEAR_AHEAD_SUBJECT);
    expect(m?.body).toContain("The turf starts on");
    expect(m?.body.length).toBeLessThan(260);
    expect(m?.actions[0]).toBe(YEAR_AHEAD_ACTION);
    // Once a year, and not outside January.
    expect(yearAhead(y, `${year}-01-04`)).toBe(y);
    expect(yearAhead(world, `${year}-02-01`)).toBe(world);
    expect(yearAhead(world, day)).toEqual(y);
  });

  it("the screen lists the spring's meetings and a first race for each of ours", () => {
    const y = yearAhead(world, day);
    const view = yearAheadView(y, y.messages.at(-1)?.id ?? "");
    expect(view?.year).toBe(year);
    expect(view?.meetings.map((x) => x.name)).toContain("The Newmarket spring trials");
    expect(view?.horses).toHaveLength(3);
    expect(view?.open).toBe(view?.horses.filter((h) => h.suggested).length);
    expect(yearAheadView(y, "nope")).toBeNull();
  });

  it("Aim sets one horse's target; Aim them all the rest; the screen shows them aimed", () => {
    const y = yearAhead(world, day);
    const id = y.messages.at(-1)?.id ?? "";
    const view = yearAheadView(y, id);
    const withRace = view?.horses.filter((h) => h.suggested) ?? [];
    expect(withRace.length).toBeGreaterThan(0);
    const first = withRace[0];
    const one = acceptYearAhead(y, id, first?.horse_id);
    const h = one.horses.find((x) => x.id === first?.horse_id);
    expect(h && targetOf(h)).toBe(first?.suggested?.race_id);
    expect(yearAheadView(one, id)?.open).toBe(withRace.length - 1);
    const all = acceptYearAhead(one, id);
    expect(yearAheadView(all, id)?.open).toBe(0);
    expect(yearAheadView(all, id)?.horses.filter((x) => x.aimed)).toHaveLength(withRace.length);
    expect(acceptYearAhead(all, id)).toBe(all);
  });
});
