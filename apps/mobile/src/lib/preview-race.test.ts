import { generateWorld } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { previewRace } from "./preview-race";

const world = generateWorld("42");

describe("previewRace", () => {
  it("runs a random scheduled race on a synthetic field without touching the world", () => {
    const before = JSON.stringify(world);
    const preview = previewRace(world, "look");
    expect(preview).not.toBeNull();
    if (!preview) return;
    const race = world.races.find((r) => r.id === preview.raceId);
    expect(race?.status).toBe("scheduled");
    expect(preview.log.runners.length).toBeGreaterThanOrEqual(6);
    expect(preview.log.result.order).toHaveLength(preview.log.runners.length);
    for (const hid of preview.log.runners) expect(preview.jockeys[hid]).toBeTruthy();
    expect(JSON.stringify(world)).toBe(before);
  });

  it("is the same race for the same seed and a different one for another", () => {
    expect(previewRace(world, "look")).toEqual(previewRace(world, "look"));
    expect(previewRace(world, "again")?.raceId).not.toBe(previewRace(world, "look")?.raceId);
  });
});
