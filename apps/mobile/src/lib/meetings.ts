import { addDays, daysBetween, type Fixture, type IsoDate, type World } from "@stable/sim";

/**
 * The named meetings as the screens read them (DESIGN.md §4, §14; brief 6.3b §2; 4 Dec 2026):
 * the next one coming within three weeks for Home's line, and the words for a fixture's
 * day of its meeting. Pure.
 */

const ORDINAL = ["", "one", "two", "three", "four", "five", "six", "seven"];

/** "The Royal meeting, day two" for a fixture of a named meeting; null for an ordinary card. */
export function meetingWords(
  fixture: Pick<Fixture, "meeting_name" | "meeting_day" | "meeting_days">,
): string | null {
  if (!fixture.meeting_name) return null;
  if (!fixture.meeting_day || !fixture.meeting_days || fixture.meeting_days < 2)
    return fixture.meeting_name;
  return `${fixture.meeting_name}, day ${ORDINAL[fixture.meeting_day] ?? fixture.meeting_day}`;
}

export interface NextMeeting {
  name: string;
  character: string | null;
  /** The meeting's first day. */
  start: IsoDate;
  days: number;
  /** Days until it starts; 0 when it is on, negative never. */
  in: number;
  /** When it is on: which day of it today is. */
  today: number | null;
  track_id: string;
}

/** The named meeting on now, or the next within `horizonDays`; null when none. */
export function nextMeeting(world: World, horizonDays = 21): NextMeeting | null {
  const today = world.current_date;
  const named = world.fixtures.filter((f) => f.meeting_name && f.date >= addDays(today, -7));
  if (named.length === 0) return null;
  const byName = new Map<string, Fixture[]>();
  for (const f of named)
    byName.set(f.meeting_name as string, [...(byName.get(f.meeting_name as string) ?? []), f]);
  let best: NextMeeting | null = null;
  for (const [name, fixtures] of byName) {
    fixtures.sort((a, b) => a.date.localeCompare(b.date));
    const first = fixtures[0] as Fixture;
    const last = fixtures[fixtures.length - 1] as Fixture;
    if (last.date < today) continue;
    const onToday = fixtures.find((f) => f.date === today);
    const start = first.date;
    const until = Math.max(0, daysBetween(today, start));
    if (until > horizonDays) continue;
    const candidate: NextMeeting = {
      name,
      character: first.meeting_character ?? null,
      start,
      days: first.meeting_days ?? fixtures.length,
      in: onToday ? 0 : until,
      today: onToday?.meeting_day ?? null,
      track_id: first.track_id,
    };
    if (!best || candidate.in < best.in) best = candidate;
  }
  return best;
}

/** Home's line: "The Royal meeting · 3 weeks", "· Tuesday", "today, day two". */
export function meetingLine(m: NextMeeting): string {
  if (m.today !== null)
    return m.days > 1
      ? `${m.name} · today, day ${ORDINAL[m.today] ?? m.today}`
      : `${m.name} · today`;
  if (m.in === 1) return `${m.name} · tomorrow`;
  if (m.in < 7) return `${m.name} · ${m.in} days`;
  const weeks = Math.round(m.in / 7);
  return `${m.name} · ${weeks === 1 ? "next week" : `${weeks} weeks`}`;
}
