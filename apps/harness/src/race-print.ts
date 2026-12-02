import {
  effectiveRating,
  formatDistance,
  logCell,
  RACE_EVENT,
  type RaceLog,
  type RaceSetup,
  type World,
} from "@stable/sim";
import { table } from "./format";

/**
 * Text rendering of a race for the terminal: the card, the per-furlong
 * running order, the result and the phrases. Used by `pnpm harness race`.
 */

const EVENT_MARK: Record<number, string> = {
  [RACE_EVENT.led]: "",
  [RACE_EVENT.blocked]: "†",
  [RACE_EVENT.switched]: "↔",
  [RACE_EVENT.kicked]: "!",
  [RACE_EVENT.weakened]: "↓",
  [RACE_EVENT.slow_start]: "…",
  [RACE_EVENT.outpaced]: "~",
  [RACE_EVENT.challenged]: "",
  [RACE_EVENT.wide]: "w",
};

export function formatRaceCard(world: World, setup: RaceSetup): string {
  const { race, course, going } = setup;
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  const track = world.tracks.find((t) => t.id === race.track_id);
  const names = new Map(world.horses.map((h) => [h.id, h]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  const header = [
    `${race.name} · ${fixture?.date ?? "?"} ${race.off_time} · ${track?.name ?? race.track_id} (${course.name}, ${course.surface}, ${course.handedness})`,
    `${formatDistance(race.distance_f)} · Class ${race.class} · ${race.race_type} · £${race.prize_fund.toLocaleString("en-GB")} · going ${going} · ${setup.runners.length} runners`,
  ].join("\n");
  const rows = setup.runners.map((r) => {
    const h = names.get(r.horse_id);
    const j = people.get(r.jockey_id);
    const mark = h?.state.handicap_marks.find((m) => m.code === "flat")?.mark;
    const rating = effectiveRating(r, course, going, race.distance_f, 0);
    return [
      r.number,
      h?.name ?? r.horse_id,
      `${h ? ageOf(h.dob, fixture?.date ?? "2026-01-01") : "?"}${h ? sexLetter(h.sex) : ""}`,
      r.running_style.replace("_", "-"),
      mark ?? "—",
      stoneLb(r.weight_lb),
      r.draw,
      j
        ? `${j.first_name.charAt(0)}. ${j.last_name}${r.jockey.claim ? ` (${r.jockey.claim})` : ""}`
        : r.jockey_id,
      rating.rating.toFixed(1),
      `±${rating.day_sd.toFixed(1)}`,
    ];
  });
  return `${header}\n\n${table(["No", "Horse", "Age", "Style", "OR", "Wt", "Dr", "Jockey", "Eff lb", "Day σ"], rows)}`;
}

/** One line per segment: the order with lengths behind the leader; a mark after a name shows an event. */
export function formatRunningOrder(world: World, log: RaceLog): string {
  const names = new Map(world.horses.map((h) => [h.id, h.name]));
  const S = log.segments.length;
  const n = log.runners.length;
  const lines: string[] = [];
  for (let k = 0; k < S; k++) {
    const boundary = log.segments[k] ?? 0;
    const left = log.distance_f - boundary;
    const label = left === 0 ? "Line" : `${left % 1 === 0 ? left : left.toFixed(1)}f out`;
    const order = Array.from({ length: n }, (_, i) => i).sort(
      (a, b) => logCell(log, "position", b, k) - logCell(log, "position", a, k) || a - b,
    );
    const leaderPos = logCell(log, "position", order[0] ?? 0, k);
    const parts = order.map((i, rank) => {
      const behind = (leaderPos - logCell(log, "position", i, k)) / (8 / 660);
      const ev = EVENT_MARK[logCell(log, "event", i, k)] ?? "";
      const name = shortName(names.get(log.runners[i] ?? "") ?? log.runners[i] ?? "?");
      const gap = rank === 0 ? "" : behind < 0.25 ? " (hd)" : ` (${behind.toFixed(1)})`;
      return `${name}${ev}${gap}`;
    });
    const sectional = log.result.sectionals_s[k] ?? 0;
    lines.push(`${label.padStart(8)} ${sectional.toFixed(2).padStart(6)}s  ${parts.join(" · ")}`);
  }
  return lines.join("\n");
}

export function formatResult(world: World, setup: RaceSetup, log: RaceLog): string {
  const names = new Map(world.horses.map((h) => [h.id, h.name]));
  const rows = log.result.order.map((i, place) => {
    const gap = log.result.lengths_behind[place] ?? 0;
    const prevGap = place > 0 ? (log.result.lengths_behind[place - 1] ?? 0) : 0;
    const margin = place === 0 ? "" : formatMargin(gap - prevGap);
    return [
      place + 1,
      setup.runners[i]?.number ?? i + 1,
      names.get(log.runners[i] ?? "") ?? "?",
      margin,
      gap.toFixed(2),
      log.phrases[i] ?? "",
    ];
  });
  const sectionals = log.result.sectionals_s.map((s) => s.toFixed(2)).join(" ");
  return `${table(["Pos", "No", "Horse", "Margin", "Behind", "Comment"], rows)}\n\nTime ${log.result.time_s.toFixed(2)}s · sectionals ${sectionals}`;
}

function formatMargin(lengths: number): string {
  if (lengths < 0.02) return "dh";
  if (lengths < 0.1) return "nse";
  if (lengths < 0.2) return "shd";
  if (lengths < 0.4) return "hd";
  if (lengths < 0.7) return "nk";
  if (lengths < 1) return "½";
  const whole = Math.floor(lengths);
  const frac = lengths - whole;
  const f = frac < 0.125 ? "" : frac < 0.375 ? "¼" : frac < 0.625 ? "½" : frac < 0.875 ? "¾" : "";
  return `${frac >= 0.875 ? whole + 1 : whole}${f}`;
}

function shortName(name: string): string {
  return name.length > 14 ? `${name.slice(0, 13)}.` : name;
}

function stoneLb(lb: number): string {
  return `${Math.floor(lb / 14)}-${lb % 14}`;
}

function ageOf(dob: string, on: string): number {
  return Number(on.slice(0, 4)) - Number(dob.slice(0, 4));
}

function sexLetter(sex: string): string {
  return sex === "gelding"
    ? "g"
    : sex === "filly"
      ? "f"
      : sex === "colt"
        ? "c"
        : sex === "mare"
          ? "m"
          : "h";
}
