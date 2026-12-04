import { type MoneyFlow, move } from "../money/money";
import type { Course, Fixture, IsoDate, World } from "../schema";

/**
 * Abandonments (DESIGN.md §4 "Weather and the going"; brief 6.3b §5; built 4 Dec 2026).
 * A turf meeting is lost on the morning when the ground is waterlogged or the frost has got
 * into it: rare on the flat, never on the all-weather. Its races are abandoned, every entry
 * fee is refunded through the ledger, and the paper prints a line. Pure: the weather is
 * already on the fixture, so the decision needs no draw.
 */

export const ABANDON = {
  /** Rainfall on the day at or above this (mm) waterlogs a turf course. */
  waterloggedMm: 32,
  /** A temperature at or below this (°C) is frost in the ground. */
  frostC: 0,
} as const;

export type AbandonReason = "waterlogged" | "frost";

export interface AbandonedEvent {
  type: "abandoned";
  fixture_id: string;
  track_id: string;
  date: IsoDate;
  reason: AbandonReason;
  /** Races lost, and entries of the player's refunded. */
  races: number;
  our_entries: number;
}

/** Why a fixture is lost, or null when racing goes ahead; all-weather cards always do. */
export function abandonReason(fixture: Fixture, courses: readonly Course[]): AbandonReason | null {
  if (courses.length === 0 || courses.some((c) => c.surface !== "turf")) return null;
  if (fixture.weather.rainfall_mm >= ABANDON.waterloggedMm) return "waterlogged";
  if (fixture.weather.temperature_c <= ABANDON.frostC) return "frost";
  return null;
}

export const ABANDON_WORDS: Record<AbandonReason, string> = {
  waterlogged: "waterlogged",
  frost: "frost",
};

/** The morning inspection: today's fixtures that cannot race are abandoned, fees refunded. */
export function abandonFixtures(
  world: World,
  date: IsoDate,
  flow: MoneyFlow,
): { world: World; events: AbandonedEvent[] } {
  const events: AbandonedEvent[] = [];
  let w = world;
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  for (const fixture of world.fixtures) {
    if (fixture.date !== date || fixture.abandoned) continue;
    const track = world.tracks.find((t) => t.id === fixture.track_id);
    if (!track) continue;
    const races = w.races.filter((r) => r.fixture_id === fixture.id && r.status !== "run");
    if (races.length === 0) continue;
    const courses = [...new Set(races.map((r) => r.course_id))]
      .map((id) => track.courses.find((c) => c.id === id))
      .filter((c): c is Course => c !== undefined);
    const reason = abandonReason(fixture, courses);
    if (!reason) continue;
    const raceIds = new Set(races.map((r) => r.id));
    let ours = 0;
    const entries = w.entries.map((e) => {
      if (!raceIds.has(e.race_id) || e.withdrawn_reason !== null) return e;
      const horse = horses.get(e.horse_id);
      const stable = w.stables.find((s) => s.id === e.stable_id);
      const race = races.find((r) => r.id === e.race_id);
      if (e.fee > 0) {
        w = move(
          w,
          {
            stable_id: e.stable_id,
            date,
            category: "entry_fee",
            amount: e.fee,
            counterparty:
              horse && stable && horse.owner_id !== stable.trainer_person ? horse.owner_id : null,
            reference: e.horse_id,
            note: `Abandoned: ${horse?.name ?? e.horse_id}, ${race?.name ?? "the race"} at ${track.name} (${ABANDON_WORDS[reason]}); fee refunded`,
          },
          flow,
        );
      }
      if (e.stable_id === w.player_stable_id) ours++;
      return { ...e, withdrawn_reason: "abandoned" };
    });
    w = {
      ...w,
      entries,
      fixtures: w.fixtures.map((f) => (f.id === fixture.id ? { ...f, abandoned: true } : f)),
      races: w.races.map((r) => (raceIds.has(r.id) ? { ...r, status: "abandoned" as const } : r)),
    };
    events.push({
      type: "abandoned",
      fixture_id: fixture.id,
      track_id: track.id,
      date,
      reason,
      races: races.length,
      our_entries: ours,
    });
  }
  return { world: w, events };
}
