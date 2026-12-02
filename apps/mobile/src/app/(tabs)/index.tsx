import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoneyCompact, formatShortDate, seasonWeek } from "../../lib/format";
import { raceTitle, shortTrackName } from "../../lib/races";
import { runnerStateWords, type UpcomingRunner, upcomingRunners } from "../../lib/runners";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  lines,
  Pane,
  Screen,
  SectionHeader,
  shadow,
  type,
} from "../../ui";

/** Home: the in-game date, the stable, and the inbox (a placeholder until messages exist). */
export default function HomeScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  const runners = useMemo(() => (world ? upcomingRunners(world) : []), [world]);

  const today = useMemo(() => {
    if (!world) return { meetings: 0, races: 0, open: 0 };
    const fixtureIds = new Set(
      world.fixtures.filter((f) => f.date === world.current_date).map((f) => f.id),
    );
    return {
      meetings: fixtureIds.size,
      races: world.races.filter((r) => fixtureIds.has(r.fixture_id)).length,
      open: world.races.filter((r) => r.entries_close_at >= world.current_date).length,
    };
  }, [world]);

  if (!world || !stable) return null;

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <View style={styles.titleRow}>
        <View>
          <DisplayText
            size={type.screenTitle}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            {formatShortDate(world.current_date)}
          </DisplayText>
          <BodyText size={type.row} color={colors.textSoft} style={shadow.text}>
            Week {seasonWeek(world)} of the season · {stable.name}
          </BodyText>
        </View>
      </View>

      <HeadlineStrip
        items={[
          { value: String(horses.length), label: "Horses" },
          { value: `${horses.length}/${stable.box_count}`, label: "Boxes" },
          { value: formatMoneyCompact(stable.balance), label: "Balance" },
          { value: String(today.open), label: "Races open" },
          { value: String(Math.round(stable.reputation)), label: "Reputation" },
        ]}
      />

      <SectionHeader title="Inbox" />
      <Pane padding={14} contentStyle={styles.inbox}>
        <View style={styles.inboxIcon}>
          <Ionicons name="mail-open-outline" size={22} color={colors.muted} />
        </View>
        <View style={styles.inboxText}>
          <BodyText weight={600}>Nothing needs you today</BodyText>
          <Caption>
            Entries closing, declarations due, staff reports and owner messages will land here.
          </Caption>
        </View>
      </Pane>

      <SectionHeader
        title="Our runners"
        right={runners.length > 0 ? <Caption>{runners.length} entered</Caption> : undefined}
      />
      <Pane>
        {runners.length === 0 ? (
          <View style={styles.emptyRow}>
            <BodyText color={colors.muted}>Nothing entered. Find a race under Racing.</BodyText>
          </View>
        ) : null}
        {runners.slice(0, 8).map((r, i) => (
          <RunnerRow
            key={r.entry.id}
            runner={r}
            last={i === Math.min(runners.length, 8) - 1}
            onPress={() => openRunner(router, r)}
          />
        ))}
        {runners.length > 8 ? (
          <Caption color={colors.faint} style={styles.more}>
            and {runners.length - 8} more
          </Caption>
        ) : null}
      </Pane>

      <SectionHeader title="Today's racing" />
      <Pane padding={14}>
        <BodyText color={colors.textSoft}>
          {today.races === 0
            ? "No meetings today."
            : `${today.races} race${today.races === 1 ? "" : "s"} across ${today.meetings} meeting${today.meetings === 1 ? "" : "s"}.`}
        </BodyText>
        <Caption style={{ marginTop: 4 }}>Press Continue in the header to advance a day.</Caption>
      </Pane>
    </Screen>
  );
}

function openRunner(router: ReturnType<typeof useRouter>, r: UpcomingRunner) {
  const id = r.race.id;
  if (r.state.kind === "result") {
    router.push({ pathname: "/race/live/[id]", params: { id, mode: "result" } });
  } else if (r.state.kind === "today") {
    router.push({ pathname: "/race/prerace/[id]", params: { id } });
  } else {
    router.push({ pathname: "/race/[id]", params: { id } });
  }
}

function RunnerRow({
  runner,
  last,
  onPress,
}: {
  runner: UpcomingRunner;
  last: boolean;
  onPress: () => void;
}) {
  const { horse, race, track, date, state } = runner;
  const tone =
    state.kind === "today"
      ? colors.accent
      : state.kind === "result"
        ? state.position === 1
          ? colors.good
          : colors.label
        : state.kind === "balloted"
          ? colors.faint
          : colors.textSoft;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${horse.name}, ${raceTitle(race)}, ${runnerStateWords(state)}`}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      <View style={styles.rowText}>
        <DisplayText size={type.numberMd} weight={700} numberOfLines={1}>
          {horse.name}
        </DisplayText>
        <Caption numberOfLines={1}>
          {formatShortDate(date)} · {race.off_time} · {shortTrackName(track.name)} ·{" "}
          {raceTitle(race)}
        </Caption>
      </View>
      <DisplayText size={type.numberSm} weight={700} color={tone} align="right">
        {runnerStateWords(state)}
      </DisplayText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  inbox: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  inboxIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  inboxText: { flex: 1, gap: 3 },
  emptyRow: { padding: 14 },
  more: { paddingHorizontal: 10, paddingVertical: 6 },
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
  rowText: { flex: 1, minWidth: 0 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
