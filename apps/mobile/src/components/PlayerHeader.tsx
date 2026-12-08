import { Ionicons } from "@expo/vector-icons";
import { isGameOver, lotsInRing } from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney, formatPersonShort, formatShortDate, seasonWeek } from "../lib/format";
import { usePlayerStable, useUnreadCount } from "../state/selectors";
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
import { SkipSheet } from "./SkipSheet";

/**
 * The player header on every screen: crest, stable name, trainer, balance, week and date, inbox, and the Continue control.
 * Continue runs the day tick: one day on, entries close and runners are declared.
 */
export function PlayerHeader() {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const advanceDay = useWorldStore((s) => s.advanceDay);
  const [skipOpen, setSkipOpen] = useState(false);
  const over = useWorldStore((s) => (s.world ? isGameOver(s.world) : false));
  const stable = usePlayerStable();
  const trainer = world?.people.find((p) => p.id === stable?.trainer_person);
  const unread = useUnreadCount();
  const router = useRouter();
  // Starred lots in the ring today (7 Dec 2026, the user missed the sale twice): Continue asks
  // first, since carrying on sends them to the room.
  const onContinue = () => {
    const ring = world ? lotsInRing(world) : [];
    if (ring.length === 0) {
      advanceDay();
      return;
    }
    Alert.alert(
      `${ring.length} of your starred ${ring.length === 1 ? "lots is" : "lots are"} in the ring today`,
      "Carry on and they go to the room.",
      [
        { text: "Go to the sale", onPress: () => router.push("/sale") },
        { text: "Carry on", style: "destructive", onPress: advanceDay },
      ],
    );
  };

  return (
    <View style={[styles.outer, shadow.header]}>
      <LinearGradient
        colors={gradients.header.colors}
        locations={gradients.header.locations}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.highlight} />
      <View style={[styles.row, { paddingTop: insets.top + 8 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Home"
          onPress={() => router.navigate("/(tabs)")}
          style={styles.home}
        >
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
              {trainer ? formatPersonShort(trainer.first_name, trainer.last_name) : "—"}
            </Caption>
          </View>
        </Pressable>
        <View style={styles.money}>
          <DisplayText size={type.numberMd} weight={700} align="right">
            {formatMoney(stable?.balance ?? 0)}
          </DisplayText>
          <Caption align="right">
            {world
              ? `${seasonWeek(world) === null ? "Winter" : `Wk ${seasonWeek(world)}`} · ${formatShortDate(world.current_date)}`
              : "—"}
          </Caption>
        </View>
        <View style={styles.inbox}>
          <Button
            square
            variant="secondary"
            accessibilityLabel={unread > 0 ? `Inbox, ${unread} unread` : "Inbox"}
            icon={<Ionicons name="mail-outline" size={18} color={colors.text} />}
            onPress={() => router.push("/inbox")}
          />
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
        </View>
        <Button
          square
          accessibilityLabel={
            over ? "Game over: the save is read-only" : "Continue to the next day"
          }
          icon={<Ionicons name={over ? "lock-closed" : "play"} size={18} color={colors.onAccent} />}
          disabled={over}
          onPress={onContinue}
          onLongPress={() => setSkipOpen(true)}
          delayLongPress={450}
        />
        <SkipSheet visible={skipOpen} onClose={() => setSkipOpen(false)} />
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
  home: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 },
  identity: { flex: 1, minWidth: 0 },
  money: { alignItems: "flex-end" },
  inbox: { width: 38, height: 38 },
  badge: {
    position: "absolute",
    top: -5,
    right: -5,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
