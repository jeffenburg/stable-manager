import {
  type AgeCondition,
  entriesOpenAt,
  formatDistance,
  type Horse,
  type IsoDate,
  isEligible,
  patternWinnerIds,
  type Race,
  type RaceType,
  type Track,
  type World,
} from "@stable/sim";

/** Race finder logic: upcoming races, filters, grouping, eligibility counts. Pure. */

export const DISTANCE_BANDS = [
  { key: "all", label: "All", min: 0, max: 99 },
  { key: "sprint", label: "5–6f", min: 5, max: 6.99 },
  { key: "mile", label: "7–8f", min: 7, max: 8.99 },
  { key: "middle", label: "9–12f", min: 9, max: 12.99 },
  { key: "staying", label: "13f+", min: 13, max: 99 },
] as const;
export type DistanceBand = (typeof DISTANCE_BANDS)[number]["key"];

export const CLASS_BANDS = [
  { key: "all", label: "All", min: 1, max: 7 },
  { key: "top", label: "Cl 1–2", min: 1, max: 2 },
  { key: "mid", label: "Cl 3–4", min: 3, max: 4 },
  { key: "low", label: "Cl 5–7", min: 5, max: 7 },
] as const;
export type ClassBand = (typeof CLASS_BANDS)[number]["key"];

/** Race types grouped the way a trainer thinks of them. */
export const RACE_TYPE_GROUPS = [
  { key: "all", label: "All", types: [] as RaceType[] },
  { key: "maiden", label: "Maiden", types: ["maiden"] as RaceType[] },
  { key: "novice", label: "Novice", types: ["novice"] as RaceType[] },
  { key: "handicap", label: "Handicap", types: ["handicap"] as RaceType[] },
  { key: "conditions", label: "Conditions", types: ["conditions"] as RaceType[] },
  { key: "pattern", label: "Listed / Group", types: ["listed", "group"] as RaceType[] },
  { key: "selling", label: "Seller / Claimer", types: ["seller", "claimer"] as RaceType[] },
  { key: "auction", label: "Auction", types: ["auction", "median_auction"] as RaceType[] },
] as const;
export type RaceTypeGroup = (typeof RACE_TYPE_GROUPS)[number]["key"];

export const AGE_OPTIONS: ReadonlyArray<{ key: AgeCondition | "all"; label: string }> = [
  { key: "all", label: "All" },
  { key: "2yo", label: "2yo" },
  { key: "3yo", label: "3yo" },
  { key: "3yo+", label: "3yo+" },
  { key: "4yo+", label: "4yo+" },
];

export interface RaceFilters {
  distance: DistanceBand;
  /** One distance in furlongs, or null for the band above. */
  exactDistance: number | null;
  classBand: ClassBand;
  raceType: RaceTypeGroup;
  age: AgeCondition | "all";
  /** Null means every track. */
  trackId: string | null;
  /** One meeting (a fixture id), or null. Set from Home's "Local this week". */
  fixtureId: string | null;
  /** Only races that still take an entry today. */
  openOnly: boolean;
  /** Only races this horse of ours could run in (the finder opened from its profile). */
  horseId: string | null;
}

export const DEFAULT_FILTERS: RaceFilters = {
  distance: "all",
  exactDistance: null,
  classBand: "all",
  raceType: "all",
  age: "all",
  trackId: null,
  fixtureId: null,
  openOnly: false,
  horseId: null,
};

/** How many filters differ from the default, for the Filter button's badge. */
export function activeFilterCount(f: RaceFilters): number {
  let n = 0;
  if (f.distance !== "all") n++;
  if (f.exactDistance !== null) n++;
  if (f.classBand !== "all") n++;
  if (f.raceType !== "all") n++;
  if (f.age !== "all") n++;
  if (f.trackId !== null) n++;
  if (f.fixtureId !== null) n++;
  if (f.openOnly) n++;
  if (f.horseId !== null) n++;
  return n;
}

/** Every distance that appears in the list, in furlongs, ascending. */
export function distancesIn(list: readonly UpcomingRace[]): number[] {
  return [...new Set(list.map((r) => r.race.distance_f))].sort((a, b) => a - b);
}

export interface UpcomingRace {
  race: Race;
  date: IsoDate;
  track: Track;
  /** How many of the player's horses could run, and which. */
  eligible: number;
  eligibleIds: string[];
  /** Live entries (declared runners once the race is declared). */
  entered: number;
  /** The player's live entries in the race. */
  ours: number;
  /** The race still takes an entry on `from` (the day the list was built for). */
  open: boolean;
  /** The day entries open (DESIGN.md §7); before it the race is for aiming at only. */
  opens: IsoDate;
}

/**
 * Whether a race takes an entry on `today`: open, or a pattern race before declarations.
 * With the race's date, not before its window opens (DESIGN.md §7).
 */
export function acceptsEntries(race: Race, today: IsoDate, raceDate?: IsoDate): boolean {
  if (raceDate !== undefined && today < entriesOpenAt(race, raceDate)) return false;
  if (race.status === "scheduled" || race.status === "entries_open") {
    return (
      today <= race.entries_close_at || (race.pattern_level !== null && today < race.decs_close_at)
    );
  }
  if (race.status === "entries_closed") {
    return race.pattern_level !== null && today < race.decs_close_at;
  }
  return false;
}

/** Races on or after `from`, in date and off-time order, with eligibility counts for `horses`. */
export function upcomingRaces(
  world: World,
  from: IsoDate,
  horses: readonly Horse[],
): UpcomingRace[] {
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const entered = new Map<string, { all: number; ours: number }>();
  for (const e of world.entries) {
    if (e.withdrawn_reason !== null) continue;
    const acc = entered.get(e.race_id) ?? { all: 0, ours: 0 };
    acc.all += 1;
    if (e.stable_id === world.player_stable_id) acc.ours += 1;
    entered.set(e.race_id, acc);
  }
  const patternWinners = patternWinnerIds(world);
  const out: UpcomingRace[] = [];
  for (const race of world.races) {
    const fixture = fixtures.get(race.fixture_id);
    const track = tracks.get(race.track_id);
    if (!fixture || !track || fixture.date < from || race.status === "abandoned") continue;
    const eligibleIds = horses
      // Listed whatever the horse's fitness or injury (7 Dec 2026, the user: "I don't care if
      // she's fit to see a list"); entering still checks.
      .filter(
        (h) =>
          isEligible(h.status === "injured" ? { ...h, status: "in_training" } : h, race, {
            raceDate: fixture.date,
            patternWinners,
          }).eligible,
      )
      .map((h) => h.id);
    const count = entered.get(race.id) ?? { all: 0, ours: 0 };
    out.push({
      race,
      date: fixture.date,
      track,
      eligible: eligibleIds.length,
      eligibleIds,
      entered: count.all,
      ours: count.ours,
      open: acceptsEntries(race, from, fixture.date),
      opens: entriesOpenAt(race, fixture.date),
    });
  }
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.race.off_time.localeCompare(b.race.off_time) ||
      a.race.id.localeCompare(b.race.id),
  );
}

export function filterRaces(list: readonly UpcomingRace[], f: RaceFilters): UpcomingRace[] {
  const d = DISTANCE_BANDS.find((b) => b.key === f.distance) ?? DISTANCE_BANDS[0];
  const c = CLASS_BANDS.find((b) => b.key === f.classBand) ?? CLASS_BANDS[0];
  const group = RACE_TYPE_GROUPS.find((g) => g.key === f.raceType) ?? RACE_TYPE_GROUPS[0];
  return list.filter(
    ({ race, open, eligibleIds }) =>
      race.distance_f >= d.min &&
      race.distance_f <= d.max &&
      (f.exactDistance === null || race.distance_f === f.exactDistance) &&
      race.class >= c.min &&
      race.class <= c.max &&
      (group.types.length === 0 || group.types.includes(race.race_type)) &&
      (f.age === "all" || race.conditions.age === f.age) &&
      (f.trackId === null || race.track_id === f.trackId) &&
      (f.fixtureId === null || race.fixture_id === f.fixtureId) &&
      (!f.openOnly || open) &&
      (f.horseId === null || eligibleIds.includes(f.horseId)),
  );
}

export interface MeetingGroup {
  track: Track;
  /** The fixture's going once announced, else null. */
  going: number | null;
  races: UpcomingRace[];
}

export interface DateGroup {
  date: IsoDate;
  meetings: MeetingGroup[];
}

/** The months ("2026-11") the groups cover, in order: the finder's month bar. */
export function monthsIn(groups: readonly DateGroup[]): string[] {
  const months: string[] = [];
  for (const g of groups) {
    const m = g.date.slice(0, 7);
    if (months[months.length - 1] !== m) months.push(m);
  }
  return months;
}

/** The month to show: the chosen one while it still has races, else the first with any. */
export function shownMonth(months: readonly string[], chosen: string | null): string | null {
  if (chosen && months.includes(chosen)) return chosen;
  return months[0] ?? null;
}

/** Races by date, then by meeting within the date, in the list's order. */
export function groupByDate(list: readonly UpcomingRace[], world?: World): DateGroup[] {
  const goingByFixture = new Map(world?.fixtures.map((f) => [f.id, f.going]) ?? []);
  const groups: DateGroup[] = [];
  for (const item of list) {
    let day = groups[groups.length - 1];
    if (!day || day.date !== item.date) {
      day = { date: item.date, meetings: [] };
      groups.push(day);
    }
    let meeting = day.meetings.find((m) => m.track.id === item.track.id);
    if (!meeting) {
      meeting = {
        track: item.track,
        going: goingByFixture.get(item.race.fixture_id) ?? null,
        races: [],
      };
      day.meetings.push(meeting);
    }
    meeting.races.push(item);
  }
  return groups;
}

/** Tracks that appear in the list, for the track filter, in name order. */
export function tracksIn(list: readonly UpcomingRace[]): Track[] {
  const seen = new Map<string, Track>();
  for (const { track } of list) seen.set(track.id, track);
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** "Newmarket (Rowley)", "Kempton (AW)", "Sandown": short enough for a row. */
export function shortTrackName(name: string): string {
  return name
    .replace(" (Rowley Mile)", " (Rowley)")
    .replace(" (July Course)", " (July)")
    .replace(" Park", "")
    .trim();
}

/** "Class 3 Handicap" from a generic name, or the fixed name of a pattern race. */
export function raceTitle(race: Race): string {
  return race.pattern_level ? race.name : race.name.replace(/, [^,]+$/, "");
}

/** "0–80 · 3yo+ · fillies" style conditions line. */
export function conditionsLine(race: Race): string {
  const parts: string[] = [];
  const band = race.conditions.rating_band;
  if (band) parts.push(`${band.min}–${band.max}`);
  parts.push(race.conditions.age);
  if (race.conditions.sex === "fillies") parts.push("fillies");
  if (race.conditions.sex === "fillies_and_mares") parts.push("fillies & mares");
  if (race.conditions.sex === "colts_and_geldings") parts.push("colts & geldings");
  if (race.race_type === "novice" && race.conditions.novice_max_wins !== null) {
    parts.push(`novices (≤${race.conditions.novice_max_wins} wins)`);
  }
  if (race.race_type === "maiden") parts.push("maidens");
  // Claimers and sellers say what happens after the race (6 Dec 2026).
  if (race.race_type === "claimer" && race.conditions.claiming_price) {
    parts.push(`claiming £${race.conditions.claiming_price.toLocaleString("en-GB")}`);
  }
  if (race.race_type === "seller") parts.push("winner sold at auction");
  return parts.join(" · ");
}

export function distanceLabel(race: Race): string {
  return formatDistance(race.distance_f);
}

/** Prize money by place from the jurisdiction's distribution. */
export function prizeBreakdown(
  prizeFund: number,
  distribution: readonly number[],
): Array<{ place: string; amount: number }> {
  const places = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];
  return distribution.map((share, i) => ({
    place: places[i] ?? `${i + 1}th`,
    amount: Math.round(prizeFund * share),
  }));
}
