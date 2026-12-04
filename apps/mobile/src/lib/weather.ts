import { ABANDON_WORDS, abandonReason, forecastGoing, type IsoDate, type World } from "@stable/sim";
import { shortTrackName } from "./races";

/**
 * The day's weather and going in a line (DESIGN.md §14 Home and Race finder; brief 6.3b §5;
 * built 4 Dec 2026): one icon and a few words from the fixtures' weather model, and the
 * going at the day's meetings, "Soft at Haydock, Good elsewhere". Pure.
 */

export type WeatherIcon =
  | "sunny-outline"
  | "partly-sunny-outline"
  | "rainy-outline"
  | "thunderstorm-outline"
  | "snow-outline";

export interface DayWeather {
  icon: WeatherIcon;
  /** "Showers, 12°": the corner of Home. */
  short: string;
  /** "Showers, 14°" or "Heavy rain, 9° · Haydock abandoned (waterlogged)". */
  line: string;
}

/** Today's weather across the day's meetings; null when there is no racing. */
export function dayWeather(world: World, date: IsoDate): DayWeather | null {
  const fixtures = world.fixtures.filter((f) => f.date === date);
  if (fixtures.length === 0) return null;
  const rain = Math.max(...fixtures.map((f) => f.weather.rainfall_mm));
  const temp = Math.round(
    fixtures.reduce((s, f) => s + f.weather.temperature_c, 0) / fixtures.length,
  );
  const frost = fixtures.some((f) => f.weather.temperature_c <= 0);
  const [icon, words]: [WeatherIcon, string] = frost
    ? ["snow-outline", "Frost"]
    : rain >= 20
      ? ["thunderstorm-outline", "Heavy rain"]
      : rain >= 8
        ? ["rainy-outline", "Rain"]
        : rain >= 2
          ? ["partly-sunny-outline", "Showers"]
          : temp >= 18
            ? ["sunny-outline", "Dry and warm"]
            : ["sunny-outline", "Dry"];
  const lost = fixtures
    .filter((f) => f.abandoned)
    .map((f) => {
      const track = world.tracks.find((t) => t.id === f.track_id);
      const courses = track
        ? [...new Set(world.races.filter((r) => r.fixture_id === f.id).map((r) => r.course_id))]
            .map((id) => track.courses.find((c) => c.id === id))
            .filter((c): c is NonNullable<typeof c> => c !== undefined)
        : [];
      const reason = abandonReason(f, courses);
      return `${shortTrackName(track?.name ?? "a meeting")} abandoned${reason ? ` (${ABANDON_WORDS[reason]})` : ""}`;
    });
  return {
    icon,
    short: `${words}, ${temp}°`,
    line: `${words}, ${temp}°${lost.length > 0 ? ` · ${lost.join(", ")}` : ""}`,
  };
}

/** "Soft at Haydock, Good elsewhere"; "Good at Newmarket and Ascot"; "" when no racing. */
export function goingLine(world: World, date: IsoDate): string {
  const fixtures = world.fixtures.filter((f) => f.date === date && !f.abandoned);
  const named: { name: string; term: string }[] = [];
  for (const f of fixtures) {
    const track = world.tracks.find((t) => t.id === f.track_id);
    const race = world.races.find((r) => r.fixture_id === f.id);
    if (!track || !race) continue;
    const course = track.courses.find((c) => c.id === race.course_id);
    const jurisdiction = world.jurisdictions.find((j) => j.code === track.jurisdiction);
    if (!course || !jurisdiction) continue;
    const going = f.going ?? forecastGoing(track, f);
    const terms =
      course.surface === "turf" ? jurisdiction.going_terms.turf : jurisdiction.going_terms.aw;
    const term = terms[going - 1] ?? "Good";
    named.push({
      name: shortTrackName(track.name),
      term: term.charAt(0).toUpperCase() + term.slice(1),
    });
  }
  if (named.length === 0) return "";
  const count = new Map<string, number>();
  for (const n of named) count.set(n.term, (count.get(n.term) ?? 0) + 1);
  const common =
    [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "Good";
  const odd = named.filter((n) => n.term !== common);
  if (odd.length === 0) {
    if (named.length <= 3) return `${common} at ${listWords(named.map((n) => n.name))}`;
    return `${common} everywhere`;
  }
  const oddWords = odd.map((n) => `${n.term} at ${n.name}`).join(", ");
  return `${oddWords}, ${common} elsewhere`;
}

function listWords(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}
