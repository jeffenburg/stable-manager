import { describe, expect, it } from "vitest";
import { damOf, damPoolFor, pedigreeWords, rosterFor } from "../generate/pedigree";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import { emptyFlow } from "../money/money";
import { paperPieces } from "../paper/paper";
import { type Horse, type World, WorldSchema, worldOrderingViolations } from "../schema";
import { racingAge } from "../time/date";
import { cropOf, makeCrop } from "./crop";
import {
  answerRetirement,
  breedingDestination,
  injuryRetirements,
  isCream,
  KEEP_ACTION,
  ourRetired,
  RETIRE,
  RETIRE_ACTION,
  retireHorse,
  retirementPass,
} from "./retire";

const base = startPlayerStable(generateWorld("42"));
const playerId = base.player_stable_id as string;
const stable = base.stables.find((s) => s.id === playerId);
if (!stable) throw new Error("no player stable");
const aiHorse = base.horses.find(
  (h) => h.stable_id !== null && h.stable_id !== playerId && h.status === "in_training",
) as Horse;

/** One of the world's horses moved into our yard, owned outright, aged as asked. */
function ours(age: number, patch: Partial<Horse> = {}): { world: World; horse: Horse } {
  const src = base.horses.find(
    (h) => h.stable_id !== playerId && racingAge(h.dob, base.current_date) === age,
  ) as Horse;
  const horse: Horse = {
    ...src,
    stable_id: playerId,
    owner_id: stable?.trainer_person ?? "",
    ...patch,
  };
  return {
    world: { ...base, horses: base.horses.map((h) => (h.id === src.id ? horse : h)) },
    horse,
  };
}

function withPattern(
  h: Horse,
  p: Partial<Horse["state"]["handicap_marks"][number]["pattern_wins"]>,
  mark?: number,
): Horse {
  return {
    ...h,
    state: {
      ...h.state,
      handicap_marks: h.state.handicap_marks.map((m) => ({
        ...m,
        mark: mark ?? m.mark,
        pattern_wins: { ...m.pattern_wins, ...p },
      })),
    },
  };
}

/** One AI horse of this age and sex with this record, alone in the November pass. */
function passOne(
  age: number,
  sex: Horse["sex"],
  p: Parameters<typeof withPattern>[1],
  mark: number,
) {
  const year = Number(base.current_date.slice(0, 4));
  const src = base.horses.filter(
    (h) =>
      h.stable_id !== null && h.stable_id !== playerId && racingAge(h.dob, `${year}-11-15`) === age,
  );
  let went = 0;
  for (const h0 of src.slice(0, 200)) {
    const h = withPattern({ ...h0, sex }, p, mark);
    // Alone in the world, so the pass is quick; the chance is the horse's own.
    const w = { ...base, horses: [h] };
    const after = retirementPass(w, `${year}-11-15`).horses.find((x) => x.id === h.id);
    if (after?.status === "retired") {
      went++;
      expect(after.retirement?.destination).toBe(breedingDestination(h));
    }
  }
  return went / Math.min(src.length, 200);
}

describe("retirements (DESIGN.md §11, 5 Dec 2026)", () => {
  it("sends only a top Group 1 colt to stud, a good filly to the paddocks, never a gelding", () => {
    const colt = withPattern({ ...aiHorse, sex: "colt" }, { group1: 1 }, 116);
    expect(breedingDestination(colt)).toBe("stud");
    expect(isCream(colt)).toBe(false);
    expect(isCream(withPattern(colt, {}, 121))).toBe(true);
    expect(isCream(withPattern(colt, { group1: 2 }))).toBe(true);
    // A Group 2 winner, or a lesser Group 1 winner, races on like anyone else.
    expect(
      breedingDestination(withPattern({ ...aiHorse, sex: "colt" }, { group2: 2 }, 118)),
    ).toBeNull();
    expect(
      breedingDestination(withPattern({ ...aiHorse, sex: "colt" }, { group1: 1 }, 110)),
    ).toBeNull();
    expect(breedingDestination({ ...colt, sex: "gelding" })).toBeNull();
    const filly = withPattern({ ...aiHorse, sex: "filly" }, { listed: 1 });
    expect(breedingDestination(filly)).toBe("paddocks");
  });

  it("retires one of ours: the record kept, the box freed, the farewell, the residual value", () => {
    const { world, horse } = ours(5);
    const flow = emptyFlow();
    const w = retireHorse(world, horse.id, "2026-11-15", "player", flow);
    const after = w.horses.find((h) => h.id === horse.id);
    expect(after?.status).toBe("retired");
    expect(after?.stable_id).toBeNull();
    expect(after?.retirement?.from_stable).toBe(playerId);
    expect(after?.retirement?.note.length).toBeGreaterThan(5);
    expect(after?.name).toBe(horse.name);
    const m = w.messages.at(-1);
    expect(m?.subject).toBe(`${horse.name} has retired`);
    expect(m?.body).toMatch(/runs?, \d+ wins?/);
    expect(flow.in).toBeGreaterThanOrEqual(RETIRE.residualMin);
    expect(w.transactions.at(-1)?.category).toBe("bloodstock");
    expect(ourRetired(w).map((h) => h.id)).toEqual([horse.id]);
    expect(WorldSchema.safeParse(w).success).toBe(true);
    expect(worldOrderingViolations(w)).toEqual([]);
    // Retiring twice does nothing.
    expect(retireHorse(w, horse.id, "2026-11-16", "player")).toBe(w);
  });

  it("an AI yard's retirement moves no money and sends no message", () => {
    const flow = emptyFlow();
    const w = retireHorse(base, aiHorse.id, "2026-11-15", "age", flow);
    expect(flow.in + flow.out).toBe(0);
    expect(w.messages).toHaveLength(base.messages.length);
  });

  it("the November pass retires about as many as the crop brings, every nine-year-old, none of ours", () => {
    const date = `${base.current_date.slice(0, 4)}-11-15`;
    const w = retirementPass({ ...base, current_date: date }, date);
    const active = base.horses.filter(
      (h) => h.status !== "retired" && h.stable_id !== null && h.stable_id !== playerId,
    );
    const gone = w.horses.filter((h) => h.retirement?.date === date);
    expect(gone.length / active.length).toBeGreaterThan(0.15);
    expect(gone.length / active.length).toBeLessThan(0.4);
    for (const h of active) {
      if (racingAge(h.dob, date) >= RETIRE.maxAge)
        expect(w.horses.find((x) => x.id === h.id)?.status).toBe("retired");
    }
    expect(gone.some((h) => h.retirement?.from_stable === playerId)).toBe(false);
    expect(retirementPass({ ...base, current_date: date }, date)).toEqual(w);
    expect(retirementPass(base, `${date.slice(0, 4)}-11-14`)).toBe(base);
  }, 60_000);

  it("advises on an old one of ours, with Retire and Keep going, and takes the answer", () => {
    const { world, horse } = ours(9);
    const date = `${world.current_date.slice(0, 4)}-11-15`;
    const w = retirementPass({ ...world, current_date: date }, date);
    expect(w.horses.find((h) => h.id === horse.id)?.status).not.toBe("retired");
    const advice = w.messages.find(
      (m) => m.horse_id === horse.id && m.actions.includes(RETIRE_ACTION),
    );
    if (!advice) throw new Error("no advice");
    expect(advice.actions).toEqual([RETIRE_ACTION, KEEP_ACTION]);
    const kept = answerRetirement(w, advice.id, "keep", date);
    expect(kept.horses.find((h) => h.id === horse.id)?.status).not.toBe("retired");
    expect(kept.messages.find((m) => m.id === advice.id)?.actions).toEqual([]);
    const gone = answerRetirement(w, advice.id, "retire", date);
    expect(gone.horses.find((h) => h.id === horse.id)?.retirement?.reason).toBe("player");
  }, 60_000);

  it("an AI yard retires a horse at once on a severe injury", () => {
    const hurt: Horse = {
      ...aiHorse,
      status: "injured",
      state: {
        ...aiHorse.state,
        injuries: [
          {
            type: "tendon",
            severity: 5,
            started: base.current_date,
            days_out: 200,
            recurrence_risk: 0.5,
            permanent_effects: {},
          },
        ],
      },
    };
    const w = { ...base, horses: base.horses.map((h) => (h.id === aiHorse.id ? hurt : h)) };
    const after = injuryRetirements(w, base.current_date);
    expect(after.horses.find((h) => h.id === aiHorse.id)?.retirement?.reason).toBe("injury");
  });
});

describe("stud is for the cream (5 Dec 2026)", () => {
  it("at three only the cream go, about half; a good filly never", () => {
    expect(passOne(3, "colt", { group1: 1 }, 116)).toBe(0);
    const cream = passOne(3, "colt", { group1: 1 }, 122);
    expect(cream).toBeGreaterThan(0.3);
    expect(cream).toBeLessThan(0.7);
    expect(passOne(3, "filly", { group1: 1 }, 112)).toBe(0);
    expect(passOne(5, "colt", { group1: 1 }, 116)).toBe(1);
  }, 120_000);

  it("the stand-in raises stud for a cream colt of ours at three", () => {
    const { world, horse } = ours(3);
    const star = withPattern({ ...horse, sex: "colt" }, { group1: 2 }, 118);
    const w0 = { ...world, horses: world.horses.map((h) => (h.id === star.id ? star : h)) };
    const date = `${w0.current_date.slice(0, 4)}-11-15`;
    const w = retirementPass({ ...w0, current_date: date }, date);
    const m = w.messages.find((x) => x.horse_id === star.id && x.actions.includes(RETIRE_ACTION));
    expect(m?.subject).toBe(`${star.name}: the studs are asking`);
  }, 60_000);
});

describe("to stud and the paddocks, then the catalogue (5 Dec 2026)", () => {
  it("a stallion stands three crops on, his foals at the sale; a broodmare's too", () => {
    const year = Number(base.current_date.slice(0, 4));
    const colt = withPattern(
      {
        ...aiHorse,
        sex: "colt",
        true_attributes: { ...aiHorse.true_attributes, potential: 80, optimal_trip: 12 },
      },
      { group1: 2 },
      118,
    );
    const mareSrc = base.horses.find(
      (h) => h.id !== aiHorse.id && h.stable_id !== null && h.sex === "mare",
    ) as Horse;
    const mare = withPattern(mareSrc, { listed: 1 });
    let w: World = {
      ...base,
      horses: base.horses.map((h) => (h.id === colt.id ? colt : h.id === mare.id ? mare : h)),
    };
    w = retireHorse(w, colt.id, `${year}-11-15`, "age");
    w = retireHorse(w, mare.id, `${year}-11-15`, "age");
    expect(w.horses.find((h) => h.id === colt.id)?.retirement?.destination).toBe("stud");
    expect(w.horses.find((h) => h.id === mare.id)?.retirement?.destination).toBe("paddocks");
    const name = `${colt.name} (GB)`;
    // Not yet standing two crops on; standing at three.
    expect(rosterFor(w, year + 2).some((s) => s.name === name)).toBe(false);
    const roster = rosterFor(w, year + 3);
    const him = roster.find((s) => s.name === name);
    expect(him?.trip).toBe(12);
    expect(him?.grade ?? 0).toBeGreaterThan(2);
    expect(damPoolFor(w, year + 3)).toContain(`${mare.name} (GB)`);
    expect(damOf(w, `${mare.name} (GB)`).class).toBeGreaterThan(-1);
    // His first crop goes through the sale with a pedigree the catalogue can read.
    const crop = makeCrop(
      { ...w, current_date: `${year + 3}-09-01` },
      year + 3,
      `${year + 3}-09-01`,
    );
    const foals = cropOf(crop, year + 3).filter((h) => h.sire_text === name);
    expect(foals.length).toBeGreaterThan(0);
    for (const f of foals) expect(pedigreeWords(crop, f)).not.toBeNull();
  }, 60_000);
});

describe("the paper on a retirement", () => {
  it("writes up a horse of note on the day it retires", () => {
    const star = withPattern({ ...aiHorse, sex: "colt" }, { group1: 1 }, 117);
    const w0: World = { ...base, horses: base.horses.map((h) => (h.id === star.id ? star : h)) };
    const date = "2026-11-17";
    const w = retireHorse({ ...w0, current_date: date }, star.id, date, "age");
    const piece = paperPieces(w, date).find((p) => p.kind === "retirement");
    expect(piece?.headline).toBe(`${star.name} retires to stud`);
    expect(piece?.body).toMatch(/first crop/);
  });
});
