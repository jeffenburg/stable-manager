import { describe, expect, it } from "vitest";
import { TURF_WEEKS } from "../generate/calendar";
import { loadJurisdiction, loadJurisdictions, loadTracks, loadYearTemplate } from "./index";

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

describe("fixtures/year.json", () => {
  const season = loadYearTemplate();
  const tracks = new Map(loadTracks().map((t) => [t.id, t]));
  const surface = (trackId: string) =>
    tracks.get(trackId)?.courses[0]?.surface === "turf" ? "turf" : "aw";

  it("parses against SeasonTemplateSchema as the 52-week racing year", () => {
    expect(season.weeks).toBe(52);
    expect(season.fixtures.length).toBeGreaterThan(100);
  });

  it("races turf from late March to early November and the all-weather all year, busy in winter", () => {
    const perWeek = new Map<number, { turf: number; aw: number }>();
    for (const f of season.fixtures) {
      for (const w of f.weeks) {
        const row = perWeek.get(w) ?? { turf: 0, aw: 0 };
        row[surface(f.track_id)]++;
        perWeek.set(w, row);
      }
    }
    for (let w = 1; w <= 52; w++) {
      const row = perWeek.get(w) ?? { turf: 0, aw: 0 };
      // The turf weeks (13 to 44 since 7 Dec 2026; 17 to 44 before).
      if (w < TURF_WEEKS.first || w > TURF_WEEKS.last) {
        expect(row.turf, `week ${w}`).toBe(0);
        // The all-weather winter: about twelve meetings a week or more (brief 6.4).
        expect(row.aw, `week ${w}`).toBeGreaterThanOrEqual(12);
      } else expect(row.turf, `week ${w}`).toBeGreaterThan(5);
    }
    // No two-year-old racing from January to mid-March.
    for (const f of season.fixtures) {
      if (f.weeks.some((w) => w <= 12)) {
        for (const r of f.races) expect(r.age, f.id).not.toBe("2yo");
      }
    }
    // The named winter meetings are there.
    const names = new Set(season.fixtures.map((f) => f.meeting_name).filter(Boolean));
    for (const n of ["Winter Derby Trial day", "Winter Derby day", "All-Weather Finals Day"])
      expect(names.has(n)).toBe(true);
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

  it("runs every week of the year with meaningful variety", () => {
    const weeks = new Set(season.fixtures.flatMap((f: { weeks: number[] }) => f.weeks));
    expect(weeks.size).toBe(52);
    const trackIds = new Set(season.fixtures.map((f: { track_id: string }) => f.track_id));
    expect(trackIds.size).toBeGreaterThanOrEqual(10);
  });
});
