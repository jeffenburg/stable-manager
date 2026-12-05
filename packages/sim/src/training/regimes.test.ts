import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Horse, World } from "../schema";
import { tickDay } from "../tick/day";
import {
  aiRegime,
  dailyInjuryRisk,
  REGIMES,
  regimeIndex,
  regimeOf,
  setPlanMode,
  setRegime,
  TRAINING,
  trainHorse,
  weeklyRisk,
  YARD_STYLE,
} from "./regimes";

const generated = generateWorld("42");
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId = player.id;
const start: World = { ...generated, player_stable_id: playerId };
const ours = start.horses.filter((h) => h.stable_id === playerId);
const horse0 = ours[0] as Horse;

const withState = (h: Horse, state: Partial<Horse["state"]>): Horse => ({
  ...h,
  state: { ...h.state, ...state },
});

describe("one day of a regime", () => {
  it("moves fitness toward the regime's ceiling at the weekly rate", () => {
    const unfit = withState(horse0, { fitness: 50, fatigue: 10 });
    const worked = trainHorse(
      unfit,
      { kind: "strong_work", gallop: "sustained" },
      "2026-05-01",
      createRng("a"),
    );
    expect(worked.horse.state.fitness).toBeCloseTo(50 + REGIMES.strong_work.upPerWeek / 7, 1);
    const fit = withState(horse0, { fitness: 95, fatigue: 10 });
    const rested = trainHorse(
      fit,
      { kind: "box_rest", gallop: null },
      "2026-05-01",
      createRng("a"),
    );
    expect(rested.horse.state.fitness).toBeCloseTo(95 - REGIMES.box_rest.downPerWeek / 7, 1);
    const routine = trainHorse(
      fit,
      { kind: "routine", gallop: null },
      "2026-05-01",
      createRng("a"),
    );
    expect(routine.horse.state.fitness).toBeLessThan(95);
    expect(routine.horse.state.fitness).toBeGreaterThan(94);
  });

  it("recovers fatigue by constitution, less the regime's load, and freshness answers rest", () => {
    const tired = withState(horse0, { fatigue: 50, freshness: 50 });
    const box = trainHorse(tired, { kind: "box_rest", gallop: null }, "2026-05-01", createRng("a"));
    const strong = trainHorse(
      tired,
      { kind: "strong_work", gallop: "sprint" },
      "2026-05-01",
      createRng("a"),
    );
    expect(box.horse.state.fatigue).toBeLessThan(strong.horse.state.fatigue);
    expect(box.horse.state.freshness).toBeGreaterThan(strong.horse.state.freshness);
    expect(box.horse.state.fatigue).toBeLessThan(50);
  });

  it("scales the injury roll by regime, soundness and fatigue, and never hurts a horse in its box", () => {
    const sound = { ...horse0, true_attributes: { ...horse0.true_attributes, soundness: 90 } };
    const fragile = { ...horse0, true_attributes: { ...horse0.true_attributes, soundness: 30 } };
    const work = { kind: "work" as const, gallop: "sustained" as const };
    expect(dailyInjuryRisk(fragile, work)).toBeGreaterThan(dailyInjuryRisk(sound, work));
    expect(dailyInjuryRisk(withState(fragile, { fatigue: 80 }), work)).toBeGreaterThan(
      dailyInjuryRisk(withState(fragile, { fatigue: 10 }), work),
    );
    expect(dailyInjuryRisk(fragile, { kind: "box_rest", gallop: null })).toBe(0);
    const weekly = weeklyRisk(
      dailyInjuryRisk(withState(fragile, { fatigue: 80 }), {
        kind: "strong_work",
        gallop: "sprint",
      }),
    );
    expect(weekly).toBeGreaterThan(TRAINING.warnWeeklyRiskAbove);
  });

  it("injures a horse when the roll says so, boxes it, and heals it day by day", () => {
    const fragile = withState(
      { ...horse0, true_attributes: { ...horse0.true_attributes, soundness: 5 } },
      { fatigue: 95 },
    );
    // Find a seed that rolls an injury within a few tries: the probability is a few per cent a day.
    let injured: ReturnType<typeof trainHorse> | null = null;
    for (let i = 0; i < 400 && !injured; i++) {
      const day = trainHorse(
        fragile,
        { kind: "strong_work", gallop: "sprint" },
        "2026-05-01",
        createRng(`r${i}`),
      );
      if (day.injury) injured = day;
    }
    if (!injured?.injury) throw new Error("no injury in 400 rolls");
    expect(injured.horse.status).toBe("injured");
    // A named diagnosis, and the hit on the day: wellbeing and fitness both down at once.
    expect(injured.injury.name?.length ?? 0).toBeGreaterThan(3);
    expect(injured.horse.state.condition).toBeLessThanOrEqual(fragile.state.condition - 20);
    expect(injured.horse.state.fitness).toBeLessThan(fragile.state.fitness - 7);
    expect(injured.horse.state.regime).toEqual({ kind: "box_rest", gallop: null });
    expect(injured.horse.state.injuries).toHaveLength(1);
    const daysOut = injured.injury.days_out;
    let h = injured.horse;
    for (let d = 0; d < daysOut; d++) {
      h = trainHorse(h, { kind: "box_rest", gallop: null }, "2026-05-02", createRng("heal")).horse;
    }
    expect(h.state.injuries).toHaveLength(0);
    expect(h.status).toBe("in_training");
    // Wellbeing crept back while hurt but no further than the hurt ceiling, then recovers when sound.
    // (the healing day itself counts as sound, so one sound day's gain on top)
    expect(h.state.condition).toBeLessThanOrEqual(75 + 1.2);
    let sound = h;
    for (let d = 0; d < 40; d++)
      sound = trainHorse(
        sound,
        { kind: "routine", gallop: null },
        "2026-07-01",
        createRng(`s${d}`),
      ).horse;
    expect(sound.state.condition).toBeGreaterThan(h.state.condition);
  });
});

describe("regimes in the world", () => {
  it("defaults to routine and can be set, with a work regime taking a gallop type", () => {
    expect(regimeOf(horse0)).toEqual({ kind: "routine", gallop: null });
    const w = setRegime(start, horse0.id, { kind: "work", gallop: null });
    expect(regimeOf(w.horses.find((h) => h.id === horse0.id) as Horse)).toEqual({
      kind: "work",
      gallop: "sustained",
    });
    const w2 = setRegime(w, horse0.id, { kind: "swimming", gallop: "sprint" });
    expect(regimeOf(w2.horses.find((h) => h.id === horse0.id) as Horse).gallop).toBeNull();
  });

  it("AI yards train by personality: a trader forces a backward horse, a plotter does not, a classic yard rests longer", () => {
    const w = start;
    const date = w.current_date;
    const index = regimeIndex(w, date);
    const horse = w.horses.find((h) => h.stable_id !== playerId && h.status === "in_training");
    if (!horse?.stable_id) throw new Error("horse");
    const facilities = w.stables.find((s) => s.id === horse.stable_id)?.facilities;
    if (!facilities) throw new Error("facilities");
    const withYard = (personality: keyof typeof YARD_STYLE) => ({
      ...index,
      yards: new Map([
        [horse.stable_id as string, { personality, facilities, policy: YARD_STYLE[personality] }],
      ]),
      runningSoon: new Set([horse.id]),
      lastRun: new Map<string, string>(),
    });
    const backward: Horse = {
      ...horse,
      state: { ...horse.state, fitness: 60, fatigue: 20, freshness: 80 },
    };
    expect(aiRegime(backward, w, date, withYard("trader")).kind).toBe("strong_work");
    expect(aiRegime(backward, w, date, withYard("plotter")).kind).toBe("work");
    const fitEnough: Horse = { ...backward, state: { ...backward.state, fitness: 82 } };
    expect(aiRegime(fitEnough, w, date, withYard("plotter")).kind).toBe("routine");
    expect(aiRegime(fitEnough, w, date, withYard("festival_targeter")).kind).toBe("work");
    // Days after a run: a classic yard gives six easy days, a trader four.
    const ran = (_days: number, personality: keyof typeof YARD_STYLE) => ({
      ...withYard(personality),
      lastRun: new Map([[horse.id, "2026-04-25"]]),
    });
    const fiveDaysOn = "2026-04-30";
    expect(aiRegime(fitEnough, w, fiveDaysOn, ran(5, "classic_yard")).kind).toBe("easy");
    expect(aiRegime(fitEnough, w, fiveDaysOn, ran(5, "trader")).kind).not.toBe("easy");
    // Tired or stale horses get an easy week whoever trains them.
    const tired: Horse = { ...fitEnough, state: { ...fitEnough.state, fatigue: 75 } };
    expect(aiRegime(tired, w, date, withYard("trader")).kind).toBe("easy");
    // A sprinter works on the sprint gallop.
    const sprinter: Horse = {
      ...backward,
      perceived_attributes: {
        ...backward.perceived_attributes,
        optimal_trip: { mean: 6, sd: 1 },
      },
    };
    expect(aiRegime(sprinter, w, date, withYard("balanced")).gallop).toBe("sprint");
    // Deterministic.
    expect(aiRegime(backward, w, date, withYard("trader"))).toEqual(
      aiRegime(backward, w, date, withYard("trader")),
    );
  });

  it("AI yards work a horse that has a run inside a fortnight", () => {
    let w = start;
    for (let i = 0; i < 3; i++) w = tickDay(w).world;
    const fixtures = new Map(w.fixtures.map((f) => [f.id, f.date]));
    const raceDate = new Map(w.races.map((r) => [r.id, fixtures.get(r.fixture_id) ?? ""]));
    const ranLately = new Set(w.runs.map((r) => r.horse_id));
    const entered = w.entries.find((e) => {
      const d = raceDate.get(e.race_id) ?? "";
      const h = w.horses.find((x) => x.id === e.horse_id);
      return (
        e.stable_id !== playerId &&
        e.withdrawn_reason === null &&
        d > w.current_date &&
        !ranLately.has(e.horse_id) &&
        h?.status === "in_training"
      );
    });
    const horse = w.horses.find((h) => h.id === entered?.horse_id);
    if (!horse) throw new Error("no AI entry");
    expect(["work", "strong_work", "routine", "easy"]).toContain(
      aiRegime(horse, w, w.current_date).kind,
    );
    const idle = w.horses.find(
      (h) =>
        h.stable_id !== playerId &&
        !w.entries.some((e) => e.horse_id === h.id) &&
        h.status === "in_training" &&
        h.state.fitness >= 60 &&
        h.state.fatigue < 70 &&
        h.state.freshness >= 50,
    );
    if (idle) expect(aiRegime(idle, w, w.current_date).kind).toBe("routine");
  });

  it("the tick trains every horse, reports on work once a week and is deterministic", () => {
    const w0 = setRegime(start, horse0.id, { kind: "work", gallop: "uphill" });
    let w = w0;
    let reports = 0;
    for (let i = 0; i < 14; i++) {
      const t = tickDay(w);
      w = t.world;
      reports += w.messages.filter(
        (m) => m.kind === "work_report" && m.horse_id === horse0.id,
      ).length;
      expect(t.events.some((e) => e.type === "training")).toBe(true);
    }
    const trained = w.horses.find((h) => h.id === horse0.id) as Horse;
    const sdBefore = horse0.perceived_attributes.stamina.sd;
    expect(trained.perceived_attributes.stamina.sd).toBeLessThanOrEqual(sdBefore);
    const mine = w.messages.filter((m) => m.kind === "work_report" && m.horse_id === horse0.id);
    expect(mine.length).toBeGreaterThanOrEqual(1);
    expect(mine.length).toBeLessThanOrEqual(3);
    expect(mine[0]?.body).toContain(horse0.name);
    expect(reports).toBeGreaterThan(0);
    // Fitness went up toward 90 unless the horse was already above it.
    if (horse0.state.fitness < 85)
      expect(trained.state.fitness).toBeGreaterThan(horse0.state.fitness);
    // Determinism.
    let again = w0;
    for (let i = 0; i < 14; i++) again = tickDay(again).world;
    expect(again).toEqual(w);
  });

  it("the vet warns about strong work on a sore, tired horse, once a week", () => {
    const sore: Horse = withState(
      {
        ...horse0,
        true_attributes: { ...horse0.true_attributes, soundness: 25 },
        perceived_attributes: {
          ...horse0.perceived_attributes,
          soundness: { mean: 30, sd: 5 },
        },
      },
      { fatigue: 80 },
    );
    const w0: World = {
      ...start,
      horses: start.horses.map((h) => (h.id === sore.id ? sore : h)),
    };
    const w1 = setRegime(w0, sore.id, { kind: "strong_work", gallop: "sprint" });
    let w = w1;
    for (let i = 0; i < 3; i++) w = tickDay(w).world;
    const warnings = w.messages.filter((m) => m.kind === "vet_warning" && m.horse_id === sore.id);
    const injuries = w.messages.filter((m) => m.kind === "injury" && m.horse_id === sore.id);
    expect(warnings.length + injuries.length).toBeGreaterThanOrEqual(1);
    expect(warnings.length).toBeLessThanOrEqual(1);
    if (warnings[0]) expect(warnings[0].body).toMatch(/in a hundred/);
  });
});

describe("a yearling has no regime (4 Dec 2026)", () => {
  it("refuses a regime or a plan for a yearling being broken in", () => {
    const yearling: Horse = { ...horse0, status: "yearling" };
    const w: World = {
      ...start,
      horses: start.horses.map((h) => (h.id === horse0.id ? yearling : h)),
    };
    expect(setRegime(w, horse0.id, { kind: "work", gallop: "sprint" })).toBe(w);
    expect(setPlanMode(w, horse0.id, "assistant")).toBe(w);
  });
});
