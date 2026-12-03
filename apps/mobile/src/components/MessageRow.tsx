import { Ionicons } from "@expo/vector-icons";
import type { Message } from "@stable/sim";
import { Pressable, StyleSheet, View } from "react-native";
import { formatPersonShort, formatShortDate } from "../lib/format";
import { BodyText, Caption, colors, lines, type } from "../ui";

/** One inbox message: unread dot, subject, then date · sender · first line. Used on Home and the Inbox. */
export function MessageRow({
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
