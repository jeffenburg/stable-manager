import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { formatMonthYear } from "../../lib/format";
import { Caption, colors, DisplayText, lines, radius, shadow, type } from "../../ui";

/**
 * The race finder's month: ‹ November 2026 › (DESIGN.md §14, 4 Dec 2026). The list shows one
 * month at a time, so a far month is two taps away and the top of the list is never far.
 */
export function MonthBar({
  months,
  month,
  onChange,
}: {
  months: readonly string[];
  month: string;
  onChange: (month: string) => void;
}) {
  const i = months.indexOf(month);
  const prev = i > 0 ? months[i - 1] : undefined;
  const next = i >= 0 && i < months.length - 1 ? months[i + 1] : undefined;
  const first = months[0];
  return (
    <View style={styles.bar}>
      <Arrow
        name="chevron-back"
        label={prev ? `Previous month, ${formatMonthYear(prev)}` : "No earlier month"}
        onPress={prev ? () => onChange(prev) : undefined}
      />
      <View style={styles.middle}>
        <DisplayText
          size={type.headline}
          weight={700}
          uppercase
          tracking={0.04}
          style={shadow.text}
        >
          {formatMonthYear(month)}
        </DisplayText>
        {first && month !== first ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onChange(first)}>
            <Caption color={colors.accent}>Back to {formatMonthYear(first)}</Caption>
          </Pressable>
        ) : (
          <Caption color={colors.muted}>
            {i + 1} of {months.length}
          </Caption>
        )}
      </View>
      <Arrow
        name="chevron-forward"
        label={next ? `Next month, ${formatMonthYear(next)}` : "No later month"}
        onPress={next ? () => onChange(next) : undefined}
      />
    </View>
  );
}

function Arrow({
  name,
  label,
  onPress,
}: {
  name: "chevron-back" | "chevron-forward";
  label: string;
  onPress: (() => void) | undefined;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}
    >
      <Ionicons name={name} size={22} color={onPress ? colors.accent : colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  middle: { flex: 1, alignItems: "center", gap: 2 },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: radius.button,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: lines.strip,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
});
