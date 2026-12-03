import { describe, expect, it } from "vitest";
import {
  COATS,
  coatFor,
  GAIT,
  gaitTarget,
  POSE_KEYS,
  type Pose,
  poseAt,
  runnerVariant,
  STRIDE_SECONDS,
  strideSeconds,
} from "./gallop";

const GAITS = [GAIT.canter, GAIT.gallop, GAIT.flatOut, 0.5, 1.5];

const legSwing = (p: ReturnType<typeof poseAt>) =>
  Math.abs(p.nhU) + Math.abs(p.fhU) + Math.abs(p.nfU) + Math.abs(p.ffU);

describe("gallop poses", () => {
  it("wraps: the pose at the end of the stride is the pose at the start, in every gait", () => {
    for (const g of GAITS) {
      const a = poseAt(0, g);
      const b = poseAt(1, g);
      for (const k of POSE_KEYS) expect(b[k]).toBeCloseTo(a[k], 6);
      expect(poseAt(-0.25, g)).toEqual(poseAt(0.75, g));
    }
  });

  it("moves without corners: neighbouring phases differ by a little, in every gait and state", () => {
    for (const g of GAITS) {
      for (let i = 0; i < 200; i++) {
        const a = poseAt(i / 200, g, 1, 1);
        const b = poseAt((i + 1) / 200, g, 1, 1);
        for (const k of POSE_KEYS)
          expect(Math.abs(b[k] - a[k]), `${k} at gait ${g}`).toBeLessThan(4);
      }
    }
  });

  it("blends between gaits: a half gait is between its neighbours", () => {
    for (let i = 0; i < 8; i++) {
      const p = i / 8 + 0.03;
      const c = poseAt(p, GAIT.canter);
      const g = poseAt(p, GAIT.gallop);
      const h = poseAt(p, 0.5);
      for (const k of POSE_KEYS) expect(h[k]).toBeCloseTo((c[k] + g[k]) / 2, 6);
    }
  });

  it("the canter is collected and the flat-out gallop stretched", () => {
    let canterSwing = 0;
    let gallopSwing = 0;
    let flatSwing = 0;
    let canterNeck = 0;
    let gallopNeck = 0;
    let flatNeck = 0;
    let canterBounce = 0;
    let gallopBounce = 0;
    const N = 64;
    for (let i = 0; i < N; i++) {
      const p = i / N;
      const c = poseAt(p, GAIT.canter);
      const g = poseAt(p, GAIT.gallop);
      const f = poseAt(p, GAIT.flatOut);
      canterSwing += legSwing(c);
      gallopSwing += legSwing(g);
      flatSwing += legSwing(f);
      canterNeck += c.neck;
      gallopNeck += g.neck;
      flatNeck += f.neck;
      canterBounce = Math.max(canterBounce, c.bodyY) - Math.min(0, c.bodyY);
      gallopBounce = Math.max(gallopBounce, g.bodyY) - Math.min(0, g.bodyY);
    }
    expect(canterSwing).toBeLessThan(gallopSwing);
    expect(gallopSwing).toBeLessThan(flatSwing);
    expect(canterNeck / N).toBeGreaterThan(gallopNeck / N);
    expect(gallopNeck / N).toBeGreaterThan(flatNeck / N);
    expect(canterBounce).toBeGreaterThan(gallopBounce);
    // The jockey sits up cantering and lies along the neck flat out, driving.
    expect(poseAt(0.3, GAIT.canter).jockeyLean).toBeGreaterThan(
      poseAt(0.3, GAIT.gallop).jockeyLean,
    );
    expect(poseAt(0.3, GAIT.flatOut).jockeyLean).toBeLessThan(poseAt(0.3, GAIT.gallop).jockeyLean);
    expect(Math.abs(poseAt(0.3, GAIT.gallop).arm)).toBe(0);
    expect(Math.abs(poseAt(0.125, GAIT.flatOut).arm)).toBeGreaterThan(10);
  });

  it("labouring shortens the stride and brings the head up; pushing drops the jockey and pumps", () => {
    const fresh = poseAt(0.3);
    const tired = poseAt(0.3, GAIT.gallop, 1);
    expect(tired.neck).toBeGreaterThan(fresh.neck);
    expect(Math.abs(tired.nfU)).toBeLessThan(Math.abs(fresh.nfU));
    // The head rolls through the stride when labouring and is steady when fresh.
    const roll = (labour: number) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < 32; i++) {
        const d = poseAt(i / 32, GAIT.gallop, labour).head - poseAt(i / 32).head;
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
      }
      return hi - lo;
    };
    expect(roll(0)).toBe(0);
    expect(roll(1)).toBeGreaterThan(15);
    const pushed = poseAt(0.3, GAIT.gallop, 0, 1);
    expect(pushed.jockeyLean).toBeLessThan(fresh.jockeyLean);
    expect(Math.abs(fresh.arm)).toBe(0);
    expect(Math.abs(poseAt(0.125, GAIT.gallop, 0, 1).arm)).toBeGreaterThan(10);
  });

  it("the key silhouettes read apart: extension, gather and suspension are different drawings", () => {
    const legs = ["nhU", "nhL", "fhU", "fhL", "nfU", "nfL", "ffU", "ffL"] as const;
    const keys = [0, 0.25, 0.5, 0.75].map((p) => poseAt(p, GAIT.gallop));
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) {
        let diff = 0;
        for (const k of legs) diff += Math.abs((keys[i] as Pose)[k] - (keys[j] as Pose)[k]);
        expect(diff, `keys ${i} and ${j}`).toBeGreaterThan(120);
      }
    }
    // Shoulder and hip swing about 90° across the stride; knees and hocks fold to about 90°.
    let foreMin = 0;
    let foreMax = 0;
    let hindMin = 0;
    let hindMax = 0;
    let kneeFold = 0;
    let hockFold = 0;
    let lift = 0;
    for (let i = 0; i < 64; i++) {
      const p = poseAt(i / 64, GAIT.gallop);
      foreMin = Math.min(foreMin, p.nfU, p.ffU);
      foreMax = Math.max(foreMax, p.nfU, p.ffU);
      hindMin = Math.min(hindMin, p.nhU, p.fhU);
      hindMax = Math.max(hindMax, p.nhU, p.fhU);
      kneeFold = Math.min(kneeFold, p.nfL, p.ffL);
      hockFold = Math.min(hockFold, p.nhL, p.fhL);
      lift = Math.min(lift, p.bodyY);
    }
    expect(foreMax - foreMin).toBeGreaterThanOrEqual(85);
    expect(hindMax - hindMin).toBeGreaterThanOrEqual(85);
    expect(kneeFold).toBeLessThanOrEqual(-85);
    expect(hockFold).toBeLessThanOrEqual(-85);
    expect(lift).toBeLessThanOrEqual(-2);
    // Flat out is longer in the air.
    let flatLift = 0;
    for (let i = 0; i < 64; i++) flatLift = Math.min(flatLift, poseAt(i / 64, GAIT.flatOut).bodyY);
    expect(flatLift).toBeLessThan(lift);
  });

  it("gives every runner its own stride: phase, tempo within ±8%, pitch and carriage", () => {
    const seen = new Set<string>();
    for (let i = 1; i <= 200; i++) {
      const v = runnerVariant(`horse_${String(i).padStart(5, "0")}`, 30 + (i % 60));
      expect(v.phase).toBeGreaterThanOrEqual(0);
      expect(v.phase).toBeLessThan(1);
      expect(v.stride).toBeGreaterThanOrEqual(0.92);
      expect(v.stride).toBeLessThanOrEqual(1.08);
      expect(Math.abs(v.pitch)).toBeLessThanOrEqual(2);
      expect(Math.abs(v.carriage)).toBeLessThanOrEqual(2);
      seen.add(`${v.phase.toFixed(2)}/${v.stride.toFixed(3)}`);
    }
    expect(seen.size).toBeGreaterThan(150);
    expect(runnerVariant("horse_00001", 50)).toEqual(runnerVariant("horse_00001", 50));
    expect(runnerVariant("horse_00001", 90).stride).toBeGreaterThan(
      runnerVariant("horse_00001", 10).stride,
    );
  });

  it("standing blends every leg to straight and the arm still", () => {
    const standing = poseAt(0.3, GAIT.canter, 0, 1, 1);
    for (const k of ["nhU", "nhL", "fhU", "fhL", "nfU", "nfL", "ffU", "ffL"] as const)
      expect(standing[k]).toBe(0);
    expect(Math.abs(standing.arm)).toBe(0);
    const half = poseAt(0.3, GAIT.canter, 0, 0, 0.5);
    const moving = poseAt(0.3, GAIT.canter);
    expect(half.nfU).toBeCloseTo(moving.nfU / 2, 9);
  });

  it("strides take longer cantering than galloping, and least flat out", () => {
    expect(strideSeconds(GAIT.canter)).toBe(STRIDE_SECONDS[0]);
    expect(strideSeconds(GAIT.gallop)).toBe(STRIDE_SECONDS[1]);
    expect(strideSeconds(GAIT.flatOut)).toBe(STRIDE_SECONDS[2]);
    expect(strideSeconds(0.5)).toBeCloseTo((STRIDE_SECONDS[0] + STRIDE_SECONDS[1]) / 2, 9);
    expect(strideSeconds(-1)).toBe(STRIDE_SECONDS[0]);
    expect(strideSeconds(3)).toBe(STRIDE_SECONDS[2]);
  });

  it("picks the gait from speed against par and the effort state", () => {
    expect(gaitTarget(1, false, false)).toBe(GAIT.canter);
    expect(gaitTarget(0.5, true)).toBe(GAIT.canter);
    expect(gaitTarget(0.9, false)).toBe(GAIT.gallop);
    expect(gaitTarget(1.0, false)).toBe(GAIT.gallop);
    expect(gaitTarget(0.9, true)).toBe(GAIT.flatOut);
    expect(gaitTarget(1.08, false)).toBe(GAIT.flatOut);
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
