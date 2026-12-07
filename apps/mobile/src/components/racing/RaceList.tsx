import { useRouter } from "expo-router";
import type { ReactElement } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { formatDayMonth, formatMoneyCompact, formatShortDate } from "../../lib/format";
import { goingColour, goingShort } from "../../lib/racecard";
import {
  type DateGroup,
  distanceLabel,
  type MeetingGroup,
  raceTitle,
  type UpcomingRace,
} from "../../lib/races";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Caption,
  colors,
  DisplayText,
  GroupHeader,
  lines,
  Pane,
  SubHeader,
  space,
  type,
} from "../../ui";
import { PatternBadge, patternWord } from "./PatternBadge";

interface RaceListProps {
  groups: readonly DateGroup[];
  header?: ReactElement;
  /** Going terms by surface family, for the meeting sub-header. */
  goingTerms: { turf: readonly string[]; aw: readonly string[] };
  /** The horse the list is for: its race cards open with it alone in their sheets. */
  horseId?: string;
}

/** Upcoming races: a prominent date header, a sub-header per meeting, 44px rows. */
export function RaceList({ groups, header, goingTerms, horseId }: RaceListProps) {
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
      initialNumToRender={4}
      windowSize={7}
      renderItem={({ item, index }) => (
        <View style={styles.day}>
          <GroupHeader
            title={formatShortDate(item.date)}
            subtitle={`${item.meetings.length} ${item.meetings.length === 1 ? "meeting" : "meetings"} · ${item.meetings.reduce((n, m) => n + m.races.length, 0)} races`}
            first={index === 0}
          />
          {item.meetings.map((meeting) => (
            <Meeting
              key={meeting.track.id}
              meeting={meeting}
              goingTerms={goingTerms}
              onPress={(id, run) =>
                run
                  ? router.push({ pathname: "/race/live/[id]", params: { id, mode: "result" } })
                  : router.push({
                      pathname: "/race/[id]",
                      params: horseId ? { id, horse: horseId } : { id },
                    })
              }
            />
          ))}
        </View>
      )}
    />
  );
}

function Meeting({
  meeting,
  goingTerms,
  onPress,
}: {
  meeting: MeetingGroup;
  goingTerms: RaceListProps["goingTerms"];
  onPress: (raceId: string, run: boolean) => void;
}) {
  const surface = meeting.track.courses[0]?.surface === "turf" ? "turf" : "aw";
  const going =
    meeting.going === null ? null : goingShort(goingTerms[surface][meeting.going - 1] ?? "Good");
  return (
    <View style={styles.meeting}>
      <SubHeader
        title={meeting.track.name}
        right={
          going && meeting.going !== null ? (
            <Caption color={goingColour(meeting.going, surface)}>{going}</Caption>
          ) : undefined
        }
      />
      <Pane>
        {meeting.races.map((r, i) => (
          <RaceRow
            key={r.race.id}
            item={r}
            last={i === meeting.races.length - 1}
            onPress={() => onPress(r.race.id, r.race.status === "run")}
          />
        ))}
      </Pane>
    </View>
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
  const { race, track, eligible, entered, ours, open, opens } = item;
  const today = useWorldStore((s) => s.world?.current_date ?? "");
  const declared = race.status === "declared" || race.status === "run";
  const right =
    ours > 0
      ? { text: `${ours} entered`, color: colors.good }
      : race.status === "run"
        ? { text: "Result", color: colors.label }
        : declared
          ? { text: `${entered} declared`, color: colors.label }
          : !open
            ? today < opens
              ? { text: `Opens ${formatDayMonth(opens)}`, color: colors.muted }
              : { text: "Closed", color: colors.faint }
            : eligible > 0
              ? { text: `${eligible} eligible`, color: colors.accent }
              : { text: entered > 0 ? `${entered} entered` : "", color: colors.muted };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${raceTitle(race)} at ${track.name}, ${distanceLabel(race)}, ${race.off_time}`}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      <DisplayText size={type.numberSm} weight={700} color={colors.label} style={styles.time}>
        {race.off_time}
      </DisplayText>
      <View style={styles.text}>
        <View style={styles.titleLine}>
          <PatternBadge level={race.pattern_level} />
          <DisplayText
            size={type.numberMd}
            weight={700}
            numberOfLines={1}
            color={race.pattern_level ? colors.accentBright : colors.text}
            style={styles.titleText}
          >
            {raceTitle(race)}
          </DisplayText>
        </View>
        <Caption numberOfLines={1}>
          {distanceLabel(race)} · {patternWord(race.pattern_level) ?? `Cl ${race.class}`} ·{" "}
          {formatMoneyCompact(race.prize_fund)}
          {race.race_type === "claimer" && race.conditions.claiming_price
            ? ` · claim ${formatMoneyCompact(race.conditions.claiming_price)}`
            : ""}
          {!declared && entered > 0 && (open || eligible === 0) ? ` · ${entered} entered` : ""}
        </Caption>
      </View>
      <Caption color={right.color} align="right" style={styles.right}>
        {right.text}
      </Caption>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  titleText: { flex: 1, minWidth: 0 },
  content: { paddingBottom: space[6] },
  day: { gap: space[3] },
  meeting: { gap: space[2] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  time: { width: 40 },
  text: { flex: 1, minWidth: 0 },
  right: { width: 72 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
