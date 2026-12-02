import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { BodyText, Caption } from "./Text";
import { colors, lines, tapTarget, type } from "./tokens";

interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Right-hand slot: numbers, a pill, a date. */
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  /** Tint the row (our horse on a racecard). */
  highlighted?: boolean;
  last?: boolean;
  /** Minimum height; 40 for dense lists, 44 with a subtitle. */
  height?: number;
  accessibilityLabel?: string;
}

/** One line per thing, hairline underneath. Everything the Yard needs in 40px. */
export function ListRow({
  title,
  subtitle,
  right,
  chevron = false,
  onPress,
  highlighted = false,
  last = false,
  height,
  accessibilityLabel,
}: ListRowProps) {
  const minHeight = height ?? (subtitle ? tapTarget : 40);
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={accessibilityLabel}
      disabled={!onPress}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [
        styles.row,
        { minHeight },
        highlighted && styles.highlighted,
        pressed && styles.pressed,
        last && styles.last,
      ]}
    >
      <View style={styles.text}>
        <BodyText size={type.body} weight={600} numberOfLines={1}>
          {title}
        </BodyText>
        {subtitle ? <Caption numberOfLines={1}>{subtitle}</Caption> : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={16} color={colors.faint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  text: { flex: 1, minWidth: 0 },
  highlighted: { backgroundColor: lines.ourTint },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
