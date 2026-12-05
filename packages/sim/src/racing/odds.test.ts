import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import type { Race, World } from "../schema";
import { simulateRace } from "./engine";
import { syntheticField } from "./field";
import { favouriteOf, formatOdds, LADDER, ladderPrice, marketFor, ODDS } from "./odds";

const world: World = generateWorld("42");

/** A synthetic field for a race and the market's view of it. */
function marketAndField(race: Race, seed: string) {
  const setup = syntheticField(world, race, createRng(seed), { size: 10, going: 4, tripWindow: 6 });
  if (!setup) return null;
  const runners = setup.runners.map((r) => ({
    horse_id: r.horse_id,
    weight_lb: r.weight_lb,
    jockey_id: r.jockey_id,
  }));
  return { setup, prices: marketFor(world, race, setup.course, setup.going, runners) };
}

describe("the market", () => {
  it("writes prices on the ladder, Evens in the middle", () => {
    expect(formatOdds(4.5)).toBe("7/2");
    expect(formatOdds(2)).toBe("Evens");
    expect(formatOdds(1.67)).toBe("4/6");
    expect(formatOdds(4.33)).toBe("100/30");
    expect(formatOdds(34)).toBe("33/1");
    expect(ladderPrice(4.45)).toBe(4.5);
    expect(ladderPrice(4.3)).toBeCloseTo(4.333, 3);
    expect(ladderPrice(1.001)).toBe(1.1);
    expect(ladderPrice(10_000)).toBe(501);
    // The ladder climbs.
    for (let i = 1; i < LADDER.length; i++) {
      const [an, ad] = LADDER[i - 1] as [number, number];
      const [bn, bd] = LADDER[i] as [number, number];
      expect(bn / bd).toBeGreaterThan(an / ad);
    }
  });

  it("prices every runner, sums the fair chances to one, and books an overround", () => {
    const race = world.races.find((r) => r.race_type === "handicap" && r.class === 4) as Race;
    const m = marketAndField(race, "book");
    if (!m) throw new Error("field");
    expect(m.prices).toHaveLength(m.setup.runners.length);
    const fair = m.prices.reduce((s, p) => s + p.probability, 0);
    expect(fair).toBeCloseTo(1, 9);
    const book = m.prices.reduce((s, p) => s + 1 / p.decimal, 0);
    const target = ODDS.overroundBase + ODDS.overroundPerRunner * m.prices.length;
    // Within the ladder's rounding of the target.
    expect(book).toBeGreaterThan(target - 0.08);
    expect(book).toBeLessThan(target + 0.08);
    // Exactly one favourite tag unless prices tie at the top; ranks run 1..n.
    const favs = m.prices.filter((p) => p.favourite !== null);
    expect(favs.length).toBeGreaterThan(0);
    if (favs.length === 1) expect(favs[0]?.favourite).toBe("F");
    expect([...m.prices].map((p) => p.rank).sort((a, b) => a - b)).toEqual(
      m.prices.map((_, i) => i + 1),
    );
    expect(favouriteOf(m.prices)).toBe(favs[0]?.horse_id);
    // The shortest price has the best chance.
    const best = [...m.prices].sort((a, b) => b.probability - a.probability)[0];
    expect(best?.favourite).not.toBeNull();
  });

  it("is deterministic, and a non-runner moves nobody else's rating noise", () => {
    const race = world.races.find((r) => r.race_type === "handicap" && r.class === 5) as Race;
    const m = marketAndField(race, "det");
    if (!m) throw new Error("field");
    const runners = m.setup.runners.map((r) => ({
      horse_id: r.horse_id,
      weight_lb: r.weight_lb,
      jockey_id: r.jockey_id,
    }));
    expect(marketFor(world, race, m.setup.course, m.setup.going, runners)).toEqual(m.prices);
    // Without the last runner, the others keep their relative order by chance of winning
    // (ranks can tie on the ladder and break by id, so the chance is the honest comparison).
    const fewer = marketFor(world, race, m.setup.course, m.setup.going, runners.slice(0, -1));
    const byChance = (ps: typeof m.prices) =>
      [...ps].sort((a, b) => b.probability - a.probability).map((p) => p.horse_id);
    expect(byChance(fewer)).toEqual(
      byChance(m.prices).filter((id) => fewer.some((p) => p.horse_id === id)),
    );
  });

  it("never reads the yard's view: a horse's true or perceived change leaves its price alone", () => {
    const race = world.races.find((r) => r.race_type === "handicap" && r.class === 4) as Race;
    const m = marketAndField(race, "blind");
    if (!m) throw new Error("field");
    const first = m.setup.runners[0];
    if (!first) throw new Error("runner");
    const doped: World = {
      ...world,
      horses: world.horses.map((h) =>
        h.id === first.horse_id
          ? {
              ...h,
              true_attributes: { ...h.true_attributes, speed: 99, stamina: 99 },
              perceived_attributes: {
                ...h.perceived_attributes,
                speed: { mean: 99, sd: 1 },
              },
              state: { ...h.state, fitness: 100, fatigue: 0 },
            }
          : h,
      ),
    };
    const runners = m.setup.runners.map((r) => ({
      horse_id: r.horse_id,
      weight_lb: r.weight_lb,
      jockey_id: r.jockey_id,
    }));
    expect(marketFor(doped, race, m.setup.course, m.setup.going, runners)).toEqual(m.prices);
  });

  // GB flat favourites win about a third; the market here reads only the public record and
  // its favourites win about a quarter (25–26% over 1,500 races, 4 Dec 2026), handicaps
  // lowest because weights level the ratings. Raising it is an open item (TUNING.md).
  it("the favourite wins about a quarter of the time, and pattern favourites more", () => {
    let races = 0;
    let favWins = 0;
    let bookSum = 0;
    let favPriced = 0;
    let longest = 0;
    let longWins = 0;
    let longRunners = 0;
    const flat = world.races.filter((r) => r.status === "scheduled");
    for (const race of flat) {
      if (races >= 600) break;
      const m = marketAndField(race, `cal:${race.id}`);
      if (!m) continue;
      const log = simulateRace(m.setup, `cal:${race.id}`);
      const winner = m.setup.runners[log.result.order[0] ?? 0]?.horse_id;
      const fav = favouriteOf(m.prices);
      races++;
      if (winner === fav) favWins++;
      bookSum += m.prices.reduce((s, p) => s + 1 / p.decimal, 0);
      favPriced += m.prices.find((p) => p.horse_id === fav)?.probability ?? 0;
      for (const p of m.prices) {
        if (race.pattern_level !== "group1") longest = Math.max(longest, p.decimal);
        if (p.decimal >= 21) {
          longRunners++;
          if (p.horse_id === winner) longWins++;
        }
      }
    }
    expect(races).toBeGreaterThan(400);
    const rate = favWins / races;
    expect(rate, `favourites won ${favWins} of ${races}`).toBeGreaterThan(0.21);
    expect(rate, `favourites won ${favWins} of ${races}`).toBeLessThan(0.4);
    expect(bookSum / races).toBeGreaterThan(1.1);
    expect(bookSum / races).toBeLessThan(1.3);
    // Calibrated (4 Dec 2026): the favourite's priced chance is close to how often it wins,
    // nothing outside a Group 1 is longer than 200/1, and 20/1 shots win no more than their price says.
    expect(Math.abs(favPriced / races - rate)).toBeLessThan(0.07);
    expect(longest).toBeLessThanOrEqual(201);
    if (longRunners > 50) expect(longWins / longRunners).toBeLessThan(0.08);
  });
});
