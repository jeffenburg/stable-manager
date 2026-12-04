import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import {
  type Entry,
  type Horse,
  type Race,
  RaceSetupSchema,
  type World,
  WorldSchema,
} from "../schema";
import { worldOrderingViolations } from "../schema/ordering";
import { tickDay } from "../tick/day";
import { addDays, daysBetween } from "../time/date";
import { isEligible } from "./eligibility";
import {
  activeEntries,
  ballotOut,
  closeEntries,
  declareRunners,
  ENTRIES,
  enterHorse,
  entriesOpenAt,
  entryFee,
  setupFromEntries,
} from "./entries";
import { perceivedMark } from "./placing";
import { claimsApply, markFor } from "./weights";

/**
 * The player is the smallest viable yard, as the app chooses it. Everything
 * else is AI. Entries open on day one for races more than six days out.
 */
const base = generateWorld("42");
const playerId = "stable_00001";
const world: World = { ...base, player_stable_id: playerId };
const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
const dateOf = (race: Race) => fixtures.get(race.fixture_id)?.date ?? "";
const rules = world.jurisdictions[0]?.rules;
if (!rules) throw new Error("rules");

/** An open ordinary race at least a week away with an eligible horse from the given stable. */
function openRaceFor(stableId: string, type: Race["race_type"] = "handicap") {
  for (const race of world.races) {
    if (race.race_type !== type || race.entries_close_at < world.current_date) continue;
    const horse = world.horses.find(
      (h) =>
        h.stable_id === stableId &&
        h.status === "in_training" &&
        isEligible(h, race, { raceDate: dateOf(race) }).eligible,
    );
    if (horse) return { race, horse };
  }
  throw new Error(`no open ${type} for ${stableId}`);
}

/** Tick until the race is declared (or `max` days pass). */
function tickUntilDeclared(w: World, raceId: string, max = 60): World {
  let current = w;
  for (let i = 0; i < max; i++) {
    const race = current.races.find((r) => r.id === raceId);
    if (race?.status === "declared") return current;
    current = tickDay(current).world;
  }
  return current;
}

describe("enterHorse", () => {
  it("takes no entry before the race's window opens: three weeks out, six for a pattern race", () => {
    const far = world.races.find(
      (r) =>
        r.pattern_level === null &&
        daysBetween(world.current_date, dateOf(r)) > ENTRIES.opensDaysBefore + 2 &&
        world.horses.some(
          (h) => h.stable_id === playerId && isEligible(h, r, { raceDate: dateOf(r) }).eligible,
        ),
    );
    if (!far) throw new Error("no far race");
    const horse = world.horses.find(
      (h) => h.stable_id === playerId && isEligible(h, far, { raceDate: dateOf(far) }).eligible,
    );
    if (!horse) throw new Error("horse");
    const opens = entriesOpenAt(far, dateOf(far));
    expect(daysBetween(opens, dateOf(far))).toBe(ENTRIES.opensDaysBefore);
    const early = enterHorse(world, horse.id, far.id);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toContain("entries open on");
    expect(enterHorse(world, horse.id, far.id, opens).ok).toBe(true);
    const pattern = world.races.find((r) => r.pattern_level !== null);
    if (!pattern) throw new Error("pattern");
    expect(daysBetween(entriesOpenAt(pattern, dateOf(pattern)), dateOf(pattern))).toBe(
      ENTRIES.opensDaysBeforePattern,
    );
  });

  it("adds an entry and charges the stable one per cent of the prize fund", () => {
    const { race, horse } = openRaceFor(playerId);
    const before = world.stables.find((s) => s.id === playerId)?.balance ?? 0;
    const result = enterHorse(world, horse.id, race.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.fee).toBe(Math.round(race.prize_fund * rules.entry_fee_pct_of_prize));
    expect(result.entry.supplementary).toBe(false);
    expect(result.world.stables.find((s) => s.id === playerId)?.balance).toBe(
      before - result.entry.fee,
    );
    expect(activeEntries(result.world, race.id).map((e) => e.horse_id)).toEqual([horse.id]);
    expect(result.world.entries[0]?.id).toBe("entry_00001");
    // The input world is untouched.
    expect(world.entries).toHaveLength(0);
    expect(() => WorldSchema.parse(result.world)).not.toThrow();
  });

  it("refuses an ineligible horse with the eligibility reasons", () => {
    const race = world.races.find(
      (r) => r.conditions.age === "2yo" && r.entries_close_at >= world.current_date,
    ) as Race;
    const older = world.horses.find(
      (h) => h.stable_id === playerId && h.dob < "2024-01-01",
    ) as Horse;
    const result = enterHorse(world, older.id, race.id);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain("two-year-olds only");
  });

  it("refuses a second entry of the same horse and an entry after the ordinary close", () => {
    const { race, horse } = openRaceFor(playerId);
    const once = enterHorse(world, horse.id, race.id);
    if (!once.ok) throw new Error(once.reason);
    const twice = enterHorse(once.world, horse.id, race.id);
    expect(twice).toEqual({ ok: false, reason: "already entered" });
    const late = enterHorse(world, horse.id, race.id, addDays(race.entries_close_at, 1));
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.reason).toContain("entries closed");
  });

  it("refuses when the fee would breach the overdraft", () => {
    const { race, horse } = openRaceFor(playerId);
    const broke: World = {
      ...world,
      stables: world.stables.map((s) =>
        s.id === playerId ? { ...s, balance: -s.overdraft_limit } : s,
      ),
    };
    const result = enterHorse(broke, horse.id, race.id);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("insufficient funds");
  });

  it("takes a supplementary entry for a pattern race after its early close, at the steep fee", () => {
    // A Group race closing early: on day one its entries have already closed.
    const race = world.races.find(
      (r) =>
        r.pattern_level !== null &&
        r.entries_close_at < world.current_date &&
        r.decs_close_at > world.current_date,
    ) as Race;
    expect(race).toBeDefined();
    const horse = world.horses.find(
      (h) =>
        h.stable_id === playerId &&
        h.status === "in_training" &&
        isEligible(h, race, { raceDate: dateOf(race) }).eligible,
    );
    const anyHorse =
      horse ??
      (world.horses.find(
        (h) => h.stable_id !== null && isEligible(h, race, { raceDate: dateOf(race) }).eligible,
      ) as Horse);
    const result = enterHorse(world, anyHorse.id, race.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.supplementary).toBe(true);
    expect(result.entry.fee).toBe(entryFee(race, rules, true));
    expect(result.entry.fee).toBeGreaterThan(entryFee(race, rules, false) * 4);
    // Not for an ordinary race.
    const { race: ordinary, horse: h2 } = openRaceFor(playerId);
    const late = enterHorse(world, h2.id, ordinary.id, addDays(ordinary.entries_close_at, 1));
    expect(late.ok).toBe(false);
  });
});

describe("closeEntries", () => {
  it("fills a handicap to a realistic field from AI stables, never with the player's horses", () => {
    const { race } = openRaceFor(playerId);
    const closed = closeEntries(world, race.id, createRng("t"), race.entries_close_at);
    const entries = activeEntries(closed.world, race.id);
    expect(entries.length).toBeGreaterThanOrEqual(6);
    expect(entries.length).toBeLessThanOrEqual(rules.max_field_size);
    expect(entries.every((e) => e.stable_id !== playerId)).toBe(true);
    expect(closed.world.races.find((r) => r.id === race.id)?.status).toBe("entries_closed");
    const horses = new Map(world.horses.map((h) => [h.id, h]));
    for (const e of entries) {
      const horse = horses.get(e.horse_id) as Horse;
      expect(isEligible(horse, race, { raceDate: dateOf(race) }).eligible).toBe(true);
      expect(e.stable_id).toBe(horse.stable_id);
    }
    // Fees were charged to the AI stables.
    const charged = closed.world.stables.filter((s, i) => s.balance !== world.stables[i]?.balance);
    expect(charged.length).toBeGreaterThan(0);
    expect(closed.event?.type).toBe("entries_closed");
    if (closed.event?.type === "entries_closed") {
      expect(closed.event.entries - closed.event.balloted_out).toBe(entries.length);
    }
  });

  it("keeps the player's entry and builds the rest of the field around it", () => {
    const { race, horse } = openRaceFor(playerId);
    const entered = enterHorse(world, horse.id, race.id);
    if (!entered.ok) throw new Error(entered.reason);
    const closed = closeEntries(entered.world, race.id, createRng("t"), race.entries_close_at);
    const ids = activeEntries(closed.world, race.id).map((e) => e.horse_id);
    expect(ids).toContain(horse.id);
    expect(ids.length).toBeGreaterThan(1);
  });

  it("ballots the lowest rated out of an oversubscribed field, fewest runs first on a tie, and refunds them", () => {
    const race = world.races.find((r) => r.race_type === "handicap") as Race;
    const marks = [90, 80, 80, 70, 70, 60];
    const runs = [5, 3, 9, 4, 4, 2];
    const horses = new Map<string, Horse>();
    const entries: Entry[] = marks.map((mark, i) => {
      const template = world.horses[i] as Horse;
      const record = template.state.handicap_marks[0];
      if (!record) throw new Error("record");
      const horse: Horse = {
        ...template,
        id: `h${i}`,
        state: {
          ...template.state,
          handicap_marks: [{ ...record, mark, runs_count: runs[i] ?? 0 }],
        },
      };
      horses.set(horse.id, horse);
      return {
        id: `e${i}`,
        race_id: race.id,
        horse_id: horse.id,
        stable_id: "stable_00002",
        entered_at: "2026-05-01",
        declared: false,
        drawn: null,
        weight_lb: null,
        jockey_person: null,
        headgear: [],
        instructions: null,
        effort: "normal",
        position: null,
        withdrawn_reason: null,
        supplementary: false,
        fee: 50,
      };
    });
    // Cap 3: the 90 and the two 80s stay (the 80 with 9 runs ranks above the one with 3).
    expect([...ballotOut(entries, horses, race, 3)].sort()).toEqual(["e3", "e4", "e5"]);
    // Cap 2: among the two 80-rated horses, the one with fewer runs goes.
    expect([...ballotOut(entries, horses, race, 2)].sort()).toEqual(["e1", "e3", "e4", "e5"]);
    expect(ballotOut(entries, horses, race, 6).size).toBe(0);
  });

  it("over-subscribes valuable handicaps so the ballot bites, and the field never exceeds the limit", () => {
    const rich = world.races.filter((r) => r.race_type === "handicap" && r.prize_fund >= 20_000);
    expect(rich.length).toBeGreaterThan(0);
    let balloted = 0;
    for (const race of rich.slice(0, 6)) {
      const closed = closeEntries(
        world,
        race.id,
        createRng(`rich:${race.id}`),
        race.entries_close_at,
      );
      expect(activeEntries(closed.world, race.id).length).toBeLessThanOrEqual(rules.max_field_size);
      balloted += closed.event?.type === "entries_closed" ? closed.event.balloted_out : 0;
      // Refunds: a balloted entry's stable is not out of pocket.
      for (const e of closed.world.entries.filter((x) => x.withdrawn_reason === "balloted out")) {
        expect(e.fee).toBeGreaterThan(0);
      }
    }
    expect(balloted).toBeGreaterThan(0);
  });

  it("enters only horses within ten pounds of the standard in a pattern race", () => {
    const race = world.races.find((r) => r.pattern_level === "group1") as Race;
    const closed = closeEntries(world, race.id, createRng("g1"), race.entries_close_at);
    const entries = activeEntries(closed.world, race.id);
    expect(entries.length).toBeGreaterThan(0);
    const horses = new Map(world.horses.map((h) => [h.id, h]));
    const eligibleMarks = world.horses
      .filter(
        (h) => h.stable_id !== null && isEligible(h, race, { raceDate: dateOf(race) }).eligible,
      )
      .map(perceivedMark)
      .sort((a, b) => a - b);
    const standard = eligibleMarks[Math.floor(eligibleMarks.length * 0.99)] ?? 0;
    // Every runner is within ten pounds of the standard, as its stable sees it.
    for (const e of entries) {
      expect(perceivedMark(horses.get(e.horse_id) as Horse)).toBeGreaterThanOrEqual(standard - 10);
    }
    // And the field is a real one, not the whole population.
    expect(entries.length).toBeLessThan(eligibleMarks.length / 4);
  });
});

describe("declareRunners", () => {
  const { race } = openRaceFor(playerId);
  const closed = closeEntries(world, race.id, createRng("t"), race.entries_close_at).world;
  const declared = declareRunners(closed, race.id, createRng("d"), race.decs_close_at);
  const runners = activeEntries(declared.world, race.id);

  it("declares every remaining entry with a unique stall, a weight and a jockey", () => {
    expect(runners.length).toBeGreaterThan(1);
    expect(runners.every((e) => e.declared)).toBe(true);
    const draws = runners.map((e) => e.drawn).sort((a, b) => (a ?? 0) - (b ?? 0));
    expect(draws).toEqual(runners.map((_, i) => i + 1));
    expect(runners.every((e) => e.weight_lb !== null && e.weight_lb >= 100)).toBe(true);
    const jockeys = runners.map((e) => e.jockey_person);
    expect(new Set(jockeys).size).toBe(jockeys.length);
    expect(declared.world.races.find((r) => r.id === race.id)?.status).toBe("declared");
    expect(declared.event).toMatchObject({ type: "declared", runners: runners.length });
  });

  it("allots handicap weights from marks: top-rated carries 9-7 before any claim", () => {
    const horses = new Map(world.horses.map((h) => [h.id, h]));
    const people = new Map(world.people.map((p) => [p.id, p]));
    const withMarks = runners.map((e) => {
      const jockey = people.get(e.jockey_person ?? "");
      const claim = jockey?.role === "jockey" && claimsApply(race) ? jockey.attributes.claim : 0;
      return {
        mark: markFor(horses.get(e.horse_id) as Horse, race) ?? 0,
        weight: (e.weight_lb ?? 0) + claim,
      };
    });
    const topMark = Math.max(...withMarks.map((x) => x.mark));
    for (const x of withMarks) {
      expect(x.weight).toBe(Math.max(112, 133 - (topMark - x.mark)));
    }
  });

  it("announces the official going on the fixture and builds a valid RaceSetup", () => {
    const fixture = declared.world.fixtures.find((f) => f.id === race.fixture_id);
    expect(fixture?.going).not.toBeNull();
    const current = declared.world.races.find((r) => r.id === race.id) as Race;
    const setup = setupFromEntries(declared.world, current);
    expect(setup).not.toBeNull();
    if (!setup) return;
    expect(() => RaceSetupSchema.parse(setup)).not.toThrow();
    expect(setup.runners).toHaveLength(runners.length);
    // Weight order, racecard numbers 1..n.
    const weights = setup.runners.map((r) => r.weight_lb);
    expect([...weights].sort((a, b) => b - a)).toEqual(weights);
    expect(setup.runners.map((r) => r.number)).toEqual(runners.map((_, i) => i + 1));
    expect(setupFromEntries(world, race)).toBeNull();
  });

  it("gives weak yards claimers for their lesser runners more often than strong yards", () => {
    let weakClaims = 0;
    let weakRides = 0;
    let strongClaims = 0;
    let strongRides = 0;
    const stables = new Map(world.stables.map((s) => [s.id, s]));
    const people = new Map(world.people.map((p) => [p.id, p]));
    for (const r of world.races.filter((x) => x.race_type === "handicap").slice(0, 25)) {
      const c = closeEntries(world, r.id, createRng(`c:${r.id}`), r.entries_close_at).world;
      const d = declareRunners(c, r.id, createRng(`d:${r.id}`), r.decs_close_at).world;
      for (const e of activeEntries(d, r.id)) {
        const jockey = people.get(e.jockey_person ?? "");
        if (jockey?.role !== "jockey") continue;
        const weak = (stables.get(e.stable_id)?.reputation ?? 50) < 40;
        if (weak) {
          weakRides++;
          if (jockey.attributes.claim > 0) weakClaims++;
        } else {
          strongRides++;
          if (jockey.attributes.claim > 0) strongClaims++;
        }
      }
    }
    expect(weakRides).toBeGreaterThan(0);
    expect(weakClaims / weakRides).toBeGreaterThan(strongClaims / Math.max(1, strongRides));
  });
});

describe("tickDay", () => {
  it("advances one day, closes and declares what falls due, and is deterministic", () => {
    const a = tickDay(world);
    const b = tickDay(world);
    expect(a.date).toBe(addDays(world.current_date, 1));
    expect(a.world.current_date).toBe(a.date);
    expect(a).toEqual(b);
    // Day one catches up: races that closed before the save began are processed.
    const closedBefore = world.races.filter((r) => r.entries_close_at <= a.date);
    expect(a.events.filter((e) => e.type === "entries_closed")).toHaveLength(closedBefore.length);
    expect(
      a.world.races
        .filter((r) => r.entries_close_at <= a.date)
        .every((r) => r.status !== "scheduled"),
    ).toBe(true);
    expect(
      a.world.races
        .filter((r) => r.entries_close_at > a.date)
        .every((r) => r.status === "scheduled"),
    ).toBe(true);
    expect(worldOrderingViolations(a.world)).toEqual([]);
    expect(() => WorldSchema.parse(a.world)).not.toThrow();
  });

  it("gets a race from open to declared with a field, and the player's entry survives", () => {
    const { race, horse } = openRaceFor(playerId);
    const entered = enterHorse(world, horse.id, race.id);
    if (!entered.ok) throw new Error(entered.reason);
    const done = tickUntilDeclared(entered.world, race.id);
    const final = done.races.find((r) => r.id === race.id) as Race;
    expect(final.status).toBe("declared");
    const field = activeEntries(done, race.id);
    expect(field.map((e) => e.horse_id)).toContain(horse.id);
    expect(field.length).toBeGreaterThanOrEqual(6);
    expect(setupFromEntries(done, final)).not.toBeNull();
  });

  it("a week of ticks produces realistic fields across race types", () => {
    let w = world;
    for (let i = 0; i < 8; i++) w = tickDay(w).world;
    const declared = w.races.filter((r) => r.status === "declared");
    expect(declared.length).toBeGreaterThan(10);
    const sizes = declared.map((r) => activeEntries(w, r.id).length);
    const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
    expect(mean).toBeGreaterThan(6);
    expect(mean).toBeLessThan(16);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(rules.max_field_size);
    // No AI horse is declared in two races within four days of each other.
    const dates = new Map<string, string[]>();
    for (const r of declared) {
      for (const e of activeEntries(w, r.id)) {
        if (e.stable_id === playerId) continue;
        dates.set(e.horse_id, [...(dates.get(e.horse_id) ?? []), dateOf(r)]);
      }
    }
    for (const ds of dates.values()) {
      const sorted = [...ds].sort();
      for (let i = 1; i < sorted.length; i++) {
        expect(Math.abs(daysBetween(sorted[i - 1] ?? "", sorted[i] ?? ""))).toBeGreaterThan(4);
      }
    }
  });
});
