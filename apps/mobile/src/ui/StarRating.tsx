import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { colors } from "./tokens";

/**
 * One to five stars, in halves (DESIGN.md §9 "The jockeys"; 5 Dec 2026: "stars aren't really
 * clear: small and hard to tell"): five slots, filled in the accent, the empty ones faint, so
 * the count reads at a glance.
 */
export const StarRating = memo(function StarRating({
  value,
  size = 15,
  label,
}: {
  value: number;
  size?: number;
  /** Accessibility: what is rated. */
  label?: string;
}) {
  const slots = [0, 1, 2, 3, 4].map((i) =>
    value >= i + 1 ? "star" : value >= i + 0.5 ? "star-half" : "star-outline",
  ) as Array<"star" | "star-half" | "star-outline">;
  return (
    <View
      style={styles.row}
      accessibilityRole="image"
      accessibilityLabel={`${label ? `${label}: ` : ""}${value} out of 5 stars`}
    >
      {slots.map((name, i) => (
        <Ionicons
          // biome-ignore lint/suspicious/noArrayIndexKey: five fixed slots
          key={i}
          name={name}
          size={size}
          color={name === "star-outline" ? "rgba(255,255,255,0.22)" : colors.accent}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 1 },
});
