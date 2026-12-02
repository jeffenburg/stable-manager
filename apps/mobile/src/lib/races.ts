import {
  formatDistance,
  type Horse,
  type IsoDate,
  isEligible,
  type Race,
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

export interface RaceFilters {
  distance: DistanceBand;
  classBand: ClassBand;
  /** Null means every track. */
  trackId: string | null;
}

export const DEFAULT_FILTERS: RaceFilters = { distance: "all", classBand: "all", trackId: null };

export interface UpcomingRace {
  race: Race;
  date: IsoDate;
  track: Track;
  /** How many of the player's horses could run. */
  eligible: number;
  /** Live entries (declared runners once the race is declared). */
  entered: number;
  /** The player's live entries in the race. */
  ours: number;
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
  const out: UpcomingRace[] = [];
  for (const race of world.races) {
    const fixture = fixtures.get(race.fixture_id);
    const track = tracks.get(race.track_id);
    if (!fixture || !track || fixture.date < from) continue;
    const eligible = horses.filter(
      (h) => isEligible(h, race, { raceDate: fixture.date }).eligible,
    ).length;
    const count = entered.get(race.id) ?? { all: 0, ours: 0 };
    out.push({ race, date: fixture.date, track, eligible, entered: count.all, ours: count.ours });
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
  return list.filter(
    ({ race }) =>
      race.distance_f >= d.min &&
      race.distance_f <= d.max &&
      race.class >= c.min &&
      race.class <= c.max &&
      (f.trackId === null || race.track_id === f.trackId),
  );
}

export interface DateGroup {
  date: IsoDate;
  races: UpcomingRace[];
}

export function groupByDate(list: readonly UpcomingRace[]): DateGroup[] {
  const groups: DateGroup[] = [];
  for (const item of list) {
    const last = groups[groups.length - 1];
    if (last && last.date === item.date) last.races.push(item);
    else groups.push({ date: item.date, races: [item] });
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
