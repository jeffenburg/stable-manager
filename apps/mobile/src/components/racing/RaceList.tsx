import { useRouter } from "expo-router";
import type { ReactElement } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { formatMoneyCompact, formatShortDate } from "../../lib/format";
import {
  type DateGroup,
  distanceLabel,
  raceTitle,
  shortTrackName,
  type UpcomingRace,
} from "../../lib/races";
import { BodyText, Caption, colors, DisplayText, Label, lines, Pane, space, type } from "../../ui";

interface RaceListProps {
  groups: readonly DateGroup[];
  header?: ReactElement;
}

/** Upcoming races grouped by date: one panel per day, 44px rows. */
export function RaceList({ groups, header }: RaceListProps) {
  const router = useRouter();
  return (
    <FlatList
      data={groups}
      keyExtractor={(g) => g.date}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Pane padding={14}>
          <BodyText color={colors.muted}>No races match these filters.</BodyText>
        </Pane>
      }
      contentContainerStyle={styles.content}
      initialNumToRender={6}
      windowSize={7}
      renderItem={({ item }) => (
        <View style={styles.group}>
          <Label style={styles.dateLabel}>{formatShortDate(item.date)}</Label>
          <Pane>
            {item.races.map((r, i) => (
              <RaceRow
                key={r.race.id}
                item={r}
                last={i === item.races.length - 1}
                onPress={() => router.push({ pathname: "/race/[id]", params: { id: r.race.id } })}
              />
            ))}
          </Pane>
        </View>
      )}
    />
  );
}

function RaceRow({
  item,
  last,
  onPress,
}: {
  item: UpcomingRace;
  last: boolean;
  onPress: () => void;
}) {
  const { race, track, eligible, entered, ours } = item;
  const status =
    race.status === "declared" ? `${entered} declared` : entered > 0 ? `${entered} entered` : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${raceTitle(race)} at ${track.name}, ${distanceLabel(race)}, ${race.off_time}`}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      <View style={styles.text}>
        <DisplayText
          size={type.numberMd}
          weight={700}
          numberOfLines={1}
          color={race.pattern_level ? colors.accentBright : colors.text}
        >
          {raceTitle(race)}
        </DisplayText>
        <Caption numberOfLines={1}>
          {shortTrackName(track.name)} · {distanceLabel(race)} · Cl {race.class} ·{" "}
          {formatMoneyCompact(race.prize_fund)}
          {status ? ` · ${status}` : ""}
        </Caption>
      </View>
      <View style={styles.right}>
        <DisplayText size={type.numberSm} weight={700} color={colors.label} align="right">
          {race.off_time}
        </DisplayText>
        {ours > 0 ? (
          <Caption color={colors.accent} align="right">
            {ours === 1 ? "Ours runs" : `${ours} of ours`}
          </Caption>
        ) : eligible > 0 && race.status !== "declared" ? (
          <Caption color={colors.accent} align="right">
            {eligible} eligible
          </Caption>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space[6], gap: space[3] },
  group: { gap: space[1] },
  dateLabel: { paddingHorizontal: space[1] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  text: { flex: 1, minWidth: 0 },
  right: { alignItems: "flex-end" },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
