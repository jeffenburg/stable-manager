import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatPersonShort, formatShortDate } from "../../lib/format";
import { personRoleWords, signOff } from "../../lib/people";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Pane,
  Screen,
  shadow,
  space,
  type,
} from "../../ui";

/** One inbox message. Opening it marks it read. */
export default function MessageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const markRead = useWorldStore((s) => s.markRead);
  const message = useMemo(() => world?.messages.find((m) => m.id === id) ?? null, [world, id]);
  const from = useMemo(
    () => (message?.from_person ? world?.people.find((p) => p.id === message.from_person) : null),
    [world, message],
  );
  const horse = useMemo(
    () => (message?.horse_id ? world?.horses.find((h) => h.id === message.horse_id) : null),
    [world, message],
  );

  useEffect(() => {
    if (id && message && message.read_at === null) markRead(id);
  }, [id, message, markRead]);

  if (!world || !message) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Message not found.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const role = from ? personRoleWords(from) : "";

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {horse ? (
            <Button
              label={horse.name}
              variant="secondary"
              flex
              onPress={() => router.push({ pathname: "/horse/[id]", params: { id: horse.id } })}
            />
          ) : null}
          {message.race_id ? (
            <Button
              label="Result"
              flex
              onPress={() =>
                router.push({
                  pathname: "/race/live/[id]",
                  params: { id: message.race_id ?? "", mode: "result" },
                })
              }
            />
          ) : null}
        </View>
      }
    >
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleText}>
          <DisplayText
            size={15}
            weight={700}
            uppercase
            tracking={0.06}
            color={colors.textSoft}
            style={shadow.text}
          >
            {formatShortDate(message.date)}
            {from
              ? ` · ${formatPersonShort(from.first_name, from.last_name)}`
              : message.kind === "vet_warning"
                ? " · The vet"
                : message.kind === "stewards"
                  ? " · The stewards"
                  : message.kind === "market"
                    ? " · The market"
                    : message.kind === "welcome"
                      ? " · The yard"
                      : message.kind === "statement" ||
                          message.kind === "game_over" ||
                          message.kind === "owner_late"
                        ? " · The bank"
                        : ""}
            {role ? `, ${role}` : ""}
          </DisplayText>
          <DisplayText size={type.screenTitleLong} weight={800} uppercase style={shadow.text}>
            {message.subject}
          </DisplayText>
        </View>
      </View>

      <Pane padding={16} leftBorder={colors.accent}>
        {message.body.split("\n\n").map((para, i) => (
          <BodyText
            key={`${message.id}:${para}`}
            style={i > 0 ? styles.para : undefined}
            italic={i > 0}
          >
            {para}
          </BodyText>
        ))}
        {from ? <Caption style={styles.sign}>— {signOff(from)}</Caption> : null}
      </Pane>
      <View style={{ height: space[2] }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  back: { width: 44, height: 44, marginLeft: -12, alignItems: "center", justifyContent: "center" },
  titleText: { flex: 1, minWidth: 0 },
  para: { marginTop: 12 },
  sign: { marginTop: 10 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
