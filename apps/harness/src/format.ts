import type { RoundtripReport } from "./db-roundtrip";
import type { StatsReport } from "./race-stats";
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

export function formatRoundtrip(r: RoundtripReport, connection: "pooler" | "direct"): string {
  const t = r.timings_ms;
  const total = t.generate + t.write + t.read + t.compare + t.delete;
  const verdict = r.equal
    ? "round trip OK: read-back deep-equals the original"
    : `MISMATCH at ${r.first_difference}`;
  const cleanup =
    r.rows_left_after_delete === 0
      ? "deleted: 0 rows left for this world"
      : `DELETE LEFT ${r.rows_left_after_delete} ROWS BEHIND`;
  return [
    `db:roundtrip via ${connection} connection, world ${r.world_id}`,
    "",
    table(
      ["Table", "Rows"],
      Object.entries(r.rows).map(([k, v]) => [k, v]),
    ),
    "",
    table(
      ["Phase", "ms"],
      [
        ["generate", t.generate],
        ["write (chunked, 1 txn)", t.write],
        ["read", t.read],
        ["compare", t.compare],
        ["delete", t.delete],
        ["total", total],
      ],
    ),
    "",
    verdict,
    cleanup,
  ].join("\n");
}

export function formatStats(r: StatsReport): string {
  const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
  const band = (ok: boolean) => (ok ? "in band" : "OUT");
  const fav = r.favourite_strike_rate;
  const long = r.longshot_winner_rate;
  const mile = r.mean_winning_distance_mile_handicap;
  const fr5 = r.front_runner_share_5f;
  const fr12 = r.front_runner_share_12f;
  return [
    `stats: ${r.races} races from seed "${r.seed}" in ${(r.runtime_ms / 1000).toFixed(1)} s`,
    "",
    table(
      ["Metric (DESIGN.md §17)", "Value", "Target", "Status"],
      [
        ["Favourite strike rate", pct(fav), "30–35%", band(fav >= 0.3 && fav <= 0.35)],
        ["Winners at 20/1-equivalent", pct(long), "4–7%", band(long >= 0.04 && long <= 0.07)],
        [
          "Mean winning distance, 1m handicap",
          `${mile.toFixed(2)} L`,
          "1–2 L",
          band(mile >= 1 && mile <= 2),
        ],
        ["Front-runner win share, 5f", pct(fr5), "~30%", band(fr5 >= 0.24 && fr5 <= 0.36)],
        ["Front-runner win share, 1m4f", pct(fr12), "~12%", band(fr12 >= 0.08 && fr12 <= 0.16)],
        [
          "Draw effect at Chester (high − low thirds)",
          `${r.chester_draw_lb.toFixed(1)} lb (${r.chester_races} races)`,
          "1–3 lb",
          band(r.chester_draw_lb >= 1 && r.chester_draw_lb <= 3),
        ],
      ],
    ),
    "",
    table(
      ["Distance band", "Races", "Mean field", "Mean winning distance"],
      r.by_band.map((b) => [
        b.band,
        b.races,
        b.mean_field.toFixed(1),
        `${b.mean_winning_distance.toFixed(2)} L`,
      ]),
    ),
    "",
    `Front-runner share, all races: ${pct(r.front_runner_share_all)} · mean effective spread in a field: ${r.mean_effective_spread.toFixed(1)} lb`,
    "",
    table(
      ["Speed gate", "Value", "Limit", "Status"],
      [
        [
          "10,000 races total",
          `${(r.runtime_ms / 1000).toFixed(1)} s`,
          "< 30 s",
          r.gate_total_ok ? "PASS" : "FAIL",
        ],
        [
          "Per 16-runner race",
          `${r.ms_per_16_runner_race.toFixed(2)} ms`,
          "< 5 ms",
          r.gate_per_race_ok ? "PASS" : "FAIL",
        ],
        ["Per race (any size)", `${r.ms_per_race.toFixed(2)} ms`, "", ""],
      ],
    ),
  ].join("\n");
}
