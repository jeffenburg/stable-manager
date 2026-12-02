import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoneyCompact, formatShortDate, seasonWeek } from "../../lib/format";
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

/** Home: the in-game date, the stable, and the inbox (a placeholder until messages exist). */
export default function HomeScreen() {
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const horses = usePlayerHorses();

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
});
