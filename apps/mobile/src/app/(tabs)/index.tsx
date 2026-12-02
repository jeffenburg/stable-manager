import { Ionicons } from "@expo/vector-icons";
import { addDays, inbox, localMeetings, type Message } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { RunnerRow } from "../../components/racing/RunnerRow";
import {
  formatMoneyCompact,
  formatPersonShort,
  formatShortDate,
  seasonWeek,
} from "../../lib/format";
import { upcomingRunners } from "../../lib/runners";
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

const INBOX_ROWS = 6;

/**
 * Home: the day's front page (DESIGN.md §14). Today's runners with their
 * results, this week's upcoming runners, then the inbox.
 */
export default function HomeScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  const runners = useMemo(() => (world ? upcomingRunners(world) : []), [world]);
  const messages = useMemo(() => (world ? inbox(world) : []), [world]);
  const nearby = useMemo(() => (world ? localMeetings(world) : []), [world]);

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
  const weekEnd = addDays(date, 7);
  const todays = runners.filter((r) => r.date <= date);
  const thisWeek = runners.filter((r) => r.date > date && r.date <= weekEnd);
  const later = runners.length - todays.length - thisWeek.length;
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
          <BodyText size={type.row} color={colors.textSoft} style={shadow.text}>
            Week {seasonWeek(world)} of the season · {stable.name}
          </BodyText>
        </View>
      </View>

      <HeadlineStrip
        items={[
          {
            value: String(horses.length),
            label: "Horses",
            onPress: () => router.push("/(tabs)/yard"),
          },
          {
            value: `${horses.length}/${stable.box_count}`,
            label: "Boxes",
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

      <SectionHeader
        title="Today"
        right={
          <Caption>
            {today.races === 0
              ? "No meetings"
              : `${today.races} races at ${today.meetings} ${today.meetings === 1 ? "meeting" : "meetings"}`}
          </Caption>
        }
      />
      <Pane>
        {todays.length === 0 ? (
          <View style={styles.emptyRow}>
            <BodyText color={colors.muted}>No runners of ours today.</BodyText>
          </View>
        ) : null}
        {todays.map((r, i) => (
          <RunnerRow key={r.entry.id} runner={r} last={i === todays.length - 1} />
        ))}
      </Pane>

      {nearby.length > 0 ? (
        <>
          <SectionHeader title="Local this week" right={<Caption>within 150 km</Caption>} />
          <Pane>
            {nearby.map((m, i) => (
              <Pressable
                key={m.fixture.id}
                accessibilityRole="button"
                accessibilityLabel={`${formatShortDate(m.fixture.date)}, ${m.track.name}, ${m.races} races`}
                onPress={() =>
                  router.push({ pathname: "/(tabs)/racing", params: { fixture: m.fixture.id } })
                }
                android_ripple={{ color: "rgba(255,255,255,0.08)" }}
                style={({ pressed }) => [
                  styles.meetingRow,
                  pressed && styles.pressed,
                  i === nearby.length - 1 && styles.lastRow,
                ]}
              >
                <DisplayText size={type.numberSm} weight={700} style={styles.meetingDay}>
                  {formatShortDate(m.fixture.date).slice(0, 3)}
                </DisplayText>
                <View style={styles.meetingText}>
                  <DisplayText size={type.numberMd} weight={700} numberOfLines={1}>
                    {m.track.name}
                  </DisplayText>
                  <Caption>
                    {formatShortDate(m.fixture.date).slice(4)} · {m.races} races · {m.km} km
                  </Caption>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.faint} />
              </Pressable>
            ))}
          </Pane>
        </>
      ) : null}

      {thisWeek.length > 0 || later > 0 ? (
        <>
          <SectionHeader
            title="This week"
            right={later > 0 ? <Caption>{later} more later</Caption> : undefined}
          />
          <Pane>
            {thisWeek.length === 0 ? (
              <View style={styles.emptyRow}>
                <BodyText color={colors.muted}>Nothing else entered this week.</BodyText>
              </View>
            ) : null}
            {thisWeek.map((r, i) => (
              <RunnerRow key={r.entry.id} runner={r} last={i === thisWeek.length - 1} />
            ))}
          </Pane>
        </>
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
                Your assistant writes after each of our runs. Entries closing, staff reports and
                owners' messages follow.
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

function MessageRow({
  message,
  from,
  last,
  onPress,
}: {
  message: Message;
  from: { first_name: string; last_name: string } | null;
  last: boolean;
  onPress: () => void;
}) {
  const unread = message.read_at === null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? "Unread. " : ""}${message.subject}`}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      <View style={[styles.dot, unread && styles.dotUnread]} />
      <View style={styles.rowText}>
        <BodyText size={type.body} weight={unread ? 700 : 500} numberOfLines={1}>
          {message.subject}
        </BodyText>
        <Caption numberOfLines={1}>
          {formatShortDate(message.date)}
          {from ? ` · ${formatPersonShort(from.first_name, from.last_name)}` : ""} ·{" "}
          {message.body.split("\n")[0]}
        </Caption>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  meetingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  meetingDay: { width: 34 },
  meetingText: { flex: 1, minWidth: 0 },
  lastRow: { borderBottomWidth: 0 },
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
  hint: { paddingHorizontal: 2 },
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
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "transparent" },
  dotUnread: { backgroundColor: colors.accent },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
