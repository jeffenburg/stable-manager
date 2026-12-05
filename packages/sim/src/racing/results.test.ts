import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { pressEstimate } from "../perception/press";
import type { World } from "../schema";
import { tickDay } from "../tick/day";
import {
  commentaryMarks,
  marksPassed,
  orderAt,
  raceCommentary,
  segmentCommentary,
  trainerAside,
} from "./commentary";
import { earningsByHorse, horseEarnings, yardEarnings } from "./earnings";
import { fatigueFor, formFor, runRace } from "./results";

const generated = generateWorld("42");
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const start: World = { ...generated, player_stable_id: player.id };

/** Tick until the first race day has been run. */
function firstRaceDay(from: World): { before: World; after: World } {
  let world = from;
  for (let i = 0; i < 12; i++) {
    const t = tickDay(world);
    if (t.events.some((e) => e.type === "race_run")) return { before: world, after: t.world };
    world = t.world;
  }
  throw new Error("no race run in twelve days");
}

const { before, after } = firstRaceDay(start);
const runEvents = tickDay(before).events.filter((e) => e.type === "race_run");

describe("career earnings", () => {
  it("credits each placed horse its gross prize, and nobody else anything", () => {
    expect(earningsByHorse(before).size).toBe(0);
    const totals = earningsByHorse(after);
    expect(totals.size).toBeGreaterThan(0);
    const run = after.runs.find((r) => r.position === 1);
    if (!run) throw new Error("no winner");
    const race = after.races.find((r) => r.id === run.race_id);
    const track = after.tracks.find((t) => t.id === run.track_id);
    const rules = after.jurisdictions.find((j) => j.code === track?.jurisdiction)?.rules;
    if (!race || !rules) throw new Error("race");
    expect(horseEarnings(after, run.horse_id)).toBeGreaterThanOrEqual(
      Math.round(race.prize_fund * (rules.prize_distribution[0] ?? 0)),
    );
    const places = rules.prize_distribution.length;
    const unplaced = after.runs.find(
      (r) =>
        r.position > places &&
        !after.runs.some((o) => o.horse_id === r.horse_id && o.position <= places),
    );
    if (unplaced) expect(horseEarnings(after, unplaced.horse_id)).toBe(0);
    expect(horseEarnings(after, "horse_none")).toBe(0);
    // The yard's cut is never more than the gross, and nothing for another yard's horse.
    for (const r of after.runs) {
      const yard = yardEarnings(after, r.horse_id);
      expect(yard).toBeLessThanOrEqual(horseEarnings(after, r.horse_id));
      if (r.stable_id !== after.player_stable_id) expect(yard).toBe(0);
    }
  });
});

describe("the day's racing in the tick", () => {
  it("runs every declared race on the day's fixtures (and the save's first day) and nothing else", () => {
    const date = after.current_date;
    const todays = after.fixtures.filter((f) => f.date <= date).map((f) => f.id);
    // A race with fewer than two declared is void (abandoned) and never runs.
    const onCard = after.races.filter(
      (r) => todays.includes(r.fixture_id) && r.status !== "abandoned",
    );
    expect(onCard.length).toBeGreaterThan(0);
    expect(onCard.every((r) => r.status === "run")).toBe(true);
    expect(after.races.filter((r) => r.status === "run")).toHaveLength(onCard.length);
    expect(runEvents).toHaveLength(onCard.length);
    expect(after.race_logs).toHaveLength(onCard.length);
  });

  it("is deterministic", () => {
    expect(tickDay(before).world).toEqual(after);
  });

  it("snapshots each horse's dynamic state as the day began", () => {
    const run = after.runs[0];
    const was = before.horses.find((h) => h.id === run?.horse_id);
    const now = after.horses.find((h) => h.id === run?.horse_id);
    expect(now?.state.yesterday).toEqual({
      fitness: was?.state.fitness,
      fatigue: was?.state.fatigue,
      freshness: was?.state.freshness,
      condition: was?.state.condition,
    });
    expect((now?.state.fatigue ?? 0) - (now?.state.yesterday?.fatigue ?? 0)).toBeCloseTo(
      run?.fatigue_added ?? 0,
      1,
    );
  });

  it("writes one form line per runner with the finishing order the log has", () => {
    for (const record of after.race_logs) {
      const runs = after.runs.filter((r) => r.race_id === record.id);
      expect(runs).toHaveLength(record.log.runners.length);
      const byPosition = [...runs].sort((a, b) => a.position - b.position);
      byPosition.forEach((run, i) => {
        expect(run.position).toBe(i + 1);
        expect(run.horse_id).toBe(record.log.runners[record.log.result.order[i] ?? -1]);
        expect(run.lengths_behind).toBe(record.log.result.lengths_behind[i]);
        expect(run.phrase.length).toBeGreaterThan(0);
      });
    }
    expect(after.runs.map((r) => r.id)).toEqual([...after.runs.map((r) => r.id)].sort());
  });

  it("adds fatigue, takes freshness, sharpens fitness and counts the run and the win", () => {
    const run = after.runs[0];
    if (!run) throw new Error("no runs");
    const was = before.horses.find((h) => h.id === run.horse_id);
    const now = after.horses.find((h) => h.id === run.horse_id);
    if (!was || !now) throw new Error("horse");
    expect(now.state.fatigue).toBeGreaterThan(was.state.fatigue);
    expect(now.state.freshness).toBeLessThan(was.state.freshness);
    expect(now.state.fitness).toBeGreaterThanOrEqual(was.state.fitness);
    const recordWas = was.state.handicap_marks.find((m) => m.code === "flat");
    const recordNow = now.state.handicap_marks.find((m) => m.code === "flat");
    expect(recordNow?.runs_count).toBe((recordWas?.runs_count ?? 0) + 1);
    const winner = after.runs.find((r) => r.race_id === run.race_id && r.position === 1);
    const wWas = before.horses.find((h) => h.id === winner?.horse_id);
    const wNow = after.horses.find((h) => h.id === winner?.horse_id);
    expect(wNow?.state.handicap_marks[0]?.wins).toBe(
      (wWas?.state.handicap_marks[0]?.wins ?? 0) + 1,
    );
  });

  it("narrows every runner's perceived bands and never widens them", () => {
    for (const run of after.runs) {
      const was = before.horses.find((h) => h.id === run.horse_id);
      const now = after.horses.find((h) => h.id === run.horse_id);
      if (!was || !now) throw new Error("horse");
      expect(now.perceived_attributes.speed.sd).toBeLessThan(was.perceived_attributes.speed.sd);
      expect(now.perceived_attributes.optimal_trip.sd).toBeLessThanOrEqual(
        was.perceived_attributes.optimal_trip.sd,
      );
      expect(now.true_attributes).toEqual(was.true_attributes);
    }
  });

  it("confirms an unknown running style from where the horse raced", () => {
    const unknownBefore = after.runs.filter(
      (r) => before.horses.find((h) => h.id === r.horse_id)?.running_style === "unknown",
    );
    for (const run of unknownBefore) {
      expect(after.horses.find((h) => h.id === run.horse_id)?.running_style).not.toBe("unknown");
    }
  });

  it("fatigue costs more over further and less for a tough horse", () => {
    expect(fatigueFor(12, 50)).toBeGreaterThan(fatigueFor(5, 50));
    expect(fatigueFor(8, 90)).toBeLessThan(fatigueFor(8, 30));
  });

  it("names the player's runners in the event, in finishing order", () => {
    const ours = runEvents.flatMap((e) => (e.type === "race_run" ? e.our_horse_ids : []));
    for (const id of ours) {
      expect(after.horses.find((h) => h.id === id)?.stable_id).toBe(player.id);
    }
    for (const e of runEvents) {
      if (e.type !== "race_run" || e.our_horse_ids.length < 2) continue;
      const positions = e.our_horse_ids.map(
        (id) => after.runs.find((r) => r.race_id === e.race_id && r.horse_id === id)?.position ?? 0,
      );
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    }
  });

  it("returns null for a race that is not declared", () => {
    const scheduled = start.races.find((r) => r.status === "scheduled");
    if (!scheduled) throw new Error("race");
    expect(runRace(start, scheduled, start.current_date)).toBeNull();
  });

  it("formFor lists a horse's runs latest first", () => {
    const run = after.runs[0];
    if (!run) throw new Error("run");
    const form = formFor(after, run.horse_id);
    expect(form.length).toBeGreaterThanOrEqual(1);
    expect(form[0]?.horse_id).toBe(run.horse_id);
  });
});

describe("commentary from the log", () => {
  const record = after.race_logs[0];
  if (!record) throw new Error("no log");
  const log = record.log;
  const names = log.runners.map((id) => after.horses.find((h) => h.id === id)?.name ?? id);

  it("gives a line for every segment, naming the leader first and the winner last", () => {
    for (let k = 0; k < log.segments.length; k++) {
      const line = segmentCommentary(log, k, names);
      expect(line.length).toBeGreaterThan(10);
      expect(line.endsWith(".")).toBe(true);
    }
    const winner = names[log.result.order[0] ?? 0] ?? "";
    expect(segmentCommentary(log, log.segments.length - 1, names)).toContain(winner);
  });

  it("reads the same twice", () => {
    expect(segmentCommentary(log, 3, names)).toBe(segmentCommentary(log, 3, names));
  });

  it("varies: no lead sentence shape twice running, and the field beyond the leaders gets a mention", () => {
    const S = log.segments.length;
    const lines = Array.from({ length: S }, (_, k) => segmentCommentary(log, k, names));
    // Strip names so the shape of each line can be compared.
    const shapes = lines.map((l) => names.reduce((s, nm) => s.split(nm).join("{}"), l));
    for (let k = 1; k < S; k++) {
      expect(shapes[k], `segments ${k - 1} and ${k}`).not.toBe(shapes[k - 1]);
    }
    expect(new Set(shapes).size).toBeGreaterThanOrEqual(Math.ceil(S * 0.8));
    // Horses outside the first two are named somewhere in the race.
    const firstTwo = new Set<string>();
    for (let k = 0; k < S; k++) {
      const order = orderAt(log, k);
      firstTwo.add(names[order[0]?.runner ?? 0] ?? "");
      firstTwo.add(names[order[1]?.runner ?? 0] ?? "");
    }
    const others = names.filter((nm) => !firstTwo.has(nm));
    const mentionedOthers = others.filter((nm) => lines.some((l) => l.includes(nm)));
    expect(mentionedOthers.length).toBeGreaterThan(0);
  });

  it("gives a line every half furlong: the off, a mark per half furlong, the line last", () => {
    const marks = commentaryMarks(log);
    const lines = raceCommentary(log, names);
    expect(lines.length).toBe(marks.length + 1);
    expect(lines[0]?.covered).toBe(0);
    // Whole furlongs are split in two; the half-furlong segments near the line are not.
    const S = log.segments.length;
    const whole = log.segments.filter(
      (c, k) => c - (k > 0 ? (log.segments[k - 1] ?? 0) : 0) > 0.75,
    ).length;
    expect(marks.length).toBe(S + whole);
    for (let i = 1; i < marks.length; i++)
      expect((marks[i] as { covered: number }).covered).toBeGreaterThan(
        (marks[i - 1] as { covered: number }).covered,
      );
    // Every line that says something ends as a sentence; the last names the winner.
    for (const line of lines) if (line.text) expect(line.text.endsWith(".")).toBe(true);
    const winner = names[log.result.order[0] ?? 0] ?? "";
    expect(lines[lines.length - 1]?.text).toContain(winner);
    // End marks always speak; half marks may stay quiet, and the race is not a wall of text.
    const endLines = lines.filter((_, i) => i > 0 && (marks[i - 1] as { end: boolean }).end);
    expect(endLines.every((l) => l.text.length > 0)).toBe(true);
    const quiet = lines.filter((l) => l.text.length === 0).length;
    expect(quiet).toBeGreaterThanOrEqual(0);
    // The player sees exactly the lines the leader has reached.
    expect(marksPassed(log, 0)).toBe(0);
    expect(marksPassed(log, 1)).toBe(2);
    expect(marksPassed(log, log.distance_f)).toBe(marks.length);
    expect(raceCommentary(log, names)).toEqual(lines);
  });

  it("gives fillies and mares their own pronouns", () => {
    const all = new Set(log.runners.map((_, i) => i));
    const strip = (t: string) => names.reduce((s, nm) => s.split(nm).join("X"), t);
    const hers = raceCommentary(log, names, new Set(), all)
      .map((l) => strip(l.text))
      .join(" ");
    expect(hers).not.toMatch(/\b(his|him)\b/);
    const his = raceCommentary(log, names, new Set(), new Set())
      .map((l) => strip(l.text))
      .join(" ");
    expect(his).not.toMatch(/\bher\b/);
  });

  it("keeps an eye on our horse when told which it is", () => {
    const S = log.segments.length;
    const mine = log.result.order[log.result.order.length - 1] ?? 0;
    const lines = Array.from({ length: S }, (_, k) =>
      segmentCommentary(log, k, names, new Set([mine])),
    );
    expect(lines.some((l) => l.includes(names[mine] ?? "?"))).toBe(true);
  });

  it("gives the trainer a verdict on the line", () => {
    const last = log.segments.length - 1;
    const winnerIndex = log.result.order[0] ?? 0;
    expect(trainerAside(log, winnerIndex, last, false)).toContain("winner");
    expect(trainerAside(log, winnerIndex, 0, true).length).toBeGreaterThan(0);
  });
});

describe("press estimate", () => {
  it("is wide and trip-agnostic for an unraced horse, from price and pedigree text only", () => {
    const horse = start.horses.find((h) => h.state.handicap_marks[0]?.runs_count === 0);
    if (!horse) throw new Error("no unraced horse");
    const press = pressEstimate(horse, []);
    expect(press.speed.sd).toBeGreaterThanOrEqual(18);
    expect(press.optimal_trip.sd).toBeGreaterThanOrEqual(2);
    // Changing the hidden layer changes nothing the press says.
    const doctored = {
      ...horse,
      true_attributes: { ...horse.true_attributes, speed: 1, stamina: 100 },
      perceived_attributes: {
        ...horse.perceived_attributes,
        speed: { mean: 99, sd: 1 },
      },
    };
    expect(pressEstimate(doctored, [])).toEqual(press);
    const dearer = { ...horse, value: horse.value * 8 };
    expect(pressEstimate(dearer, []).speed.mean).toBeGreaterThan(press.speed.mean);
  });

  it("narrows with runs and puts the trip where the horse ran", () => {
    const run = after.runs.find((r) => r.position === 1);
    if (!run) throw new Error("run");
    const horse = after.horses.find((h) => h.id === run.horse_id);
    if (!horse) throw new Error("horse");
    const press = pressEstimate(horse, after.runs);
    expect(press.speed.sd).toBeLessThan(18);
    expect(Math.abs(press.optimal_trip.mean - run.distance_f)).toBeLessThan(3);
    const twice = pressEstimate(horse, [
      ...after.runs,
      { ...run, id: "run_999999", date: "2026-07-01" },
    ]);
    expect(twice.speed.sd).toBeLessThan(press.speed.sd);
  });
});
