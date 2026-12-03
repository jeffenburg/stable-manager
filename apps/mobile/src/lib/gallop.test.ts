import { describe, expect, it } from "vitest";
import { COATS, coatFor, POSE_KEYS, poseAt } from "./gallop";

describe("gallop poses", () => {
  it("wraps: the pose at the end of the stride is the pose at the start", () => {
    const a = poseAt(0);
    const b = poseAt(1);
    for (const k of POSE_KEYS) expect(b[k]).toBeCloseTo(a[k], 6);
    expect(poseAt(-0.25)).toEqual(poseAt(0.75));
  });

  it("moves without corners: neighbouring phases differ by a little", () => {
    for (let i = 0; i < 200; i++) {
      const a = poseAt(i / 200);
      const b = poseAt((i + 1) / 200);
      for (const k of POSE_KEYS) expect(Math.abs(b[k] - a[k]), k).toBeLessThan(4);
    }
  });

  it("labouring drops the head and shortens the stride; pushing drops the jockey and pumps", () => {
    const fresh = poseAt(0.3);
    const tired = poseAt(0.3, 1);
    expect(tired.head).toBeLessThan(fresh.head);
    expect(tired.neck).toBeLessThan(fresh.neck);
    expect(Math.abs(tired.nfU)).toBeLessThan(Math.abs(fresh.nfU));
    const pushed = poseAt(0.3, 0, 1);
    expect(pushed.jockeyLean).toBeLessThan(fresh.jockeyLean);
    expect(Math.abs(fresh.arm)).toBe(0);
    expect(Math.abs(poseAt(0.125, 0, 1).arm)).toBeGreaterThan(10);
  });

  it("gives every horse one coat, the same each time", () => {
    const seen = new Set<string>();
    for (let i = 1; i <= 300; i++) {
      const id = `horse_${String(i).padStart(5, "0")}`;
      const coat = coatFor(id);
      expect(COATS).toContain(coat);
      expect(coatFor(id)).toBe(coat);
      seen.add(coat);
    }
    expect(seen.size).toBe(COATS.length);
  });
});
