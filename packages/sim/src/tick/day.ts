import { closeEntries, type DayEvent, declareRunners } from "../racing/entries";
import { hasPlayerRunner } from "../racing/instructions";
import { runRace } from "../racing/results";
import { createRng } from "../rng";
import type { IsoDate, World } from "../schema";
import { addDays } from "../time/date";

/**
 * The day tick (DESIGN.md §3 "The daily loop"), as far as it goes in Session 5:
 * advance the date by one day, close the entries that close today (or that
 * closed before the save began and have not been processed), declare the races
 * whose declarations close today, then run every race on today's card in off-time
 * order and write the results back, except the ones with a runner of the player's,
 * which wait for the pre-race screen (DESIGN.md §4). Training, money beyond entry fees and the
 * handicapper come with Phase 2.
 *
 * Deterministic: everything draws from `${seed}/day:${date}`.
 */
export interface DayTick {
  world: World;
  date: IsoDate;
  events: DayEvent[];
}

export function tickDay(world: World): DayTick {
  const date = addDays(world.current_date, 1);
  const rng = createRng(`${world.seed}/day:${date}`);
  // Snapshot the dynamic states first, so the day's changes read against this morning.
  let w: World = {
    ...world,
    current_date: date,
    horses: world.horses.map((h) => ({
      ...h,
      state: {
        ...h.state,
        yesterday: {
          fitness: h.state.fitness,
          fatigue: h.state.fatigue,
          freshness: h.state.freshness,
          condition: h.state.condition,
        },
      },
    })),
  };
  const events: DayEvent[] = [];

  // Races are in id order, which is calendar order.
  for (const race of world.races) {
    let current = w.races.find((r) => r.id === race.id) ?? race;
    if (
      (current.status === "scheduled" || current.status === "entries_open") &&
      current.entries_close_at <= date
    ) {
      const closed = closeEntries(w, race.id, rng.fork(`close:${race.id}`), date);
      w = closed.world;
      if (closed.event) events.push(closed.event);
      current = w.races.find((r) => r.id === race.id) ?? current;
    }
    if (current.status === "entries_closed" && current.decs_close_at <= date) {
      const declared = declareRunners(w, race.id, rng.fork(`declare:${race.id}`), date);
      w = declared.world;
      if (declared.event) events.push(declared.event);
    }
  }
  // The day's racing: every declared race on today's fixtures, in date and off-time
  // order. A race from the save's first day, declared in the catch-up, runs now too.
  const fixtureDate = new Map(w.fixtures.map((f) => [f.id, f.date]));
  const card = w.races
    .filter((r) => r.status === "declared" && (fixtureDate.get(r.fixture_id) ?? "") <= date)
    .sort(
      (a, b) =>
        (fixtureDate.get(a.fixture_id) ?? "").localeCompare(fixtureDate.get(b.fixture_id) ?? "") ||
        a.off_time.localeCompare(b.off_time) ||
        a.id.localeCompare(b.id),
    );
  for (const race of card) {
    // A race of today's with a runner of the player's waits for the pre-race screen;
    // one left over from an earlier day runs now with the last-set instructions.
    if (fixtureDate.get(race.fixture_id) === date && hasPlayerRunner(w, race.id)) {
      const ours = w.entries
        .filter((e) => e.race_id === race.id && e.declared && e.stable_id === w.player_stable_id)
        .map((e) => e.horse_id);
      events.push({ type: "race_pending", race_id: race.id, date, our_horse_ids: ours });
      continue;
    }
    const run = runRace(w, race, date);
    if (!run) continue;
    w = run.world;
    events.push(run.event);
  }
  return { world: w, date, events };
}
