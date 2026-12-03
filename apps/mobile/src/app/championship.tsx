import { Ionicons } from "@expo/vector-icons";
import { type TrainerRow, trainersTable } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../components/PlayerHeader";
import { formatMoney } from "../lib/format";
import { useWorldStore } from "../state/world-store";
import { Caption, colors, DisplayText, lines, Pane, Screen, shadow, TabStrip, type } from "../ui";

type Stat = "prize" | "wins" | "strike";
const STATS = [
  { key: "prize", label: "Prize money" },
  { key: "wins", label: "Wins" },
  { key: "strike", label: "Strike rate" },
] as const;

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
  // Strike rate needs a few runs to mean anything: yards under ten runs go to the back.
  return rows.sort((a, b) => {
    const am = a.runs >= 10 ? 1 : 0;
    const bm = b.runs >= 10 ? 1 : 0;
    return (
      bm - am || strikeRate(b) - strikeRate(a) || b.wins - a.wins || a.name.localeCompare(b.name)
    );
  });
}

/**
 * The trainers' championship (DESIGN.md §12, §14; decided 3 Dec 2026): one statistic at a
 * time, chosen by the tabs, as a plain list of yard and figure. Prize money is the
 * championship proper and opens first; wins and strike rate are the other two ways of
 * reading a season.
 */
export default function ChampionshipScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const [stat, setStat] = useState<Stat>("prize");
  const season = world?.current_date.slice(0, 4) ?? "";
  const table = useMemo(() => (world ? trainersTable(world, season) : []), [world, season]);
  const rows = useMemo(() => sorted(table, stat), [table, stat]);
  const ourIndex = rows.findIndex((r) => r.is_player);
  if (!world) return null;
  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/office"))}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleText}>
          <DisplayText
            size={type.screenTitle}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            Trainers' championship
          </DisplayText>
          <Caption style={shadow.text}>
            {season} · {ourIndex >= 0 ? `we are ${ordinal(ourIndex + 1)} of ${rows.length}` : ""}
            {stat === "strike" ? " · yards with ten runs or more rank first" : ""}
          </Caption>
        </View>
      </View>
      <TabStrip items={STATS} value={stat} onChange={setStat} align="left" />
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
    </Screen>
  );
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th"}`;
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 4, paddingVertical: 6 },
  back: { paddingVertical: 4, paddingRight: 4 },
  titleText: { flex: 1, gap: 2 },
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
