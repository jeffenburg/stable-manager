import { Ionicons } from "@expo/vector-icons";
import type { PatternLevel } from "@stable/sim";
import { StyleSheet, View } from "react-native";
import { DisplayText } from "../../ui";

/**
 * The pattern level worn as a badge (DESIGN.md §14, 4 Dec 2026): gold with a trophy for a
 * Group 1, silver for a Group 2, bronze for a Group 3, a quiet plate for Listed. Nothing
 * for an ordinary race, so the badge is a signal, not furniture.
 */

export const PATTERN_WORD: Record<PatternLevel, string> = {
  group1: "Group 1",
  group2: "Group 2",
  group3: "Group 3",
  listed: "Listed",
};
export const PATTERN_CODE: Record<PatternLevel, string> = {
  group1: "G1",
  group2: "G2",
  group3: "G3",
  listed: "L",
};

export function patternWord(level: PatternLevel | null | undefined): string | null {
  return level ? PATTERN_WORD[level] : null;
}

const LOOK: Record<PatternLevel, { bg: string; fg: string; border: string; trophy: boolean }> = {
  group1: { bg: "#c9a227", fg: "#1a1408", border: "#f3d976", trophy: true },
  group2: { bg: "#b9bcc4", fg: "#15171c", border: "#e6e8ee", trophy: false },
  group3: { bg: "#b06a35", fg: "#1a0f08", border: "#e0a26e", trophy: false },
  listed: {
    bg: "rgba(255,255,255,0.14)",
    fg: "#f1e9d8",
    border: "rgba(255,255,255,0.28)",
    trophy: false,
  },
};

export function PatternBadge({
  level,
  large = false,
}: {
  level: PatternLevel | null | undefined;
  large?: boolean;
}) {
  if (!level) return null;
  const look = LOOK[level];
  const size = large ? 13 : 10;
  return (
    <View
      style={[
        styles.badge,
        large && styles.large,
        { backgroundColor: look.bg, borderColor: look.border },
      ]}
    >
      {look.trophy ? (
        <Ionicons name="trophy" size={large ? 13 : 10} color={look.fg} style={styles.icon} />
      ) : null}
      <DisplayText size={size} weight={800} uppercase tracking={0.06} color={look.fg}>
        {large ? PATTERN_WORD[level] : PATTERN_CODE[level]}
      </DisplayText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 3,
    paddingHorizontal: 5,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
  },
  large: { height: 22, paddingHorizontal: 8, gap: 5, borderRadius: 6, marginBottom: 4 },
  icon: { marginTop: -1 },
});
