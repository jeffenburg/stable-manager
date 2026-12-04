import { generateWorld, type World } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { dayWeather, goingLine } from "./weather";

const world: World = generateWorld("42", { horses: 300, stables: 10 });
const day = world.fixtures.map((f) => f.date).sort()[0] as string;

/** The same world with every fixture on `day` given this weather and going. */
function withDay(rain: number, temp: number, going: number | null): World {
  return {
    ...world,
    fixtures: world.fixtures.map((f) =>
      f.date === day ? { ...f, weather: { rainfall_mm: rain, temperature_c: temp }, going } : f,
    ),
  };
}

describe("the day's weather and going", () => {
  it("picks an icon and words from the fixtures' weather", () => {
    expect(dayWeather(withDay(0, 20, null), day)).toMatchObject({
      icon: "sunny-outline",
      line: "Dry and warm, 20°",
    });
    expect(dayWeather(withDay(4, 12, null), day)?.line).toBe("Showers, 12°");
    expect(dayWeather(withDay(12, 10, null), day)?.icon).toBe("rainy-outline");
    expect(dayWeather(withDay(25, 9, null), day)?.line).toBe("Heavy rain, 9°");
    expect(dayWeather(withDay(0, -1, null), day)?.icon).toBe("snow-outline");
    expect(dayWeather(world, "1999-01-01")).toBeNull();
  });

  it("names an abandoned meeting and its reason", () => {
    const w = withDay(40, 10, null);
    const first = w.fixtures.find((f) => f.date === day);
    if (!first) throw new Error("fixture");
    const lost: World = {
      ...w,
      fixtures: w.fixtures.map((f) => (f.id === first.id ? { ...f, abandoned: true } : f)),
    };
    expect(dayWeather(lost, day)?.line).toMatch(/abandoned \(waterlogged\)/);
  });

  it("says the going at the day's meetings, the odd ones out by name", () => {
    const line = goingLine(withDay(0, 15, 4), day);
    expect(line.length).toBeGreaterThan(0);
    // Level turf going reads as one word; an all-weather card (Standard) is named on its own.
    expect(line).toMatch(/Good/);
    const fixtures = world.fixtures.filter((f) => f.date === day);
    if (fixtures.length >= 2) {
      const first = fixtures[0];
      const mixed: World = {
        ...world,
        fixtures: world.fixtures.map((f) =>
          f.date !== day ? f : { ...f, going: f.id === first?.id ? 6 : 4 },
        ),
      };
      expect(goingLine(mixed, day)).toMatch(/ at .+, .+ elsewhere|^\w[\w ]* at /);
    }
    expect(goingLine(world, "1999-01-01")).toBe("");
  });
});
