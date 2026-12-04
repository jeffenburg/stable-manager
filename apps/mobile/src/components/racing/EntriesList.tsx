import { type SilksSpec, silksFor } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { formatShortDate } from "../../lib/format";
import { raceTitle, shortTrackName } from "../../lib/races";
import { entriesAhead } from "../../lib/season";
import { useWorldStore } from "../../state/world-store";
import { BodyText, Caption, colors, DisplayText, Label, lines, Pane, space, type } from "../../ui";
import { Silks } from "../Silks";

/**
 * My entries (DESIGN.md §14; a list since 4 Dec 2026, replacing the month calendar): every
 * entry and target of ours from today, soonest first, with the days to go in large type, the
 * horse, the race and where it stands. A row opens the race card.
 */
export function EntriesList({ header }: { header: React.ReactNode }) {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const rows = useMemo(() => (world ? entriesAhead(world) : []), [world]);
  if (!world) return null;
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {header}
      <Pane paddingVertical={2} paddingHorizontal={12}>
        {rows.length === 0 ? (
          <BodyText color={colors.muted} style={styles.empty}>
            Nothing entered or aimed at. Find a race from a horse, or in Races.
          </BodyText>
        ) : null}
        {rows.map((row, i) => {
          const spec = silksFor(world, row.horse);
          const aim = row.kind === "aim";
          return (
            <Pressable
              key={row.key}
              accessibilityRole="button"
              accessibilityLabel={`${row.horse.name}, ${raceTitle(row.race)}, ${row.days} days`}
              onPress={() => router.push({ pathname: "/race/[id]", params: { id: row.race.id } })}
              style={({ pressed }) => [
                styles.row,
                pressed && styles.pressed,
                i === rows.length - 1 && styles.last,
              ]}
            >
              <View style={styles.days}>
                <DisplayText
                  size={row.days === 0 ? 15 : 24}
                  weight={800}
                  color={row.days <= 2 ? colors.accent : colors.text}
                  align="center"
                >
                  {row.days === 0 ? "TODAY" : String(row.days)}
                </DisplayText>
                {row.days > 0 ? (
                  <Label align="center">{row.days === 1 ? "day" : "days"}</Label>
                ) : null}
              </View>
              <View style={styles.silks}>
                {spec ? <Silks spec={spec as SilksSpec} size={26} framed={false} /> : null}
              </View>
              <View style={styles.text}>
                <DisplayText
                  size={type.numberMd}
                  weight={700}
                  color={colors.accent}
                  numberOfLines={1}
                >
                  {row.horse.name}
                </DisplayText>
                <Caption numberOfLines={1}>
                  {raceTitle(row.race)} · {shortTrackName(row.track.name)}
                </Caption>
                <Caption numberOfLines={1} color={colors.faint}>
                  {formatShortDate(row.date)} · {row.race.off_time}
                </Caption>
              </View>
              <Caption color={aim ? colors.accentBright : colors.textSoft} style={styles.status}>
                {row.status}
              </Caption>
            </Pressable>
          );
        })}
      </Pane>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: space[3], paddingBottom: space[4] },
  empty: { paddingVertical: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 60,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
  days: { width: 50, alignItems: "center" },
  silks: { width: 28, alignItems: "center" },
  text: { flex: 1, minWidth: 0 },
  status: { maxWidth: 92, textAlign: "right" },
});
