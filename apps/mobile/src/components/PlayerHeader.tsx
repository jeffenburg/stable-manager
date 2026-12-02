import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney, formatPersonShort, formatShortDate, seasonWeek } from "../lib/format";
import { usePlayerHorses, usePlayerStable, useUnreadCount } from "../state/selectors";
import { useWorldStore } from "../state/world-store";
import {
  Button,
  Caption,
  colors,
  DisplayText,
  gradients,
  lines,
  radius,
  shadow,
  type,
} from "../ui";

/**
 * The player header on every screen: crest, stable name, trainer and horses
 * in training, balance, week and date, inbox, and the Continue control.
 * Continue runs the day tick: one day on, entries close and runners are declared.
 */
export function PlayerHeader() {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const advanceDay = useWorldStore((s) => s.advanceDay);
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  const trainer = world?.people.find((p) => p.id === stable?.trainer_person);
  const unread = useUnreadCount();
  const router = useRouter();

  return (
    <View style={[styles.outer, shadow.header]}>
      <LinearGradient
        colors={gradients.header.colors}
        locations={gradients.header.locations}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.highlight} />
      <View style={[styles.row, { paddingTop: insets.top + 8 }]}>
        <View style={styles.crest}>
          <LinearGradient
            colors={[colors.accent, colors.accent, colors.crestGreen, colors.crestGreen]}
            locations={[0, 0.5, 0.5, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <View style={styles.identity}>
          <DisplayText size={16} weight={700} uppercase numberOfLines={1}>
            {stable?.name ?? "—"}
          </DisplayText>
          <Caption numberOfLines={1}>
            {trainer ? formatPersonShort(trainer.first_name, trainer.last_name) : "—"} ·{" "}
            {horses.length} in training
          </Caption>
        </View>
        <View style={styles.money}>
          <DisplayText size={type.numberMd} weight={700} align="right">
            {formatMoney(stable?.balance ?? 0)}
          </DisplayText>
          <Caption align="right">
            {world ? `Wk ${seasonWeek(world)} · ${formatShortDate(world.current_date)}` : "—"}
          </Caption>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread > 0 ? `Inbox, ${unread} unread` : "Inbox"}
          style={styles.inbox}
          onPress={() => router.push("/(tabs)")}
        >
          <Ionicons name="mail-outline" size={20} color={colors.label} />
          {unread > 0 ? (
            <View style={styles.badge}>
              <LinearGradient
                colors={gradients.accent.colors}
                locations={gradients.accent.locations}
                style={StyleSheet.absoluteFill}
              />
              <DisplayText size={11} weight={700} color={colors.onAccent}>
                {String(unread)}
              </DisplayText>
            </View>
          ) : null}
        </Pressable>
        <Button
          square
          accessibilityLabel="Continue to the next day"
          icon={<Ionicons name="play" size={18} color={colors.onAccent} />}
          onPress={advanceDay}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: "rgba(9,12,10,0.98)",
    borderBottomWidth: 1,
    borderBottomColor: lines.header,
    zIndex: 1,
  },
  highlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: lines.header,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 12,
    paddingBottom: 8,
  },
  crest: {
    width: 30,
    height: 30,
    borderRadius: radius.crest,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  identity: { flex: 1, minWidth: 0 },
  money: { alignItems: "flex-end" },
  inbox: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -6,
  },
  badge: {
    position: "absolute",
    top: 3,
    right: 3,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
