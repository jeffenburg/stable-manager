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
  furlongsLeftAt,
  leaderAt,
  orderAtTime,
  PX_PER_FURLONG,
  replayModel,
  sampleAt,
  slotY,
  VIEW,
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

  it("keeps a sprint field readable: a length is 12 px and the window is about 80 m", () => {
    const width = 390;
    const windowMetres = (width / PX_PER_FURLONG) * 201.168;
    expect(windowMetres).toBeGreaterThan(60);
    expect(windowMetres).toBeLessThan(90);
    const m = replayModel(sprint);
    const order = orderAtTime(m, m.total);
    const second = order[1];
    if (!second) throw new Error("field");
    const px = second.behind * VIEW.pxPerLength;
    expect(px).toBeCloseTo(second.behind * PX_PER_FURLONG * LENGTH_F, 5);
    expect(order[0]?.behind).toBe(0);
  });

  it("anchors the camera on the leader and stops at the line", () => {
    const width = 390;
    const d = 5;
    const start = cameraLeft(0, width, d);
    expect(start).toBeLessThan(0);
    expect((0 - start) * PX_PER_FURLONG).toBeCloseTo(VIEW.anchor * width, 5);
    const atLine = cameraLeft(d, width, d);
    expect((d - atLine) * PX_PER_FURLONG).toBeCloseTo(VIEW.anchor * width, 5);
    expect(cameraLeft(d + 1, width, d)).toBe(atLine);
    expect(slotY(0, 150, 10)).toBe(10);
    expect(slotY(15, 150, 10)).toBe(140);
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
