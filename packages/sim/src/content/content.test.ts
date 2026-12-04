import { describe, expect, it } from "vitest";
import { loadJurisdiction, loadJurisdictions, loadSummerSeason, loadTracks } from "./index";

const EXPECTED_TRACKS = [
  "Newmarket (Rowley Mile)",
  "Newmarket (July Course)",
  "Ascot",
  "York",
  "Goodwood",
  "Doncaster",
  "Sandown Park",
  "Kempton Park (AW)",
  "Lingfield Park (AW)",
  "Wolverhampton (AW)",
  "Chester",
  "Haydock Park",
  "Epsom Downs",
  "Newbury",
  "Windsor",
  "Leicester",
  "Nottingham",
  "Pontefract",
  "Beverley",
  "Redcar",
  "Ripon",
  "Great Yarmouth",
  "Bath",
  "Brighton",
  "Salisbury",
  "Newcastle (AW)",
  "Southwell (AW)",
  "Chelmsford City (AW)",
];

describe("jurisdictions.json", () => {
  it("parses against JurisdictionSchema and contains GB", () => {
    const all = loadJurisdictions();
    expect(all.length).toBeGreaterThanOrEqual(1);
    const gb = loadJurisdiction("GB");
    expect(gb.currency).toBe("GBP");
    expect(gb.going_terms.turf[3]).toBe("Good");
    expect(gb.rules.prize_distribution.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1);
  });

  it("throws for an unknown code", () => {
    expect(() => loadJurisdiction("ZZ")).toThrow();
  });
});

describe("tracks.json", () => {
  const tracks = loadTracks();
  const gb = loadJurisdiction("GB");

  it("parses against TrackSchema with the 28 GB flat tracks", () => {
    expect(tracks.map((t) => t.name)).toEqual(EXPECTED_TRACKS);
  });

  it("has unique track and course ids, and courses point at their track", () => {
    const trackIds = tracks.map((t) => t.id);
    expect(new Set(trackIds).size).toBe(trackIds.length);
    const courseIds = tracks.flatMap((t) => t.courses.map((c) => c.id));
    expect(new Set(courseIds).size).toBe(courseIds.length);
    for (const t of tracks) {
      for (const c of t.courses) expect(c.track_id).toBe(t.id);
    }
  });

  it("references travel hubs that exist in the GB jurisdiction", () => {
    const hubs = new Set(gb.travel_hubs.map((h) => h.id));
    for (const t of tracks) {
      expect(t.jurisdiction).toBe("GB");
      expect(hubs.has(t.nearest_hub)).toBe(true);
    }
  });

  it("is flat only, with distances in ascending order and draw bias on offered distances", () => {
    for (const t of tracks) {
      for (const c of t.courses) {
        expect(c.code).toBe("flat");
        const sorted = [...c.distances_f].sort((a, b) => a - b);
        expect(c.distances_f).toEqual(sorted);
        if (c.handedness === "straight") {
          expect(c.straight_length_f).toBeGreaterThanOrEqual(Math.max(...c.distances_f) - 0.01);
        }
      }
    }
  });

  it("all-weather tracks run on a synthetic surface and turf tracks on turf", () => {
    for (const t of tracks) {
      const aw = t.name.includes("(AW)");
      for (const c of t.courses) {
        if (aw) expect(["polytrack", "tapeta", "fibresand"]).toContain(c.surface);
        else expect(c.surface).toBe("turf");
      }
    }
  });

  it("sits inside Great Britain", () => {
    for (const t of tracks) {
      expect(t.location.lat).toBeGreaterThan(49.5);
      expect(t.location.lat).toBeLessThan(59);
      expect(t.location.lng).toBeGreaterThan(-8);
      expect(t.location.lng).toBeLessThan(2);
    }
  });
});

describe("fixtures/summer-16.json", () => {
  const season = loadSummerSeason();
  const tracks = new Map(loadTracks().map((t) => [t.id, t]));

  it("parses against SeasonTemplateSchema as a 30-week season", () => {
    expect(season.weeks).toBe(30);
    expect(season.fixtures.length).toBeGreaterThan(20);
  });

  it("only schedules weeks inside the season at known tracks", () => {
    for (const f of season.fixtures) {
      expect(tracks.has(f.track_id)).toBe(true);
      for (const w of f.weeks) expect(w).toBeLessThanOrEqual(season.weeks);
      expect(new Set(f.weeks).size).toBe(f.weeks.length);
    }
  });

  it("every race slot runs over a distance its track offers, with unique ids", () => {
    const ids = new Set<string>();
    for (const f of season.fixtures) {
      const track = tracks.get(f.track_id);
      for (const slot of f.races) {
        expect(ids.has(slot.id)).toBe(false);
        ids.add(slot.id);
        const offered = track?.courses.some((c) => c.distances_f.includes(slot.distance_f));
        expect(offered, `${f.id} ${slot.id}: ${track?.name} has no ${slot.distance_f}f`).toBe(true);
        if (slot.pattern_level !== null) {
          expect(slot.class).toBe(1);
          // Hand-written pattern races are named; the generated Listed and Group 3
          // features on the weekly cards are named by the sim from their level.
          if (!f.id.endsWith("_reg")) expect(slot.fixed_name).not.toBeNull();
          else expect(["listed", "group3"]).toContain(slot.pattern_level);
        }
      }
    }
  });

  it("runs every week of the season with meaningful variety", () => {
    const weeks = new Set(season.fixtures.flatMap((f) => f.weeks));
    expect(weeks.size).toBe(30);
    const trackIds = new Set(season.fixtures.map((f) => f.track_id));
    expect(trackIds.size).toBeGreaterThanOrEqual(10);
  });
});
