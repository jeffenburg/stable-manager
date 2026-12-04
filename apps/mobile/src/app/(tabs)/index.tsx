import { Ionicons } from "@expo/vector-icons";
import { inbox, paperPieces } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { MessageRow } from "../../components/MessageRow";
import { PlayerHeader } from "../../components/PlayerHeader";
import { AimRow } from "../../components/racing/AimRow";
import { RunnerRow } from "../../components/racing/RunnerRow";
import { formatMoneyCompact, formatShortDate, seasonWeek } from "../../lib/format";
import { meetingLine, nextMeeting } from "../../lib/meetings";
import { upcomingRunners } from "../../lib/runners";
import { aimedRaces } from "../../lib/targets";
import { dayWeather, goingLine } from "../../lib/weather";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  Pane,
  Screen,
  SectionHeader,
  shadow,
  type,
} from "../../ui";

const INBOX_ROWS = 6;

/**
 * Home: the day's front page (DESIGN.md §14). Our entries, today's runners with
 * their results first, then the inbox.
 */
export default function HomeScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  const runners = useMemo(() => (world ? upcomingRunners(world) : []), [world]);
  const messages = useMemo(() => (world ? inbox(world) : []), [world]);
  const aims = useMemo(() => (world ? aimedRaces(world) : []), [world]);
  const meeting = useMemo(() => (world ? nextMeeting(world) : null), [world]);
  // The paper's shortcut (DESIGN.md §14): how many pieces the latest edition carries.
  const stories = useMemo(() => {
    if (!world) return 0;
    let last: string | null = null;
    for (const r of world.runs) if (last === null || r.date > last) last = r.date;
    return last ? paperPieces(world, last).length : 0;
  }, [world]);

  // The day's weather and going in a line (DESIGN.md §14; brief 6.3b §5).
  const weather = useMemo(() => (world ? dayWeather(world, world.current_date) : null), [world]);
  const going = useMemo(() => (world ? goingLine(world, world.current_date) : ""), [world]);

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

  const date = world.current_date;
  const todays = runners.filter((r) => r.date <= date);
  // Every entry, however far off (3 Dec 2026): the season's plan in one list.
  const soon = runners;
  const unread = messages.filter((m) => m.read_at === null).length;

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
            {formatShortDate(date)}
          </DisplayText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open the season"
            onPress={() => router.push({ pathname: "/(tabs)/racing", params: { view: "season" } })}
            hitSlop={6}
          >
            <BodyText size={type.row} color={colors.textSoft} style={shadow.text}>
              Week {seasonWeek(world)} of the season
              {meeting ? ` · ${meetingLine(meeting)}` : ""} ›
            </BodyText>
          </Pressable>
        </View>
      </View>

      <HeadlineStrip
        items={[
          {
            value: String(horses.length),
            label: "Horses",
            onPress: () => router.push("/(tabs)/yard"),
          },
          { value: formatMoneyCompact(stable.balance), label: "Balance" },
          {
            value: String(todays.length),
            label: "Runners today",
            color: todays.length > 0 ? colors.accent : undefined,
          },
          { value: String(Math.round(stable.reputation)), label: "Reputation" },
        ]}
      />

      {weather ? (
        <View style={styles.weatherRow}>
          <Ionicons name={weather.icon} size={16} color={colors.textSoft} />
          <Caption color={colors.textSoft} numberOfLines={1} style={styles.weatherText}>
            {weather.line}
            {going ? ` · ${going}` : ""}
          </Caption>
        </View>
      ) : null}

      <SectionHeader
        title="Entries"
        right={
          <Caption>
            {today.races === 0
              ? "No meetings today"
              : `${today.races} races at ${today.meetings} ${today.meetings === 1 ? "meeting" : "meetings"} today`}
          </Caption>
        }
      />
      <Pane>
        {soon.length === 0 && aims.length === 0 ? (
          <View style={styles.emptyRow}>
            <BodyText color={colors.muted}>
              Nothing entered. Find a race from a horse, or in Racing.
            </BodyText>
          </View>
        ) : null}
        {soon.map((r, i) => (
          <RunnerRow
            key={r.entry.id}
            runner={r}
            last={aims.length === 0 && i === soon.length - 1}
          />
        ))}
        {aims.map((a, i) => (
          <AimRow key={`${a.horse.id}/${a.race.id}`} aim={a} last={i === aims.length - 1} />
        ))}
      </Pane>

      {stories > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open the paper"
          onPress={() => router.push("/(tabs)/news")}
          style={styles.paperLine}
        >
          <Caption color={colors.textSoft} style={shadow.text}>
            The paper · {stories} {stories === 1 ? "story" : "stories"} ›
          </Caption>
        </Pressable>
      ) : null}

      <SectionHeader
        title="Inbox"
        right={unread > 0 ? <Caption color={colors.accent}>{unread} unread</Caption> : undefined}
      />
      <Pane>
        {messages.length === 0 ? (
          <View style={[styles.emptyRow, styles.inbox]}>
            <View style={styles.inboxIcon}>
              <Ionicons name="mail-open-outline" size={22} color={colors.muted} />
            </View>
            <View style={styles.inboxText}>
              <BodyText weight={600}>Nothing needs you today</BodyText>
              <Caption>
                The yard writes after each of our runs. Entries closing, staff reports and owners'
                messages follow.
              </Caption>
            </View>
          </View>
        ) : null}
        {messages.slice(0, INBOX_ROWS).map((m, i) => (
          <MessageRow
            key={m.id}
            message={m}
            from={m.from_person ? (world.people.find((p) => p.id === m.from_person) ?? null) : null}
            last={i === Math.min(messages.length, INBOX_ROWS) - 1}
            onPress={() => router.push({ pathname: "/message/[id]", params: { id: m.id } })}
          />
        ))}
        {messages.length > INBOX_ROWS ? (
          <Caption color={colors.faint} style={styles.more}>
            and {messages.length - INBOX_ROWS} older
          </Caption>
        ) : null}
      </Pane>
      <Caption style={[styles.hint, shadow.text]}>
        {today.open} races still open for entries · press Continue in the header to advance a day
      </Caption>
    </Screen>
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
  paperLine: { paddingHorizontal: 4, paddingVertical: 2 },
  weatherRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4 },
  weatherText: { flex: 1 },
  hint: { paddingHorizontal: 2 },
});
