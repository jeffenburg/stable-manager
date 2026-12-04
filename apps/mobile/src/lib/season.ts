import type { Fixture, IsoDate, Track, World } from "@stable/sim";
import { seasonStart } from "./format";
import { type UpcomingRace, upcomingRaces } from "./races";
import { type UpcomingRunner, upcomingRunners } from "./runners";
import { type AimedRace, aimedRaces } from "./targets";

/**
 * The season as a whole (DESIGN.md §14 "Season"; brief 6.3b §2; built 4 Dec 2026): the
 * months with their named meetings as bands and our entries and targets in each, and the
 * season's races still to come ranked by prize for a horse with a big target in it. Pure.
 */

export interface MeetingBand {
  name: string;
  character: string | null;
  track: Track;
  days: { fixture: Fixture; day: number; races: number }[];
  /** The band's richest race, for the money on the band. */
  topPrize: number;
}

export interface SeasonMonth {
  /** "2026-06". */
  key: string;
  label: string;
  current: boolean;
  meetings: MeetingBand[];
  runners: UpcomingRunner[];
  aims: AimedRace[];
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function seasonMonths(world: World): SeasonMonth[] {
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const racesByFixture = new Map<string, { count: number; top: number }>();
  for (const r of world.races) {
    const row = racesByFixture.get(r.fixture_id) ?? { count: 0, top: 0 };
    row.count++;
    row.top = Math.max(row.top, r.prize_fund);
    racesByFixture.set(r.fixture_id, row);
  }
  const first = seasonStart(world);
  let last: IsoDate = first;
  for (const f of world.fixtures) if (f.date > last) last = f.date;
  const runners = upcomingRunners(world, first);
  const aims = aimedRaces(world);
  const months: SeasonMonth[] = [];
  for (let key = first.slice(0, 7); key <= last.slice(0, 7); key = nextMonth(key)) {
    const inMonth = world.fixtures.filter((f) => f.date.startsWith(key) && f.meeting_name);
    const byName = new Map<string, Fixture[]>();
    for (const f of inMonth)
      byName.set(f.meeting_name as string, [...(byName.get(f.meeting_name as string) ?? []), f]);
    const meetings: MeetingBand[] = [];
    for (const [name, fixtures] of byName) {
      fixtures.sort((a, b) => a.date.localeCompare(b.date));
      const track = tracks.get(fixtures[0]?.track_id ?? "");
      if (!track) continue;
      meetings.push({
        name,
        character: fixtures[0]?.meeting_character ?? null,
        track,
        days: fixtures.map((f) => ({
          fixture: f,
          day: f.meeting_day ?? 1,
          races: racesByFixture.get(f.id)?.count ?? 0,
        })),
        topPrize: Math.max(...fixtures.map((f) => racesByFixture.get(f.id)?.top ?? 0)),
      });
    }
    meetings.sort((a, b) =>
      (a.days[0]?.fixture.date ?? "").localeCompare(b.days[0]?.fixture.date ?? ""),
    );
    months.push({
      key,
      label: `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`,
      current: world.current_date.startsWith(key),
      meetings,
      runners: runners.filter((r) => r.date.startsWith(key)),
      aims: aims.filter((a) => a.date.startsWith(key)),
    });
  }
  return months;
}

function nextMonth(key: string): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** The season's races still to come, richest first; the finder's filters apply to it. */
export function bigRaces(
  world: World,
  horses: Parameters<typeof upcomingRaces>[2],
): UpcomingRace[] {
  return [...upcomingRaces(world, world.current_date, horses)].sort(
    (a, b) =>
      b.race.prize_fund - a.race.prize_fund ||
      a.date.localeCompare(b.date) ||
      a.race.id.localeCompare(b.race.id),
  );
}
