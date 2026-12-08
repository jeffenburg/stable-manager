import { describe, expect, it } from "vitest";
import { overallAbility, ratingFromAbility } from "./generate/ability";
import { legacyValueFromAbility } from "./generate/horse";
import { startPlayerStable } from "./generate/player";
import { generateWorld } from "./generate/world";
import { nextMessageId } from "./racing/messages";
import type { Injury, Message, World } from "./schema";
import { PADDOCK_SUBJECT } from "./season/winter";
import { racingAge } from "./time/date";
import { PADDOCK_DIAGNOSES } from "./training/regimes";
import { RATING_SCALE, rescaleMark, upgradeWorld } from "./upgrade";

const world = generateWorld("42", { horses: 600, stables: 20 });

/** The same world as an older save would hold it: old marks, old values, no scale. */
function asOldSave(w: World): World {
  const { rating_scale: _scale, ...rest } = w;
  return {
    ...rest,
    horses: w.horses.map((h) => {
      const a = overallAbility(h.true_attributes);
      return {
        ...h,
        value: Math.round(legacyValueFromAbility(a, racingAge(h.dob, w.current_date)) / 100) * 100,
        state: {
          ...h.state,
          handicap_marks: h.state.handicap_marks.map((m) => ({
            ...m,
            mark: m.mark === null ? null : Math.round(0.9 * a + 25),
          })),
        },
      };
    }),
  };
}

describe("upgrading an older save's economy", () => {
  it("clears the AI yards' debts and prices their fees from their costs, leaving the player alone", () => {
    const player = world.stables[0];
    if (!player) throw new Error("stable");
    const { economy_version: _e, ...rest } = world;
    const old: World = {
      ...rest,
      player_stable_id: player.id,
      stables: world.stables.map((s) => ({ ...s, balance: -50_000, fee_per_day: 40 })),
    };
    const up = upgradeWorld(old);
    expect(up.economy_version).toBe(2);
    expect(up.stables.find((s) => s.id === player.id)?.balance).toBe(-50_000);
    for (const s of up.stables) {
      if (s.id === player.id) continue;
      expect(s.balance).toBe(0);
      expect(s.fee_per_day).toBeGreaterThanOrEqual(30);
    }
    expect(upgradeWorld(up)).toBe(up);
  });
});

describe("upgrading an older save", () => {
  it("leaves marks of 70 and below alone and stretches the top", () => {
    expect(rescaleMark(55)).toBe(55);
    expect(rescaleMark(70)).toBe(70);
    expect(rescaleMark(88)).toBeGreaterThan(90);
    expect(rescaleMark(97)).toBeGreaterThan(115);
    for (let m = 40; m <= 100; m++)
      expect(rescaleMark(m + 1)).toBeGreaterThanOrEqual(rescaleMark(m));
  });

  it("puts an old save's marks and values on the current scale, once", () => {
    const old = asOldSave(world);
    expect(old.rating_scale).toBeUndefined();
    const up = upgradeWorld(old);
    expect(up.rating_scale).toBe(RATING_SCALE);
    for (const [i, h] of up.horses.entries()) {
      const before = old.horses[i];
      if (!before) continue;
      const a = overallAbility(h.true_attributes);
      const mark = h.state.handicap_marks[0]?.mark ?? null;
      // Old marks were rounded; at the steep top a rounding is worth up to two pounds.
      if (mark !== null) expect(Math.abs(mark - ratingFromAbility(a))).toBeLessThanOrEqual(2.5);
      expect(h.value).toBeGreaterThanOrEqual(before.value);
    }
    // Idempotent, and a world already on the scale is returned as it is.
    expect(upgradeWorld(up)).toBe(up);
    expect(upgradeWorld(world)).toBe(world);
  });
});

describe("the paddock injury correction (7 Dec 2026)", () => {
  const w0 = startPlayerStable(generateWorld("42"));
  const playerId = w0.player_stable_id as string;
  const src = w0.horses.find((h) => h.stable_id !== playerId && h.status === "in_training");
  if (!src) throw new Error("no horse");
  const started = "2027-01-14";
  const suspensory: Injury = {
    type: "ligament",
    name: "a strained suspensory",
    severity: 3,
    started,
    days_out: 109,
    recurrence_risk: 0.3,
    permanent_effects: { soundness: -4 },
  };
  const hurt = {
    ...src,
    stable_id: playerId,
    status: "injured" as const,
    true_attributes: { ...src.true_attributes, soundness: src.true_attributes.soundness - 4 },
    state: {
      ...src.state,
      injuries: [suspensory],
      regime: { kind: "box_rest" as const, gallop: null },
    },
  };
  const paddockNote: Message = {
    id: "message_99990",
    stable_id: playerId,
    date: "2027-01-11",
    kind: "yard_note",
    from_person: null,
    subject: PADDOCK_SUBJECT,
    body: `${hurt.name}: as fresh as paint. In your hands.`,
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
  const world: World = {
    ...w0,
    current_date: "2027-01-15",
    horses: w0.horses.map((h) => (h.id === src.id ? hurt : h)),
    messages: [...w0.messages, paddockNote],
  };

  it("draws a horse's winter injury from the paddock list when it was out in the paddock", () => {
    const up = upgradeWorld(world);
    const h = up.horses.find((x) => x.id === src.id);
    const inj = h?.state.injuries.at(-1);
    expect(PADDOCK_DIAGNOSES.some((d) => d[1] === inj?.name)).toBe(true);
    expect(inj?.started).toBe(started);
    expect(h?.true_attributes.soundness).toBe(src.true_attributes.soundness);
    expect(up.messages.at(-1)?.subject).toBe(`${hurt.name}: a second look`);
    expect(upgradeWorld(up)).toEqual(up);
  });

  it("leaves an injury with no sign of the paddock, and one in the summer", () => {
    const noNote = { ...world, messages: w0.messages };
    expect(upgradeWorld(noNote).horses.find((x) => x.id === src.id)?.state.injuries).toEqual([
      suspensory,
    ]);
    const summer = {
      ...world,
      horses: world.horses.map((h) =>
        h.id === src.id
          ? {
              ...hurt,
              state: { ...hurt.state, injuries: [{ ...suspensory, started: "2026-07-14" }] },
            }
          : h,
      ),
      messages: [...w0.messages, { ...paddockNote, date: "2026-07-13" }],
    };
    expect(
      upgradeWorld(summer)
        .horses.find((x) => x.id === src.id)
        ?.state.injuries.at(-1)?.name,
    ).toBe("a strained suspensory");
  });
});

describe("the effort words in earlier notes (7 Dec 2026)", () => {
  it("drops 'a hard race' and 'hardly blew' where the run was ordinary, once", () => {
    const w0 = generateWorld("42", { horses: 120, stables: 6 });
    const base = {
      id: "run_x",
      race_id: "race_00001",
      horse_id: w0.horses[0]?.id ?? "",
      stable_id: w0.stables[0]?.id ?? "",
      jockey_person: "person_00001",
      date: "2026-04-27",
      track_id: "track_ascot",
      course_id: "course_x",
      distance_f: 8,
      going: 4 as const,
      surface: "turf" as const,
      class: 4,
      race_type: "handicap" as const,
      pattern_level: null,
      position: 3,
      runners: 10,
      lengths_behind: 2,
      weight_lb: 130,
      phrase: "kept on",
      fitness_change: 1,
      stewards_flag: false,
    };
    const runs = [
      { ...base, id: "run_a", fatigue_added: 30, staff_note: "A hard race." },
      { ...base, id: "run_b", fatigue_added: 38, staff_note: "A hard race." },
      { ...base, id: "run_c", fatigue_added: 27, staff_note: "Stamina looked thin; hardly blew." },
      { ...base, id: "run_d", fatigue_added: 20, staff_note: "Stamina looked thin; hardly blew." },
    ];
    const up = upgradeWorld({ ...w0, runs });
    expect(up.runs.map((r) => r.staff_note)).toEqual([
      null,
      "A hard race.",
      "Stamina looked thin.",
      "Stamina looked thin; hardly blew.",
    ]);
    expect(upgradeWorld(up)).toEqual(up);
  });
});

describe("message ids (7 Dec 2026)", () => {
  const w0 = generateWorld("42", { horses: 60, stables: 4 });
  const note = (id: string, subject: string): Message => ({
    id,
    stable_id: w0.stables[0]?.id ?? "",
    date: "2026-05-04",
    kind: "yard_note",
    from_person: null,
    subject,
    body: "",
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  });

  it("a new id is past the highest in use, even after a note was taken away", () => {
    // Three messages once, the middle one replaced: two left, ids 1 and 3.
    const w = { ...w0, messages: [note("msg_000001", "a"), note("msg_000003", "c")] };
    expect(nextMessageId(w)).toBe("msg_000004");
  });

  it("a save with repeated ids gets them renumbered, once", () => {
    const w = {
      ...w0,
      messages: [note("msg_000001", "a"), note("msg_000002", "b"), note("msg_000002", "c")],
    };
    const up = upgradeWorld(w);
    expect(up.messages.map((m) => m.id)).toEqual(["msg_000001", "msg_000002", "msg_000003"]);
    expect(up.messages.map((m) => m.subject)).toEqual(["a", "b", "c"]);
    expect(upgradeWorld(up)).toEqual(up);
  });
});
