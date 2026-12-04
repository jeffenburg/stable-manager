import { type TrainerRow, trainersTable, type World } from "@stable/sim";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { formatMoney } from "../../lib/format";
import { Caption, colors, DisplayText, lines, OptionPill, Pane, type } from "../../ui";

type Stat = "prize" | "wins" | "strike";
const STATS: ReadonlyArray<{ key: Stat; label: string }> = [
  { key: "prize", label: "Prize money" },
  { key: "wins", label: "Wins" },
  { key: "strike", label: "Strike rate" },
];

function strikeRate(row: TrainerRow): number {
  return row.runs === 0 ? 0 : row.wins / row.runs;
}

function statText(row: TrainerRow, stat: Stat): string {
  if (stat === "prize") return formatMoney(row.prize);
  if (stat === "wins") return String(row.wins);
  return row.runs === 0 ? "—" : `${Math.round(strikeRate(row) * 100)}%`;
}

function sorted(table: readonly TrainerRow[], stat: Stat): TrainerRow[] {
  const rows = [...table];
  if (stat === "prize") return rows;
  if (stat === "wins")
    return rows.sort(
      (a, b) => b.wins - a.wins || b.prize - a.prize || a.name.localeCompare(b.name),
    );
  // Strike rate alone, wins splitting ties; a yard that has run once and won ranks first
  // (3 Dec 2026: a ten-run qualification put the player's small yard last at 25%).
  return rows.sort(
    (a, b) =>
      strikeRate(b) - strikeRate(a) ||
      b.wins - a.wins ||
      b.prize - a.prize ||
      a.name.localeCompare(b.name),
  );
}

export function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th"}`;
}

/**
 * The trainers' championship (DESIGN.md §12, §14; decided 3 Dec 2026): one statistic at a
 * time, chosen by the pills, as a plain list of yard and figure. Prize money is the
 * championship proper and opens first; wins and strike rate are the other two ways of
 * reading a season.
 */
export function ChampionshipTable({ world }: { world: World }) {
  const [stat, setStat] = useState<Stat>("prize");
  const season = world.current_date.slice(0, 4);
  const table = useMemo(() => trainersTable(world, season), [world, season]);
  const rows = useMemo(() => sorted(table, stat), [table, stat]);
  return (
    <>
      <View style={styles.pills}>
        {STATS.map((s) => (
          <OptionPill
            key={s.key}
            label={s.label}
            selected={stat === s.key}
            onPress={() => setStat(s.key)}
          />
        ))}
      </View>
      <Caption>
        {stat === "prize"
          ? "The championship: decided on prize money won this season."
          : stat === "wins"
            ? "Ranked by wins, prize money splitting ties; the title is still decided on prize money."
            : "Ranked by wins per run, wins splitting ties; the title is still decided on prize money."}
      </Caption>
      <Pane paddingVertical={2} paddingHorizontal={12}>
        {rows.map((row, i) => (
          <View
            key={row.stable_id}
            style={[
              styles.row,
              row.is_player && styles.ourRow,
              i === rows.length - 1 && styles.last,
            ]}
          >
            <DisplayText
              size={type.numberSm}
              weight={700}
              color={row.is_player ? colors.accent : colors.muted}
              style={styles.rank}
            >
              {String(i + 1)}
            </DisplayText>
            <DisplayText
              size={type.numberMd}
              weight={700}
              color={row.is_player ? colors.accent : colors.text}
              numberOfLines={1}
              style={styles.flex}
            >
              {row.name}
            </DisplayText>
            <DisplayText
              size={type.numberMd}
              weight={800}
              color={row.is_player ? colors.accent : colors.text}
              align="right"
            >
              {statText(row, stat)}
            </DisplayText>
          </View>
        ))}
      </Pane>
    </>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 36,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  ourRow: { backgroundColor: lines.ourTint, marginHorizontal: -12, paddingHorizontal: 14 },
  last: { borderBottomWidth: 0 },
  rank: { width: 22 },
  flex: { flex: 1, minWidth: 0 },
});
