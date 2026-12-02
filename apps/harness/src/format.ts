import type { WorldStats } from "./stats";

/** Plain-text tables for a terminal. No colour, no dependencies. */

type Cell = string | number;

export function table(headers: string[], rows: Cell[][]): string {
  const body = rows.map((r) => r.map(String));
  const all = [headers, ...body];
  const widths = headers.map((_, i) => Math.max(...all.map((r) => (r[i] ?? "").length)));
  // A column is numeric when every data cell in it is; its header aligns the same way.
  const numeric = headers.map(
    (_, i) => body.length > 0 && body.every((r) => isNumeric(r[i] ?? "")),
  );
  const line = (cells: string[]) =>
    cells
      .map((c, i) => (numeric[i] ? c.padStart(widths[i] ?? 0) : c.padEnd(widths[i] ?? 0)))
      .join("  ");
  const rule = widths.map((w) => "-".repeat(w)).join("  ");
  return [line(headers), rule, ...body.map(line)].join("\n");
}

function isNumeric(s: string): boolean {
  return /^-?\d+(\.\d+)?%?$/.test(s);
}

export function formatWorldStats(s: WorldStats, elapsedMs: number): string {
  const c = s.counts;
  const sections = [
    `World from seed "${s.seed}" generated in ${elapsedMs} ms`,
    "",
    table(
      ["Entity", "Count"],
      [
        ["Tracks", c.tracks],
        ["Stables", c.stables],
        ["Horses", c.horses],
        ["Trainers", c.trainers],
        ["Jockeys", c.jockeys],
        ["Owners", c.owners],
        ["Staff", c.staff],
        ["Fixtures", c.fixtures],
        ["Races", c.races],
        ["  of which pattern", c.pattern_races],
      ],
    ),
    "",
    `Horses per stable: min ${s.horses_per_stable.min}, median ${s.horses_per_stable.median}, max ${s.horses_per_stable.max}`,
    "",
    table(
      ["Age", "Horses", "Mean ability", "Mean potential"],
      s.by_age.map((r) => [
        `${r.age}yo`,
        r.count,
        r.mean_ability.toFixed(1),
        r.mean_potential.toFixed(1),
      ]),
    ),
    "",
    table(
      ["Archetype", "Horses", "Share", "Mean ability"],
      s.by_archetype.map((r) => [
        r.archetype,
        r.count,
        `${r.share.toFixed(1)}%`,
        r.mean_ability.toFixed(1),
      ]),
    ),
  ];
  return sections.join("\n");
}
