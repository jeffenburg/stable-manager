import {
  choosePlayerStable,
  generateWorld,
  LENGTH_F,
  type RaceLog,
  tickDay,
  type World,
} from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  boundariesPassed,
  cameraLeft,
  easedAfterLine,
  easedPhaseAfterLine,
  fieldSpeedAt,
  furlongsLeftAt,
  leaderAt,
  leaderIndexAt,
  orderAtTime,
  PRE_ROLL_S,
  PX_PER_FURLONG,
  replayModel,
  sampleAt,
  segmentAt,
  slotY,
  speedAt,
  VIEW,
  zoomAt,
} from "./replay";

const generated = generateWorld("42");
const player = choosePlayerStable(generated);
let world: World = { ...generated, player_stable_id: player.id };
for (let i = 0; i < 12 && world.race_logs.length < 12; i++) world = tickDay(world).world;

function logFor(pred: (distance: number) => boolean): RaceLog {
  const record = world.race_logs.find((r) => pred(r.log.distance_f));
  if (!record) throw new Error("no such race run yet");
  return record.log;
}

const sprint = logFor((d) => d <= 6);
const longer = logFor((d) => d >= 10);

describe("replayModel", () => {
  it("starts every runner at the gate and ends the leader on the line at the winner's time", () => {
    for (const log of [sprint, longer]) {
      const m = replayModel(log);
      expect(m.times[0]).toBe(0);
      expect(m.times).toHaveLength(log.segments.length + 1);
      expect(m.total).toBeCloseTo(log.result.time_s, 1);
      for (const p of m.pos) expect(p[0]).toBe(0);
      expect(leaderAt(m.pos, m.times, m.total)).toBeCloseTo(log.distance_f, 3);
    }
  });

  it("interpolates continuously and monotonically between samples", () => {
    const m = replayModel(longer);
    const p = m.pos[0];
    if (!p) throw new Error("runner");
    let last = -1;
    for (let t = 0; t <= m.total; t += 0.05) {
      const x = sampleAt(p, m.times, t, false);
      expect(x).toBeGreaterThanOrEqual(last);
      last = x;
    }
    // Eased slots stay within the sampled range and end where the sample ends.
    const s = m.slot[0] ?? [];
    const mid = (m.times[1] ?? 0) / 2;
    const between = sampleAt(s, m.times, mid, true);
    expect(between).toBeGreaterThanOrEqual(Math.min(s[0] ?? 0, s[1] ?? 0));
    expect(between).toBeLessThanOrEqual(Math.max(s[0] ?? 0, s[1] ?? 0));
    expect(sampleAt(s, m.times, m.total + 5, true)).toBe(s[s.length - 1]);
  });

  it("keeps a sprint field readable: a length is 18 px and the window is about 50 m", () => {
    const width = 390;
    const windowMetres = (width / PX_PER_FURLONG) * 201.168;
    expect(windowMetres).toBeGreaterThan(45);
    expect(windowMetres).toBeLessThan(65);
    const m = replayModel(sprint);
    const order = orderAtTime(m, m.total);
    const second = order[1];
    if (!second) throw new Error("field");
    const px = second.behind * VIEW.pxPerLength;
    expect(px).toBeCloseTo(second.behind * PX_PER_FURLONG * LENGTH_F, 5);
    expect(order[0]?.behind).toBe(0);
  });

  it("keeps the leader mid-screen and stops when the post reaches the right edge", () => {
    const width = 390;
    const d = 5;
    const start = cameraLeft(0, width, d);
    expect(start).toBeLessThan(0);
    expect((0 - start) * PX_PER_FURLONG).toBeCloseTo(VIEW.anchor * width, 5);
    const atLine = cameraLeft(d, width, d);
    expect((d - atLine) * PX_PER_FURLONG).toBeCloseTo(VIEW.postAnchor * width, 5);
    expect(cameraLeft(d + 1, width, d)).toBe(atLine);
    expect(slotY(0, 10, 140)).toBe(10);
    expect(slotY(15, 10, 140)).toBe(140);
    expect(slotY(7.5, 10, 140)).toBe(75);
  });

  it("eases the field after the line from racing speed to a canter, stride lengthening", () => {
    const v = 0.08;
    expect(easedAfterLine(v, 0).dist).toBe(0);
    expect(easedAfterLine(v, 0).speed).toBeCloseTo(v, 9);
    expect(easedAfterLine(v, VIEW.easeS).speed).toBeCloseTo(v * VIEW.canterSpeed, 9);
    expect(easedAfterLine(v, VIEW.easeS).dist).toBeLessThan(v * VIEW.easeS);
    expect(easedAfterLine(v, VIEW.easeS).dist).toBeGreaterThan(v * VIEW.canterSpeed * VIEW.easeS);
    expect(easedAfterLine(v, VIEW.easeS + 1).dist - easedAfterLine(v, VIEW.easeS).dist).toBeCloseTo(
      v * VIEW.canterSpeed,
      9,
    );
    // Cadence starts at the gallop's and ends at the canter's.
    const early = easedPhaseAfterLine(v, 0.1) / 0.1;
    const late = (easedPhaseAfterLine(v, VIEW.easeS + 1) - easedPhaseAfterLine(v, VIEW.easeS)) / 1;
    expect(early).toBeCloseTo(v / VIEW.strideLengthF, 1);
    expect(late).toBeCloseTo((v * VIEW.canterSpeed) / VIEW.canterStrideF, 9);
    expect(1 / early).toBeLessThan(1 / late);
    expect(PRE_ROLL_S).toBeLessThan(0);
    // The pull-up is smooth: the speed barely moves in the first tenth and the last tenth.
    expect(easedAfterLine(v, 0.1).speed).toBeGreaterThan(v * 0.995);
    expect(easedAfterLine(v, VIEW.easeS - 0.1).speed).toBeLessThan(v * (VIEW.canterSpeed + 0.01));
    // Each runner crosses the line at its own time, the winner first.
    const m = replayModel(sprint);
    expect(m.lineTimes[m.pos.findIndex((p) => (p[p.length - 1] ?? 0) >= m.distance_f - 1e-9)]).toBe(
      m.total,
    );
    expect(Math.min(...m.lineTimes)).toBe(m.total);
    expect(m.last).toBeGreaterThanOrEqual(m.total);
    for (let i = 0; i < m.pos.length; i++) {
      const row = m.pos[i] ?? [];
      const at = row[row.length - 1] ?? 0;
      if (at < m.distance_f - 1e-9) expect(m.lineTimes[i]).toBeGreaterThan(m.total);
    }
  });

  it("past the line nobody runs through a horse ahead of it in or beside its lane", () => {
    for (const log of [sprint, longer]) {
      const m = replayModel(log);
      const S = log.segments.length;
      const n = m.pos.length;
      const past = (i: number, now: number) => {
        const tLine = m.lineTimes[i] ?? m.total;
        if (now <= tLine) return Number.NEGATIVE_INFINITY;
        return easedAfterLine(m.afterV[i] ?? 0, now - tLine).dist;
      };
      let pairs = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j || (m.lineTimes[j] ?? 0) >= (m.lineTimes[i] ?? 0)) continue;
          if (Math.abs((m.slot[i]?.[S] ?? 0) - (m.slot[j]?.[S] ?? 0)) > VIEW.laneHoldSlots)
            continue;
          pairs++;
          // j crossed first: at every moment after i crosses, j is still further past the line.
          for (let tau = 0.05; tau <= VIEW.easeS + 2; tau += 0.25) {
            const now = (m.lineTimes[i] ?? 0) + tau;
            expect(past(j, now), `${j} ahead of ${i} at +${tau}s`).toBeGreaterThan(past(i, now));
          }
        }
      }
      expect(pairs).toBeGreaterThan(0);
      // Nobody is sped up: the ease starts at or under the horse's own speed at the line.
      for (let i = 0; i < n; i++) {
        expect(m.afterV[i] ?? 0).toBeLessThanOrEqual(
          speedAt(m.pos[i] ?? [], m.times, m.total) + 1e-9,
        );
      }
    }
  });

  it("counts boundaries passed and furlongs left as the race unfolds", () => {
    const m = replayModel(longer);
    expect(boundariesPassed(m.times, 0)).toBe(0);
    expect(boundariesPassed(m.times, m.total)).toBe(m.times.length - 1);
    expect(furlongsLeftAt(m, 0)).toBeCloseTo(longer.distance_f, 5);
    expect(furlongsLeftAt(m, m.total)).toBeCloseTo(0, 3);
    const half = furlongsLeftAt(m, m.total / 2);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(longer.distance_f);
  });
});

describe("second pass: effort, stride and camera helpers", () => {
  it("carries energy and events per runner and knows a tight finish", () => {
    for (const log of [sprint, longer]) {
      const m = replayModel(log);
      const S = log.segments.length;
      expect(m.energy).toHaveLength(log.runners.length);
      for (const e of m.energy) {
        expect(e).toHaveLength(S + 1);
        expect(e[0]).toBe(100);
      }
      for (const ev of m.event) expect(ev).toHaveLength(S);
      expect(typeof m.photoFinish).toBe("boolean");
    }
  });

  it("finds the segment, the speed and the field's speed at a time", () => {
    const m = replayModel(longer);
    expect(segmentAt(m.times, 0)).toBe(0);
    expect(segmentAt(m.times, m.total + 5)).toBe(m.times.length - 2);
    const mid = m.total / 2;
    const k = segmentAt(m.times, mid);
    expect(m.times[k] ?? 0).toBeLessThanOrEqual(mid);
    expect(m.times[k + 1] ?? 0).toBeGreaterThan(mid);
    const speeds = m.pos.map((p) => speedAt(p, m.times, mid));
    for (const v of speeds) expect(v).toBeGreaterThan(0);
    const field = fieldSpeedAt(m.pos, m.times, mid);
    expect(field).toBeGreaterThanOrEqual(Math.min(...speeds));
    expect(field).toBeLessThanOrEqual(Math.max(...speeds));
    const li = leaderIndexAt(m.pos, m.times, mid);
    expect(sampleAt(m.pos[li] ?? [], m.times, mid, false)).toBeCloseTo(
      leaderAt(m.pos, m.times, mid),
      9,
    );
  });

  it("zooms in over the last two furlongs and narrows the camera window with it", () => {
    expect(zoomAt(5)).toBe(1);
    expect(zoomAt(2)).toBe(1);
    expect(zoomAt(1)).toBeCloseTo(1 + (VIEW.zoomMax - 1) / 2, 6);
    expect(zoomAt(0)).toBe(VIEW.zoomMax);
    const d = 8;
    expect(cameraLeft(d, 390, d, VIEW.zoomMax)).toBeGreaterThan(cameraLeft(d, 390, d));
  });
});
