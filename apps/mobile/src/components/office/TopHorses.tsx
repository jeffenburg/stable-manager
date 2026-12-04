import { type HorseRow, horsesTable, type World } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { formatMoney } from "../../lib/format";
import { Caption, colors, DisplayText, lines, Pane, SectionHeader, type } from "../../ui";

/**
 * The season's leading horses by prize money (DESIGN.md §14 "Standings", 3 Dec 2026): a
 * plain list, ours on the tint, each row opening the horse. Enough of the table to show
 * whether a few horses are carrying the season.
 */
export function TopHorses({ world, limit = 20 }: { world: World; limit?: number }) {
  const router = useRouter();
  const season = world.current_date.slice(0, 4);
  const rows = useMemo(() => horsesTable(world, season).slice(0, limit), [world, season, limit]);
  return (
    <>
      <SectionHeader title="Leading horses" right={<Caption>{season} · by prize money</Caption>} />
      <Pane paddingVertical={2} paddingHorizontal={12}>
        {rows.length === 0 ? <Caption style={styles.empty}>No prize money won yet.</Caption> : null}
        {rows.map((row, i) => (
          <Row
            key={row.horse_id}
            row={row}
            rank={i + 1}
            last={i === rows.length - 1}
            onPress={() => router.push({ pathname: "/horse/[id]", params: { id: row.horse_id } })}
          />
        ))}
      </Pane>
    </>
  );
}

function Row({
  row,
  rank,
  last,
  onPress,
}: {
  row: HorseRow;
  rank: number;
  last: boolean;
  onPress: () => void;
}) {
  const tone = row.is_player ? colors.accent : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, ${formatMoney(row.prize)}`}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [
        styles.row,
        row.is_player && styles.ourRow,
        pressed && styles.pressed,
        last && styles.last,
      ]}
    >
      <DisplayText
        size={type.numberSm}
        weight={700}
        color={row.is_player ? colors.accent : colors.muted}
        style={styles.rank}
      >
        {String(rank)}
      </DisplayText>
      <View style={styles.flex}>
        <DisplayText size={type.numberMd} weight={700} color={tone} numberOfLines={1}>
          {row.name}
        </DisplayText>
        <Caption numberOfLines={1}>
          {row.stable_name} · {row.wins} {row.wins === 1 ? "win" : "wins"} from {row.runs}
        </Caption>
      </View>
      <DisplayText size={type.numberMd} weight={800} color={tone} align="right">
        {formatMoney(row.prize)}
      </DisplayText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  ourRow: { backgroundColor: lines.ourTint, marginHorizontal: -12, paddingHorizontal: 14 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
  rank: { width: 22 },
  flex: { flex: 1, minWidth: 0 },
});
