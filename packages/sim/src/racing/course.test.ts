import { describe, expect, it } from "vitest";
import { loadTracks } from "../content";
import type { Course } from "../schema";
import { courseCharacterWords, drawBiasFor, effectiveStiffness } from "./course";

const tracks = loadTracks();
const course = (trackId: string, index = 0): Course => {
  const c = tracks.find((t) => t.id === trackId)?.courses[index];
  if (!c) throw new Error(`fixture ${trackId}`);
  return c;
};

/** The ratings table from packages/content/COURSE-NOTES.md, by track id. */
const NOTES: Record<string, [number, number, number, number, number]> = {
  track_newmarket_rowley: [4, 1, 1, 1, 2],
  track_newmarket_july: [3, 2, 2, 2, 2],
  track_ascot: [5, 1, 0, 2, 3],
  track_york: [2, 1, -1, 1, 2],
  track_goodwood: [2, 4, 1, 4, 2],
  track_doncaster: [2, 1, -1, 1, 3],
  track_sandown: [5, 2, 2, 2, 3],
  track_haydock: [2, 1, 0, 2, 5],
  track_chester: [1, 5, 2, 4, 2],
  track_kempton_aw: [1, 3, 1, 3, 1],
  track_lingfield_aw: [1, 4, -1, 3, 1],
  track_wolverhampton_aw: [1, 4, 2, 3, 1],
  track_epsom: [2, 4, 1, 4, 3],
  track_newbury: [2, 1, 0, 1, 2],
  track_windsor: [1, 3, 0, 2, 3],
  track_leicester: [5, 2, 1, 2, 3],
  track_nottingham: [2, 1, -1, 1, 3],
  track_pontefract: [5, 4, 2, 3, 4],
  track_beverley: [5, 4, 2, 3, 3],
  track_redcar: [1, 1, 0, 1, 2],
  track_ripon: [2, 4, 2, 3, 2],
  track_yarmouth: [1, 2, 0, 2, 2],
  track_bath: [4, 4, 1, 3, 2],
  track_brighton: [3, 4, 1, 3, 3],
  track_salisbury: [5, 2, -1, 2, 3],
  track_newcastle_aw: [4, 1, -2, 1, 1],
  track_southwell_aw: [2, 2, -1, 2, 1],
  track_chelmsford_aw: [1, 2, 2, 3, 1],
};

describe("course character content", () => {
  it("every course carries all five ratings, matching COURSE-NOTES.md", () => {
    expect(Object.keys(NOTES)).toHaveLength(28);
    for (const t of tracks) {
      const expected = NOTES[t.id];
      expect(expected, t.id).toBeDefined();
      if (!expected) continue;
      for (const c of t.courses) {
        expect(
          [c.stiffness, c.tightness, c.pace_bias, c.traffic_risk, c.ground_sensitivity],
          `${c.id}`,
        ).toEqual(expected);
      }
    }
  });

  it("Haydock alone has a soft-ground stiffness", () => {
    for (const t of tracks) {
      for (const c of t.courses) {
        if (t.id === "track_haydock") expect(c.stiffness_soft).toBe(4);
        else expect(c.stiffness_soft).toBeUndefined();
      }
    }
  });

  it("draw bias bands overlap the distances the course offers", () => {
    for (const t of tracks) {
      for (const c of t.courses) {
        for (const b of c.draw_bias) {
          const [lo, hi] = b.distance_f;
          expect(lo <= hi).toBe(true);
          expect(
            c.distances_f.some((d) => d >= lo && d <= hi),
            `${c.id} ${lo}-${hi}`,
          ).toBe(true);
        }
      }
    }
  });
});

describe("effectiveStiffness", () => {
  it("steps up on soft ground only where the course says so", () => {
    const haydock = course("track_haydock", 1);
    expect(effectiveStiffness(haydock, 3)).toBe(2);
    expect(effectiveStiffness(haydock, 4)).toBe(2);
    expect(effectiveStiffness(haydock, 5)).toBe(3);
    expect(effectiveStiffness(haydock, 6)).toBe(4);
    expect(effectiveStiffness(haydock, 7)).toBe(4);
    const ascot = course("track_ascot", 1);
    expect(effectiveStiffness(ascot, 7)).toBe(5);
  });
});

describe("drawBiasFor", () => {
  it("matches the band and honours the soft condition", () => {
    const chester = course("track_chester");
    expect(drawBiasFor(chester, 5)?.strength).toBe(3);
    expect(drawBiasFor(chester, 10.5)?.strength).toBe(2);
    const doncasterStraight = course("track_doncaster", 0);
    expect(drawBiasFor(doncasterStraight, 6, 3)).toBeUndefined();
    expect(drawBiasFor(doncasterStraight, 6, 6)?.favoured).toBe("high");
    expect(drawBiasFor(doncasterStraight, 6)?.favoured).toBe("high");
    expect(drawBiasFor(course("track_york", 1), 12)).toBeUndefined();
  });
});

describe("courseCharacterWords", () => {
  it("reads like a racecard note and mentions the draw where it matters", () => {
    const chester = courseCharacterWords(course("track_chester"), 5, 4);
    expect(chester).toBe(
      "A speed track, sharp and turning; front-runners and prominent racers are strongly favoured; getting a run is a real variable. A big advantage to low numbers over this trip.",
    );
    const rowley = courseCharacterWords(course("track_newmarket_rowley", 0), 6, 3);
    expect(rowley).toMatch(
      /^A stiff track, wide and galloping; it pays to race handy; hard-luck stories are rare\./,
    );
    expect(rowley).toMatch(/draw follows the pace/);
    const haydockSoft = courseCharacterWords(course("track_haydock", 1), 12, 6);
    expect(haydockSoft).toMatch(
      /^A stiff track, wide and galloping and it rides much stiffer on this ground;/,
    );
    const doncasterGood = courseCharacterWords(course("track_doncaster", 0), 6, 3);
    expect(doncasterGood).toMatch(/draw only matters here when the ground is soft/);
  });
});
