import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { Horse, Staff, World } from "../schema";
import { addDays } from "../time/date";
import { CHANCES, suggestTarget, whereCanWin } from "./aftermath";
import { CHANCES_SUBJECT, chancesWeek } from "./chances-note";

const base = startPlayerStable(generateWorld("42"));
const playerId = base.player_stable_id as string;
const rated = base.horses
  .filter(
    (h) =>
      h.stable_id !== playerId &&
      h.status === "in_training" &&
      (h.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null) !== null,
  )
  .slice(0, 6);
const moved = new Set(rated.map((h) => h.id));
const world: World = {
  ...base,
  horses: base.horses.map((h) => (moved.has(h.id) ? { ...h, stable_id: playerId } : h)),
};
const ours = (w: World) => w.horses.filter((h) => moved.has(h.id));
/** A real assistant, borrowed from an AI yard, with good judgement. */
function withAssistant(w: World, advice: number): World {
  const a = w.people.find(
    (p): p is Staff => p.role === "staff" && p.attributes.staff_role === "assistant_trainer",
  );
  if (!a || a.attributes.staff_role !== "assistant_trainer") throw new Error("no assistant");
  const hired: Staff = {
    ...a,
    stable_id: playerId,
    morale: 80,
    attributes: { ...a.attributes, judgement: advice },
  };
  return { ...w, people: w.people.map((p) => (p.id === a.id ? hired : p)) };
}

describe("where can she win? (7 Dec 2026)", () => {
  it("names up to three different races, each with its angles, the same every time", () => {
    let any = 0;
    for (const h of ours(world)) {
      const cs = whereCanWin(world, h);
      expect(cs.length).toBeLessThanOrEqual(CHANCES.limit);
      expect(new Set(cs.map((c) => c.date)).size).toBe(cs.length);
      expect(new Set(cs.map((c) => `${c.race.track_id}/${c.race.distance_f}`)).size).toBe(
        cs.length,
      );
      for (const c of cs) {
        expect(c.angles.length).toBeGreaterThan(0);
        expect(["good", "fair", "long"]).toContain(c.chance);
      }
      expect(whereCanWin(world, h)).toEqual(cs);
      any += cs.length;
    }
    expect(any).toBeGreaterThan(0);
  });

  it("leaves the assistant's next-target pick as it was", () => {
    for (const h of ours(world)) {
      const pick = suggestTarget(world, h, world.current_date);
      if (pick)
        expect(pick.race.status === "scheduled" || pick.race.status === "entries_open").toBe(true);
    }
  });

  it("only a real assistant calls a horse well handicapped", () => {
    const said = (w: World) =>
      ours(w).some((h) =>
        whereCanWin(w, h).some((c) => c.angles.some((a) => a.startsWith("Well handicapped"))),
      );
    // Every horse made well in on the yard's figures: its official mark well under them.
    const wellIn = (w: World): World => ({
      ...w,
      horses: w.horses.map((h) =>
        moved.has(h.id)
          ? {
              ...h,
              state: {
                ...h.state,
                handicap_marks: h.state.handicap_marks.map((m) =>
                  m.code === "flat" && m.mark !== null
                    ? { ...m, mark: Math.max(20, m.mark - 15) }
                    : m,
                ),
              },
            }
          : h,
      ),
    });
    expect(said(wellIn(world))).toBe(false);
    expect(said(wellIn(withAssistant(world, 85)))).toBe(true);
  });

  it("says when a mark has come down below the one it last won off", () => {
    const h = ours(world)[0] as Horse;
    const flat = h.state.handicap_marks.find((m) => m.code === "flat");
    if (!flat?.mark) throw new Error("no mark");
    const won = {
      ...h,
      state: {
        ...h.state,
        handicap_marks: h.state.handicap_marks.map((m) =>
          m.code === "flat"
            ? {
                ...m,
                history: [
                  ...m.history,
                  {
                    date: "2025-08-01",
                    from: (flat.mark as number) + 6,
                    to: (flat.mark as number) + 9,
                    race_id: null,
                    reason: "won" as const,
                  },
                ],
              }
            : m,
        ),
      },
    };
    const w = { ...world, horses: world.horses.map((x) => (x.id === h.id ? won : x)) };
    const angles = whereCanWin(w, won).flatMap((c) => c.angles);
    if (whereCanWin(w, won).some((c) => c.race.race_type === "handicap"))
      expect(angles.some((a) => a.includes(`won off ${(flat.mark as number) + 6}`))).toBe(true);
  });
});

describe("the Monday chances note (7 Dec 2026)", () => {
  // The horses have not run in the record: idle for the note's purposes. A Monday after the start.
  const monday = addDays(world.current_date, 7);
  const w: World = { ...world, current_date: monday };

  it("names at most two idle horses, one race each, on a Monday, one note at a time", () => {
    const first = chancesWeek(w, monday);
    const note = first.messages.at(-1);
    expect(note?.subject).toBe(CHANCES_SUBJECT);
    const lines = (note?.body ?? "").split("\n\n").filter((l) => /^[^:]+: the /.test(l));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(CHANCES.noteHorses);
    expect(chancesWeek(w, addDays(monday, 1))).toBe(w);
    const next = chancesWeek({ ...first, current_date: addDays(monday, 7) }, addDays(monday, 7));
    expect(next.messages.filter((m) => m.subject === CHANCES_SUBJECT)).toHaveLength(1);
  });

  it("leaves out a horse with a target or an entry", () => {
    const aimed: World = {
      ...w,
      horses: w.horses.map((h) =>
        moved.has(h.id)
          ? {
              ...h,
              state: { ...h.state, plan: { mode: "assistant", target_race_id: "race_00001" } },
            }
          : h,
      ),
    };
    expect(chancesWeek(aimed, monday)).toBe(aimed);
  });
});

describe("where can she win when she is hurt or unfit (7 Dec 2026)", () => {
  const knock = {
    type: "knock" as const,
    name: "a kick in the paddock",
    severity: 1,
    started: world.current_date,
    days_out: 11,
    recurrence_risk: 0.1,
    permanent_effects: {},
  };
  /** Every horse of ours with this status and state: its chances, and the day it could be ready. */
  const each = (patch: Partial<Horse>, state: Partial<Horse["state"]>, readyIn: number) =>
    ours(world).map((h) => {
      const x: Horse = { ...h, ...patch, state: { ...h.state, ...state } };
      const w: World = { ...world, horses: world.horses.map((y) => (y.id === h.id ? x : y)) };
      return {
        dates: whereCanWin(w, x).map((c) => c.date),
        ready: addDays(world.current_date, readyIn),
      };
    });

  it("an injured horse gets races from when it is sound and fit, not 'not fit to run'", () => {
    // 11 days to heal, then the work from 40 to the yard's target of 85 (about 53 days).
    const rows = each({ status: "injured" }, { injuries: [knock], fitness: 40 }, 11 + 53);
    expect(rows.some((r) => r.dates.length > 0)).toBe(true);
    for (const r of rows) for (const d of r.dates) expect(d >= r.ready).toBe(true);
  });

  it("an unfit horse's chances start when it could be fit; a fit one's as before", () => {
    const unfit = each({}, { fitness: 45 }, 46);
    expect(unfit.some((r) => r.dates.length > 0)).toBe(true);
    for (const r of unfit) for (const d of r.dates) expect(d >= r.ready).toBe(true);
    const fit = each({}, { fitness: 90 }, 6);
    expect(fit.some((r) => r.dates.some((d) => d < addDays(world.current_date, 30)))).toBe(true);
  });
});
