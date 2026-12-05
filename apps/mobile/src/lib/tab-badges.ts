import { inbox, type World } from "@stable/sim";
import { upcomingRunners } from "./runners";

/** The counts the bottom bar's tiles wear (DESIGN.md §14): unread inbox, our runners still to run today. */
export interface TabBadges {
  index: number;
  racing: number;
}

export function tabBadges(world: World): TabBadges {
  const unread = inbox(world).filter((m) => m.read_at === null).length;
  const today = world.current_date;
  const racing = upcomingRunners(world).filter(
    (r) =>
      r.date === today &&
      r.race.status !== "run" &&
      r.race.status !== "abandoned" &&
      r.entry.declared &&
      r.entry.withdrawn_reason === null,
  ).length;
  return { index: unread, racing };
}
