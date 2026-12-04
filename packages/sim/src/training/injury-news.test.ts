import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { closeEntries, declareRunners, enterHorse } from "../racing/entries";
import { createRng } from "../rng";
import type { Horse, Injury, Race, World } from "../schema";
import { addDays } from "../time/date";
import {
  backInTrainingNote,
  INJURY_NEWS,
  injuryEntriesNote,
  injuryMoraleDelta,
  racesMissed,
} from "./injury-news";
import { DIAGNOSES } from "./regimes";

const generated = generateWorld("42", { horses: 600, stables: 20 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };
const mine = start.horses.find(
  (h) => h.stable_id === playerId && h.status === "in_training",
) as Horse;

function injury(severity: number, daysOut: number): Injury {
  return {
    type: "muscle",
    name: "a pulled muscle",
    severity,
    started: start.current_date,
    days_out: daysOut,
    recurrence_risk: 0.1,
    permanent_effects: {},
  };
}

/** Our horse entered in the first race it can enter that runs `days` or more from today. */
function enteredIn(
  days: number,
  pick: (r: Race) => boolean = () => true,
): { world: World; race: Race } {
  const fixtureDate = new Map(start.fixtures.map((f) => [f.id, f.date]));
  const from = addDays(start.current_date, days);
  for (const race of start.races) {
    const d = fixtureDate.get(race.fixture_id) ?? "";
    if (d < from || !pick(race)) continue;
    const r = enterHorse(
      { ...start, current_date: start.current_date },
      mine.id,
      race.id,
      start.current_date,
    );
    if (r.ok) return { world: r.world, race };
  }
  throw new Error("no race to enter");
}

describe("the yard on an injury", () => {
  it("has a long list of diagnoses, every kind named", () => {
    expect(DIAGNOSES.length).toBeGreaterThanOrEqual(25);
    expect(new Set(DIAGNOSES.map((d) => d[0])).size).toBeGreaterThanOrEqual(9);
    for (const [, name, w, lo, hi] of DIAGNOSES) {
      expect(name.length).toBeGreaterThan(3);
      expect(w).toBeGreaterThan(0);
      expect(lo).toBeLessThanOrEqual(hi);
    }
  });

  it("names the entries the horse will miss, from the assistant, with the race linked", () => {
    const { world, race } = enteredIn(3);
    const missed = racesMissed(world, mine, injury(2, 30), world.current_date);
    expect(missed.some((m) => m.race.id === race.id && m.out)).toBe(true);
    const note = injuryEntriesNote(world, mine, injury(2, 30), world.current_date);
    expect(note).not.toBeNull();
    expect(note?.kind).toBe("yard_note");
    expect(note?.race_id).toBe(race.id);
    expect(note?.body).toContain(race.name);
    expect(note?.body).toMatch(/won't make/);
    const vet = world.people.find((p) => p.role === "staff" && p.attributes.staff_role === "vet");
    expect(note?.from_person).not.toBe(vet?.id);
    // A short knock that heals well before the race says nothing.
    expect(
      injuryEntriesNote(world, mine, injury(1, 1), world.current_date)?.body ?? "",
    ).not.toContain("won't make");
  });

  it("weighs on the staff by severity, and more when a big race goes with it", () => {
    const { world } = enteredIn(3);
    const small = injuryMoraleDelta(start, mine, injury(1, 7), start.current_date);
    expect(small).toBe(0);
    expect(injuryMoraleDelta(start, mine, injury(3, 90), start.current_date)).toBe(-2);
    // Our horse aimed at a pattern race it will miss: worse.
    const pattern = start.races.find((r) => r.pattern_level !== null) as Race;
    const aimed: World = {
      ...world,
      horses: world.horses.map((h) =>
        h.id === mine.id
          ? { ...h, state: { ...h.state, plan: { mode: "assistant", target_race_id: pattern.id } } }
          : h,
      ),
    };
    const horse = aimed.horses.find((h) => h.id === mine.id) as Horse;
    const delta = injuryMoraleDelta(aimed, horse, injury(3, 400), start.current_date);
    expect(delta).toBeLessThanOrEqual(-5);
    expect(delta).toBeGreaterThanOrEqual(INJURY_NEWS.moraleFloor);
  });

  it("the head lad says when the horse is back in work, with its fitness", () => {
    const back: Horse = {
      ...mine,
      state: {
        ...mine.state,
        fitness: 48,
        injury_history: [
          {
            ...injury(2, 0),
            started: addDays(start.current_date, -28),
            healed: start.current_date,
          },
        ],
      },
    };
    const note = backInTrainingNote(start, back, start.current_date);
    expect(note?.subject).toContain("back in training");
    expect(note?.body).toContain("4 weeks off");
    expect(note?.body).toContain("48");
  });

  it("an injured horse is never declared: it comes out at declarations, the fee kept", () => {
    const { world, race } = enteredIn(6, (r) => r.race_type === "handicap");
    const hurt: World = {
      ...world,
      horses: world.horses.map((h) =>
        h.id === mine.id ? { ...h, status: "injured" as const } : h,
      ),
    };
    const fixtureDate = hurt.fixtures.find((f) => f.id === race.fixture_id)?.date as string;
    const closed = closeEntries(hurt, race.id, createRng("close"), race.entries_close_at);
    const declared = declareRunners(
      closed.world,
      race.id,
      createRng("dec"),
      addDays(fixtureDate, -2),
    );
    const entry = declared.world.entries.find(
      (e) => e.race_id === race.id && e.horse_id === mine.id,
    );
    if (entry && entry.withdrawn_reason !== "balloted out") {
      expect(entry.declared).toBe(false);
      expect(entry.withdrawn_reason).toBe("injured");
    }
  });
});
