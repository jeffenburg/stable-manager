import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { Horse, Jockey, World } from "../schema";
import { registerPlayer } from "../start/player";
import { addDays } from "../time/date";
import {
  acceptChance,
  answerBookings,
  askJockey,
  likelihoodOf,
  officeBookings,
  riderOptions,
  standingOf,
} from "./booking";
import { enterHorse } from "./entries";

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
const playerId = base.player_stable_id as string;
const stable = base.stables.find((s) => s.id === playerId);

/** One of the world's horses moved into our yard and entered in a race it can run in. */
function entered(): { world: World; entryId: string; horse: Horse } {
  const fixtureDate = new Map(base.fixtures.map((f) => [f.id, f.date]));
  for (const h of base.horses.filter((x) => x.status === "in_training").slice(0, 200)) {
    const mine: Horse = {
      ...h,
      stable_id: playerId,
      owner_id: stable?.trainer_person ?? h.owner_id,
    };
    const w0: World = {
      ...base,
      horses: base.horses.map((x) => (x.id === h.id ? mine : x)),
      entries: base.entries.filter((e) => e.horse_id !== h.id),
    };
    for (const race of base.races) {
      const d = fixtureDate.get(race.fixture_id) ?? "";
      if (d < addDays(base.current_date, 7) || d > addDays(base.current_date, 20)) continue;
      const r = enterHorse(w0, h.id, race.id);
      if (r.ok) return { world: r.world, entryId: r.entry.id, horse: mine };
    }
  }
  throw new Error("nothing to enter");
}

describe("booking a jockey (DESIGN.md §7, brief 6.8 §3, 5 Dec 2026)", () => {
  const { world, entryId, horse } = entered();

  it("lists the riders who can do the weight, the assistant's pick first, each with a likelihood", () => {
    const options = riderOptions(world, entryId);
    expect(options.length).toBeGreaterThan(20);
    for (let i = 1; i < options.length; i++)
      expect(options[i - 1]?.score ?? 0).toBeGreaterThanOrEqual(options[i]?.score ?? 0);
    for (const o of options) expect(["Likely", "Maybe", "Unlikely"]).toContain(o.likelihood);
    expect(likelihoodOf(0.9)).toBe("Likely");
    expect(likelihoodOf(0.1)).toBe("Unlikely");
  });

  it("elite riders seldom say yes to a small yard; journeymen mostly do", () => {
    const entry = world.entries.find((e) => e.id === entryId);
    if (!entry) throw new Error("entry");
    const jockeys = world.people.filter((p): p is Jockey => p.role === "jockey");
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    const elite = mean(
      jockeys
        .filter((j) => standingOf(j) === "elite")
        .map((j) => acceptChance(world, entry, j).chance),
    );
    const journey = mean(
      jockeys
        .filter((j) => standingOf(j) === "journeyman")
        .map((j) => acceptChance(world, entry, j).chance),
    );
    expect(elite).toBeLessThan(journey);
    expect(journey).toBeGreaterThan(0.5);
  });

  it("asks, and the agent answers overnight: booked, or declined with a reason", () => {
    const pick = riderOptions(world, entryId).find((o) => o.likelihood === "Likely");
    if (!pick) throw new Error("no likely rider");
    const asked = askJockey(world, entryId, pick.jockey.id, world.current_date);
    expect(asked.entries.find((e) => e.id === entryId)?.booking?.jockey_id).toBe(pick.jockey.id);
    // Not answered the same day.
    expect(answerBookings(asked, world.current_date)).toBe(asked);
    const next = answerBookings(asked, addDays(world.current_date, 1));
    const after = next.entries.find((e) => e.id === entryId);
    expect(after?.booking).toBeUndefined();
    const m = next.messages.at(-1);
    expect(m?.kind).toBe("booking");
    if (after?.jockey_person) expect(m?.subject).toMatch(/rides/);
    else expect(after?.declined_by).toContain(pick.jockey.id);
    expect(answerBookings(asked, addDays(world.current_date, 1))).toEqual(next);
  });

  it("the office books someone if nobody is booked when declarations close", () => {
    const entry = world.entries.find((e) => e.id === entryId);
    const race = world.races.find((r) => r.id === entry?.race_id);
    if (!race) throw new Error("race");
    const closing: World = {
      ...world,
      races: world.races.map((r) => (r.id === race.id ? { ...r, status: "entries_closed" } : r)),
    };
    const w = officeBookings(closing, race.decs_close_at);
    expect(w.entries.find((e) => e.id === entryId)?.jockey_person).not.toBeNull();
    expect(w.messages.at(-1)?.subject).toMatch(new RegExp(`booked for ${horse.name}`));
  });
});
