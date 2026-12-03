import { Ionicons } from "@expo/vector-icons";
import { inbox } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { MessageRow } from "../components/MessageRow";
import { PlayerHeader } from "../components/PlayerHeader";
import { showToast } from "../state/toast-store";
import { useWorldStore } from "../state/world-store";
import { BodyText, Button, Caption, colors, DisplayText, Pane, Screen, shadow, type } from "../ui";

/** The whole inbox, newest first, from the header's envelope. Home shows the top of it. */
export default function InboxScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const markAllRead = useWorldStore((s) => s.markAllRead);
  const messages = useMemo(() => (world ? inbox(world) : []), [world]);
  if (!world) return null;
  const unread = messages.filter((m) => m.read_at === null).length;

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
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
            size={type.screenTitle}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            Inbox
          </DisplayText>
          <Caption style={shadow.text}>
            {messages.length === 0
              ? "Nothing yet"
              : `${messages.length} ${messages.length === 1 ? "message" : "messages"}${unread > 0 ? ` · ${unread} unread` : ""}`}
          </Caption>
        </View>
        {unread > 0 ? (
          <Button
            label="Mark all read"
            variant="secondary"
            height={36}
            onPress={() => {
              markAllRead();
              showToast("Inbox", `${unread} marked read`);
            }}
          />
        ) : null}
      </View>
      <Pane>
        {messages.length === 0 ? (
          <View style={styles.empty}>
            <BodyText color={colors.muted}>
              The yard writes after each of our runs; owners and staff follow.
            </BodyText>
          </View>
        ) : null}
        {messages.map((m, i) => (
          <MessageRow
            key={m.id}
            message={m}
            from={m.from_person ? (world.people.find((p) => p.id === m.from_person) ?? null) : null}
            last={i === messages.length - 1}
            onPress={() => router.push({ pathname: "/message/[id]", params: { id: m.id } })}
          />
        ))}
      </Pane>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  back: { width: 44, height: 44, marginLeft: -12, alignItems: "center", justifyContent: "center" },
  titleText: { flex: 1, minWidth: 0 },
  empty: { padding: 14 },
});
