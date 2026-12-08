import {
  generateWorld,
  openVacancy,
  registerPlayer,
  SCHEMA_VERSION,
  startPlayerStable,
  tickDay,
} from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  careerCaption,
  careerSummary,
  deserialiseRaceLog,
  deserialiseWorld,
  lastPlayedWords,
  newCareerId,
  randomSeed,
  serialiseWorld,
  splitBlob,
  withStableName,
} from "./saves";

describe("saves", () => {
  const world = startPlayerStable(generateWorld("saves-test"));

  it("a World survives serialise and deserialise, race logs aside", () => {
    let ticked = world;
    for (let i = 0; i < 2; i++) ticked = tickDay(ticked).world;
    const outcome = deserialiseWorld(serialiseWorld(ticked), SCHEMA_VERSION);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.world).toEqual({ ...ticked, race_logs: [] });
  });

  it("a race log round-trips through its own table", () => {
    let ticked = world;
    for (let i = 0; i < 3 && ticked.race_logs.length === 0; i++) ticked = tickDay(ticked).world;
    const record = ticked.race_logs[0];
    if (!record) return;
    expect(deserialiseRaceLog(JSON.stringify(record.log))).toEqual(record.log);
    expect(deserialiseRaceLog("{nope")).toBeNull();
  });

  it("opens a save with an applicant's CV years written as a fraction (7 Dec 2026)", () => {
    const career = registerPlayer(world, {
      name: "Test Trainer",
      stable_name: "Test Lodge",
      region: "newmarket",
      silks: {
        body: "plain",
        body_colour: "royal blue",
        body_colour_2: "white",
        sleeves: "plain",
        sleeve_colour: "royal blue",
        cap: "plain",
        cap_colour: "white",
      },
    });
    const opened = openVacancy(career, 3200, career.current_date);
    const applicants = opened.player?.applicants ?? [];
    expect(applicants.length).toBeGreaterThan(0);
    const broken = JSON.parse(serialiseWorld(opened));
    broken.player.applicants[0].cv.years = 13.72;
    const outcome = deserialiseWorld(JSON.stringify(broken), SCHEMA_VERSION);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.world.player?.applicants[0]?.cv.years).toBe(13);
  });

  it("a version mismatch is reported, never parsed", () => {
    const outcome = deserialiseWorld(serialiseWorld(world), SCHEMA_VERSION + 1);
    expect(outcome).toMatchObject({ ok: false, reason: "version" });
  });

  it("garbage and a wrong shape fail without throwing", () => {
    expect(deserialiseWorld("{not json", SCHEMA_VERSION)).toMatchObject({
      ok: false,
      reason: "parse",
    });
    expect(deserialiseWorld('{"id":"x"}', SCHEMA_VERSION)).toMatchObject({
      ok: false,
      reason: "parse",
    });
  });

  it("the summary reads the player's stable", () => {
    const summary = careerSummary(world);
    const stable = world.stables.find((s) => s.id === world.player_stable_id);
    expect(summary.name).toBe(stable?.name);
    expect(summary.horses).toBe(0);
    expect(summary.balance).toBe(stable?.balance);
    expect(summary.current_date).toBe(world.current_date);
  });

  it("renames the player's stable and nobody else's", () => {
    const renamed = withStableName(world, "  Hilltop Racing ");
    expect(careerSummary(renamed).name).toBe("Hilltop Racing");
    expect(renamed.stables.filter((s) => s.id !== world.player_stable_id)).toEqual(
      world.stables.filter((s) => s.id !== world.player_stable_id),
    );
    expect(withStableName(world, "   ")).toBe(world);
  });

  it("seeds are six digits and ids are unique for different draws", () => {
    expect(randomSeed(0)).toBe("100000");
    expect(randomSeed(0.999999)).toMatch(/^\d{6}$/);
    expect(randomSeed(0.5)).toMatch(/^\d{6}$/);
    expect(newCareerId(1_700_000_000_000, 0.1)).not.toBe(newCareerId(1_700_000_000_000, 0.2));
    expect(newCareerId(1, 0)).toMatch(/^career_[0-9a-z]+$/);
  });

  it("last played words", () => {
    const now = "2026-12-02T12:00:00.000Z";
    expect(lastPlayedWords("2026-12-02T11:59:40.000Z", now)).toBe("Just now");
    expect(lastPlayedWords("2026-12-02T11:45:00.000Z", now)).toBe("15 min ago");
    expect(lastPlayedWords("2026-12-02T09:00:00.000Z", now)).toBe("3 h ago");
    expect(lastPlayedWords("2026-12-01T09:00:00.000Z", now)).toBe("Yesterday");
    expect(lastPlayedWords("2026-11-29T09:00:00.000Z", now)).toBe("3 days ago");
    expect(lastPlayedWords("2026-11-10T09:00:00.000Z", now)).toBe("10 Nov");
    expect(lastPlayedWords("garbage", now)).toBe("");
  });

  it("the caption", () => {
    const row = {
      id: "c",
      name: "n",
      seed: "42",
      schema_version: 1,
      current_date: "2026-05-12",
      created_at: "",
      updated_at: "",
      horses: 1,
      balance: 41250,
    };
    expect(
      careerCaption(
        row,
        (d) => d,
        (n) => `£${n}`,
      ),
    ).toBe("2026-05-12 · 1 horse · £41250");
  });
});

describe("the save in pieces (7 Dec 2026)", () => {
  it("splits and joins back to the same text, never through a surrogate pair", () => {
    const text = `${"a".repeat(9)}😀${"b".repeat(10)}`;
    const parts = splitBlob(text, 10);
    expect(parts.join("")).toBe(text);
    for (const p of parts) {
      expect(p.length).toBeLessThanOrEqual(10);
      const last = p.charCodeAt(p.length - 1);
      expect(last >= 0xd800 && last <= 0xdbff).toBe(false);
    }
    expect(splitBlob("", 10)).toEqual([]);
    const big = serialiseWorld(startPlayerStable(generateWorld("chunks")));
    expect(splitBlob(big).join("")).toBe(big);
  });
});
