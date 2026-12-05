import {
  activeJockeys,
  type Jockey,
  type JockeyRecord,
  jockeyRecords,
  jockeyStars,
  overallStars,
  type World,
} from "@stable/sim";

/**
 * The jockeys as the screens show them (DESIGN.md §9 "The jockeys"; 5 Dec 2026): the public view
 * only (stars, record, claim, weight), never the attributes themselves. Pure.
 */

/** "★★★½" for 3.5 stars, out of five. */
export function starString(stars: number): string {
  const full = Math.floor(stars);
  return `${"★".repeat(full)}${stars - full >= 0.5 ? "½" : ""}`;
}

/** "8-6" for 118 lb: stones and pounds, as a racecard prints it. */
export function stonesPounds(lb: number): string {
  return `${Math.floor(lb / 14)}-${lb % 14}`;
}

export interface JockeyRow {
  jockey: Jockey;
  name: string;
  /** "(7)" style claim, or "". */
  claim: string;
  stars: number;
  record: JockeyRecord;
  weight: string;
}

/** Every rider still riding, this season's winners first, then the stars. */
export function jockeyRows(world: World): JockeyRow[] {
  const year = Number(world.current_date.slice(0, 4));
  const records = jockeyRecords(world, year);
  return activeJockeys(world)
    .map((j) => ({
      jockey: j,
      name: `${j.first_name} ${j.last_name}`,
      claim: j.attributes.claim > 0 ? `(${j.attributes.claim})` : "",
      stars: overallStars(jockeyStars(world, j)),
      record: records.get(j.id) ?? {
        rides: 0,
        wins: 0,
        places: 0,
        strike_rate: 0,
        prize: 0,
        pattern_wins: 0,
      },
      weight: stonesPounds(j.attributes.riding_weight),
    }))
    .sort(
      (a, b) =>
        b.record.wins - a.record.wins || b.stars - a.stars || (a.jockey.id < b.jockey.id ? -1 : 1),
    );
}
