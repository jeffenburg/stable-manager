import { generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { defaultPosition, defaultTactic, instructionReading } from "./instructions";

const world = generateWorld("42");
const courseOf = (trackId: string) => {
  const track = world.tracks.find((t) => t.id === trackId);
  const course = track?.courses[0];
  if (!track || !course) throw new Error(trackId);
  return { track, course };
};

describe("instruction defaults", () => {
  it("follow the horse's style and the draw", () => {
    expect(defaultTactic("front_runner")).toBe("front_run");
    expect(defaultTactic("hold_up")).toBe("hold_up");
    expect(defaultTactic("unknown")).toBe("mid_division");
    expect(defaultPosition(1, 12)).toBe("inside");
    expect(defaultPosition(6, 12)).toBe("middle");
    expect(defaultPosition(12, 12)).toBe("wide");
    expect(defaultPosition(null, 12)).toBe("middle");
  });
});

describe("instructionReading", () => {
  it("warns about holding up at Chester and says when the course has no view", () => {
    const chester = courseOf("track_chester");
    const line = instructionReading(chester.course, "Chester", "hold_up", "middle", "hold_up");
    expect(line).toMatch(/luck|clear run/);
    expect(line.endsWith(".")).toBe(true);
    const rowley = courseOf("track_newmarket_rowley");
    const plain = instructionReading(
      rowley.course,
      "Newmarket",
      "prominent",
      "middle",
      "prominent",
    );
    expect(plain.length).toBeGreaterThan(10);
  });

  it("flags riding against the horse's nature", () => {
    const rowley = courseOf("track_newmarket_rowley");
    expect(instructionReading(rowley.course, "Newmarket", "make_all", "middle", "hold_up")).toMatch(
      /nature/,
    );
    expect(
      instructionReading(rowley.course, "Newmarket", "front_run", "middle", "front_runner"),
    ).not.toMatch(/nature/);
  });
});
