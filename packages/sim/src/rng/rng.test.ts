import { describe, expect, it } from "vitest";
import { createRng, type Rng } from "./rng";

function draw(rng: Rng, n: number, fn: (r: Rng) => number): number[] {
  return Array.from({ length: n }, () => fn(rng));
}

function meanAndSd(xs: number[]): { mean: number; sd: number } {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const variance = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1);
  return { mean, sd: Math.sqrt(variance) };
}

describe("createRng", () => {
  it("is deterministic: same seed, same sequence", () => {
    const a = createRng("determinism");
    const b = createRng("determinism");
    expect(draw(a, 1000, (r) => r.next())).toEqual(draw(b, 1000, (r) => r.next()));
    expect(draw(a, 1000, (r) => r.int(0, 999))).toEqual(draw(b, 1000, (r) => r.int(0, 999)));
    expect(draw(a, 1000, (r) => r.normal(0, 1))).toEqual(draw(b, 1000, (r) => r.normal(0, 1)));
  });

  it("gives different sequences for different seeds", () => {
    const a = draw(createRng("seed-a"), 100, (r) => r.next());
    const b = draw(createRng("seed-b"), 100, (r) => r.next());
    const c = draw(createRng("seed-a "), 100, (r) => r.next());
    expect(a).not.toEqual(b);
    expect(a).not.toEqual(c);
  });

  it("produces pinned values for seed 42 (guards against silent algorithm changes)", () => {
    // If this test fails, every world snapshot changes. Only update it on purpose.
    expect(draw(createRng("42"), 5, (r) => r.next())).toEqual([
      0.023331348318606615, 0.5837189299054444, 0.4696653624996543, 0.4200727224815637,
      0.7995689588133246,
    ]);
    expect(draw(createRng("42"), 10, (r) => r.int(1, 6))).toEqual([1, 4, 3, 3, 5, 6, 1, 2, 2, 3]);
    expect(draw(createRng("42").fork("horses"), 3, (r) => r.next())).toEqual([
      0.4743531672284007, 0.7200064454227686, 0.930010192329064,
    ]);
    expect(draw(createRng("42"), 3, (r) => r.normal(50, 10))).toEqual([
      26.291047440754145, 39.22381905581869, 56.20915262197353,
    ]);
  });
});

describe("next", () => {
  it("stays in [0, 1) and is roughly uniform", () => {
    const xs = draw(createRng("uniform"), 100_000, (r) => r.next());
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    const { mean } = meanAndSd(xs);
    expect(mean).toBeCloseTo(0.5, 2);
    const buckets = new Array<number>(10).fill(0);
    for (const x of xs) buckets[Math.floor(x * 10)] = (buckets[Math.floor(x * 10)] ?? 0) + 1;
    for (const count of buckets) {
      expect(count).toBeGreaterThan(9_500);
      expect(count).toBeLessThan(10_500);
    }
  });
});

describe("int", () => {
  it("is inclusive at both ends and hits every value", () => {
    const seen = new Set(draw(createRng("int"), 5_000, (r) => r.int(-2, 3)));
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2, 3]);
  });

  it("returns min when min === max", () => {
    expect(createRng("int").int(7, 7)).toBe(7);
  });

  it("rejects bad bounds", () => {
    const rng = createRng("int");
    expect(() => rng.int(5, 4)).toThrow(RangeError);
    expect(() => rng.int(0.5, 4)).toThrow(RangeError);
  });
});

describe("pick", () => {
  it("returns elements of the array and covers all of them", () => {
    const items = ["a", "b", "c", "d"] as const;
    const picks = draw(createRng("pick"), 1_000, (r) => items.indexOf(r.pick(items)));
    expect(new Set(picks)).toEqual(new Set([0, 1, 2, 3]));
  });

  it("throws on an empty array", () => {
    expect(() => createRng("pick").pick([])).toThrow(RangeError);
  });
});

describe("normal", () => {
  it("has the requested mean and sd over 100k draws", () => {
    const xs = draw(createRng("normal"), 100_000, (r) => r.normal(50, 10));
    const { mean, sd } = meanAndSd(xs);
    // Standard error of the mean is ~0.03 and of the sd ~0.02; allow 5 SE.
    expect(Math.abs(mean - 50)).toBeLessThan(0.15);
    expect(Math.abs(sd - 10)).toBeLessThan(0.15);
  });

  it("is roughly symmetric and bell-shaped", () => {
    const xs = draw(createRng("normal-shape"), 100_000, (r) => r.normal(0, 1));
    const within1 = xs.filter((x) => Math.abs(x) < 1).length / xs.length;
    const within2 = xs.filter((x) => Math.abs(x) < 2).length / xs.length;
    expect(within1).toBeCloseTo(0.6827, 1);
    expect(within2).toBeCloseTo(0.9545, 1);
    expect(xs.filter((x) => x > 0).length / xs.length).toBeCloseTo(0.5, 1);
  });
});

describe("fork", () => {
  it("is independent of how many draws the parent has made", () => {
    const fresh = createRng("world");
    const used = createRng("world");
    draw(used, 500, (r) => r.next());
    expect(draw(fresh.fork("horses"), 50, (r) => r.next())).toEqual(
      draw(used.fork("horses"), 50, (r) => r.next()),
    );
  });

  it("is independent of the order in which siblings are forked", () => {
    const a = createRng("world");
    const horsesFirst = draw(a.fork("horses"), 50, (r) => r.next());
    const ownersSecond = draw(a.fork("owners"), 50, (r) => r.next());

    const b = createRng("world");
    const ownersFirst = draw(b.fork("owners"), 50, (r) => r.next());
    const horsesSecond = draw(b.fork("horses"), 50, (r) => r.next());

    expect(horsesFirst).toEqual(horsesSecond);
    expect(ownersFirst).toEqual(ownersSecond);
  });

  it("gives distinct streams for distinct labels, and from the parent", () => {
    const parent = createRng("world");
    const horses = draw(parent.fork("horses"), 50, (r) => r.next());
    const owners = draw(parent.fork("owners"), 50, (r) => r.next());
    const parentDraws = draw(parent, 50, (r) => r.next());
    expect(horses).not.toEqual(owners);
    expect(horses).not.toEqual(parentDraws);
    expect(owners).not.toEqual(parentDraws);
  });

  it("does not disturb the parent's stream", () => {
    const a = createRng("world");
    const b = createRng("world");
    b.fork("anything");
    draw(b.fork("else"), 10, (r) => r.next());
    expect(draw(a, 50, (r) => r.next())).toEqual(draw(b, 50, (r) => r.next()));
  });

  it("nests, and records the seed path", () => {
    const horse = createRng("42").fork("horses").fork("horse:17");
    expect(horse.seed).toBe("42/horses/horse:17");
    expect(draw(horse, 10, (r) => r.next())).toEqual(
      draw(createRng("42/horses/horse:17"), 10, (r) => r.next()),
    );
  });
});
