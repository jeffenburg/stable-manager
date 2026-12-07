import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Race, SilksSpec, World } from "../schema";
import { tickDay } from "../tick/day";
import { simulateRace } from "./engine";
import { syntheticField } from "./field";
import {
  follow,
  followedDeclared,
  followedRan,
  followingRows,
  followOffers,
  isFollowed,
  setFollowNote,
  unfollow,
} from "./following";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const playerStable = generated.stables[0];
if (!playerStable) throw new Error("no stables");
const start: World = {
  ...generated,
  player_stable_id: playerStable.id,
  player: {
    name: "Test",
    stable_name: playerStable.name,
    region: "newmarket",
    silks: (generated.people.find((p) => p.role === "owner") as { silks: SilksSpec }).silks,
    start: null,
    months_past_limit: 0,
    game_over_on: null,
    following: [],
    offers: [],
    sale_shortlist: [],
    sale_brief: null,
    sale_inspected: [],
    reviews: [],
    tier: "licensed",
    vacancy: null,
    applicants: [],
    poach: null,
    renewal: null,
    race_orders: [],
    following_jockeys: [],
  },
};
const rival = start.horses.find((h) => h.stable_id && h.stable_id !== playerStable.id);
if (!rival) throw new Error("no rival");

describe("following", () => {
  it("follows, notes and unfollows on the player's registration, and leaves a world with no player alone", () => {
    const w1 = follow(start, rival.id, start.current_date, "", "beat us by 8L at Kempton");
    expect(isFollowed(w1, rival.id)).toBe(true);
    expect(w1.player?.following[0]?.reason).toBe("beat us by 8L at Kempton");
    const w2 = setFollowNote(w1, rival.id, "looked a machine");
    expect(w2.player?.following[0]?.note).toBe("looked a machine");
    // Following again keeps the date and the note.
    const w3 = follow(w2, rival.id, "2027-01-01");
    expect(w3.player?.following).toHaveLength(1);
    expect(w3.player?.following[0]?.since).toBe(start.current_date);
    expect(w3.player?.following[0]?.note).toBe("looked a machine");
    expect(isFollowed(unfollow(w3, rival.id), rival.id)).toBe(false);
    const noPlayer: World = { ...start, player: null };
    expect(follow(noPlayer, rival.id, start.current_date)).toBe(noPlayer);
    expect(followingRows(noPlayer)).toEqual([]);
  });

  it("offers the one that thrashed us after a race we ran in, with the reason written", () => {
    const race = start.races.find((r) => r.race_type === "handicap") as Race;
    const base = syntheticField(start, race, createRng("off"), {
      size: 8,
      going: 4,
      tripWindow: 6,
    });
    if (!base) throw new Error("field");
    // Put one of ours in the field so the race counts as ours.
    const ours = start.horses.find(
      (h) => h.stable_id === playerStable.id && h.status === "in_training",
    );
    if (!ours) throw new Error("ours");
    // The field without any other horse of ours, so the weak one is our only runner.
    const stableOfHorse = new Map(start.horses.map((h) => [h.id, h.stable_id]));
    const rivals = base.runners
      .filter((r) => stableOfHorse.get(r.horse_id) !== playerStable.id)
      .map((r, i) => ({ ...r, number: i + 1, draw: i + 1 }));
    const runners = rivals.map((r, i) =>
      i === rivals.length - 1
        ? {
            ...r,
            horse_id: ours.id,
            true_attributes: {
              ...r.true_attributes,
              speed: 20,
              stamina: 20,
              acceleration: 20,
              cruising: 20,
            },
          }
        : r,
    );
    const log = simulateRace({ ...base, runners }, "off");
    const offers = followOffers(start, race, log, "Kempton");
    // A horse with ability 20 trails the field by lengths, so the winner at least is offered.
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((o) => o.horse_id !== ours.id)).toBe(true);
    expect(offers[0]?.reason).toMatch(/beat us by [\d.]+L at Kempton|won by [\d.]+L at Kempton/);
    // Nothing offered for a race without one of ours, and nothing for a horse already followed.
    const stableOf = new Map(start.horses.map((h) => [h.id, h.stable_id]));
    const noOurs = {
      ...base,
      runners: base.runners
        .filter((r) => stableOf.get(r.horse_id) !== playerStable.id)
        .map((r, i) => ({ ...r, number: i + 1, draw: i + 1 })),
    };
    expect(followOffers(start, race, simulateRace(noOurs, "off"), "Kempton")).toEqual([]);
    const followed = follow(start, offers[0]?.horse_id as string, start.current_date);
    expect(
      followOffers(followed, race, log, "Kempton").some((o) => o.horse_id === offers[0]?.horse_id),
    ).toBe(false);
  });

  it("lists followed horses with the one about to run first, and the office writes when one is declared and when it runs", () => {
    let w = follow(start, rival.id, start.current_date, "one to watch");
    // Tick until the rival has run or a fortnight has passed.
    let declaredNote = false;
    let ranNote = false;
    for (let i = 0; i < 40 && !ranNote; i++) {
      w = tickDay(w).world;
      const mine = w.messages.filter((m) => m.kind === "following" && m.horse_id === rival.id);
      declaredNote ||= mine.some((m) => m.subject.includes("runs"));
      ranNote ||= mine.some((m) => /won|\d(st|nd|rd|th) at/.test(m.subject));
    }
    const rows = followingRows(w);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.horse.id).toBe(rival.id);
    expect(rows[0]?.follow.note).toBe("one to watch");
    expect(typeof rows[0]?.trainer).toBe("string");
    if (ranNote) {
      expect(declaredNote).toBe(true);
      expect(rows[0]?.lastRun).not.toBeNull();
    }
    // The helpers themselves, directly: a declared race with the followed horse in it writes once.
    const race = w.races.find((r) =>
      w.entries.some((e) => e.race_id === r.id && e.horse_id === rival.id && e.declared),
    );
    if (race) {
      const before = w.messages.length;
      const after = followedDeclared(w, race.id, w.current_date);
      expect(after.messages.length).toBe(before + 1);
      expect(
        followedDeclared({ ...w, player: null }, race.id, w.current_date).messages.length,
      ).toBe(before);
    }
    const run = w.runs.find((r) => r.horse_id === rival.id);
    if (run) {
      const r = w.races.find((x) => x.id === run.race_id) as Race;
      const msgs = followedRan(
        w,
        r,
        w.runs.filter((x) => x.race_id === r.id),
        "Kempton",
        w.current_date,
      );
      expect(msgs).toHaveLength(1);
      expect(msgs[0]?.body).toContain(rival.name);
    }
  });

  it("is deterministic: the same follow twice gives the same world", () => {
    const a = follow(start, rival.id, start.current_date, "n", "r");
    const b = follow(start, rival.id, start.current_date, "n", "r");
    expect(a).toEqual(b);
  });
});
