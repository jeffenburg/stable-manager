import { Ionicons } from "@expo/vector-icons";
import { gallopLots, inbox, paperPieces } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { MessageRow } from "../../components/MessageRow";
import { PlayerHeader } from "../../components/PlayerHeader";
import { EntryAheadRow } from "../../components/racing/EntryAheadRow";
import {
  formatMoneyCompact,
  formatShortDate,
  seasonWeek,
  turfCountdown,
  turfCountdownLine,
} from "../../lib/format";
import { meetingLine, nextMeeting } from "../../lib/meetings";
import { upcomingRunners } from "../../lib/runners";
import { saleCard } from "../../lib/sale";
import { entriesAhead } from "../../lib/season";
import { dayWeather } from "../../lib/weather";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  ListRow,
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
  // In the winter the meeting line looks four months ahead, for the new year's first big meeting.
  const countdown = world ? turfCountdown(world) : null;
  const gallopsToWatch = useMemo(
    () => (world ? gallopLots(world).filter((l) => !l.watched).length : 0),
    [world],
  );
  const winter = countdown !== null;
  const meeting = useMemo(
    () => (world ? nextMeeting(world, winter ? 120 : 21) : null),
    [world, winter],
  );
  // The paper's shortcut (DESIGN.md §14): how many pieces the latest edition carries.
  const stories = useMemo(() => {
    if (!world) return 0;
    let last: string | null = null;
    for (const r of world.runs) if (last === null || r.date > last) last = r.date;
    return last ? paperPieces(world, last).length : 0;
  }, [world]);

  // The day's weather, top right (DESIGN.md §14; brief 6.3b §5).
  const weather = useMemo(() => (world ? dayWeather(world, world.current_date) : null), [world]);
  const ahead = useMemo(() => (world ? entriesAhead(world, { withResults: true }) : []), [world]);
  const sale = useMemo(() => (world ? saleCard(world) : null), [world]);

  const today = useMemo(() => {
    if (!world) return { meetings: 0, races: 0 };
    const fixtureIds = new Set(
      world.fixtures.filter((f) => f.date === world.current_date).map((f) => f.id),
    );
    return {
      meetings: fixtureIds.size,
      races: world.races.filter((r) => fixtureIds.has(r.fixture_id)).length,
    };
  }, [world]);

  if (!world || !stable) return null;

  const date = world.current_date;
  const todays = runners.filter((r) => r.date <= date);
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
            <BodyText size={type.row} weight={700} color={colors.text} style={shadow.text}>
              {seasonWeek(world) === null
                ? "The all-weather winter"
                : `Week ${seasonWeek(world)} of the season`}{" "}
              ›
            </BodyText>
            {countdown ? (
              <BodyText size={type.row} color={colors.textSoft} style={shadow.text}>
                {turfCountdownLine(countdown)}
              </BodyText>
            ) : null}
            {meeting ? (
              <BodyText size={type.row} color={colors.textSoft} style={shadow.text}>
                {meetingLine(meeting)}
              </BodyText>
            ) : null}
          </Pressable>
        </View>
        {/* The day's weather, top right, with the day's meetings under it (4 Dec 2026). */}
        {weather ? (
          <View style={styles.weather}>
            <View style={styles.weatherTop}>
              <Ionicons name={weather.icon} size={18} color={colors.text} />
              <BodyText size={type.row} weight={600} style={shadow.text}>
                {weather.short}
              </BodyText>
            </View>
            <Caption color={colors.textSoft} style={shadow.text}>
              {today.meetings === 0
                ? "No racing"
                : `${today.meetings} ${today.meetings === 1 ? "meeting" : "meetings"}`}
            </Caption>
          </View>
        ) : null}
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

      {/* The October sale, from the catalogue to its last day (DESIGN.md §11). */}
      {sale ? (
        <Pane paddingVertical={2}>
          <ListRow
            title={sale.title}
            subtitle={sale.subtitle}
            highlighted={sale.urgent}
            onPress={() => router.push("/sale")}
            last
          />
        </Pane>
      ) : null}

      {/* View gallops (DESIGN.md §6, 5 Dec 2026): this morning's work, when two or more worked. */}
      {gallopsToWatch > 0 ? (
        <Pane paddingVertical={2}>
          <ListRow
            title="View gallops"
            subtitle={`${gallopsToWatch} ${gallopsToWatch === 1 ? "lot" : "lots"} up the gallop this morning`}
            chevron
            onPress={() => router.push("/gallops")}
            last
          />
        </Pane>
      ) : null}

      {/* Entries, with the days to go (4 Dec 2026); no section at all when there are none. */}
      {ahead.length > 0 ? (
        <>
          <SectionHeader title="Entries" />
          <Pane paddingVertical={2}>
            {ahead.map((row, i) => (
              <EntryAheadRow key={row.key} row={row} world={world} last={i === ahead.length - 1} />
            ))}
          </Pane>
        </>
      ) : null}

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

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Developer screen"
        onPress={() => router.push("/dev")}
        style={styles.devLine}
      >
        <Caption color={colors.faint} style={shadow.text}>
          Developer ›
        </Caption>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The weather sits level with the date at the very top (4 Dec 2026).
  titleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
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
  devLine: { alignSelf: "flex-start", paddingHorizontal: 4, paddingVertical: 6 },
  weather: { alignItems: "flex-end", gap: 2 },
  weatherTop: { flexDirection: "row", alignItems: "center", gap: 6 },
});
