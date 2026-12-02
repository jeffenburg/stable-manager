import { closeEntries, type DayEvent, declareRunners } from "../racing/entries";
import { createRng } from "../rng";
import type { IsoDate, World } from "../schema";
import { addDays } from "../time/date";

/**
 * The day tick (DESIGN.md §3 "The daily loop"), as far as it goes in Session 5:
 * advance the date by one day, close the entries that close today (or that
 * closed before the save began and have not been processed), then declare the
 * races whose declarations close today. Training, money beyond entry fees,
 * races run by the AI and the handicapper come with Phase 2.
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
  let w: World = { ...world, current_date: date };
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
  return { world: w, date, events };
}
