import { Pressable, StyleSheet, View } from "react-native";
import { Pane } from "./Pane";
import { DisplayText, Label } from "./Text";
import { lines, type } from "./tokens";

export interface HeadlineItem {
  value: string;
  label: string;
  color?: string;
  /** A small figure beside the value (the change in fitness after a run), in its own colour. */
  note?: string;
  noteColor?: string;
  /** A small coloured dot before the label (the surface under a trip). */
  dot?: string;
  /** A tappable tile (the Horses count opens the Yard). */
  onPress?: () => void;
}

/** Four or five big numbers in one panel, hairlines between, label underneath. */
export function HeadlineStrip({ items }: { items: readonly HeadlineItem[] }) {
  return (
    <Pane paddingVertical={8} paddingHorizontal={4} contentStyle={styles.row}>
      {items.map((item, i) => (
        <Pressable
          key={item.label}
          accessibilityRole={item.onPress ? "button" : undefined}
          accessibilityLabel={`${item.label} ${item.value}`}
          disabled={!item.onPress}
          onPress={item.onPress}
          style={({ pressed }) => [styles.cell, i > 0 && styles.divided, pressed && styles.pressed]}
        >
          <View style={styles.valueRow}>
            <DisplayText size={type.headline} weight={800} color={item.color} align="center">
              {item.value}
            </DisplayText>
            {item.note ? (
              <DisplayText size={12} weight={700} color={item.noteColor} style={styles.note}>
                {item.note}
              </DisplayText>
            ) : null}
          </View>
          <View style={styles.labelRow}>
            {item.dot ? <View style={[styles.dot, { backgroundColor: item.dot }]} /> : null}
            <Label align="center" numberOfLines={1}>
              {item.label}
            </Label>
          </View>
        </Pressable>
      ))}
    </Pane>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  cell: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 2 },
  divided: { borderLeftWidth: 1, borderLeftColor: lines.divider },
  pressed: { opacity: 0.6 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  valueRow: { flexDirection: "row", alignItems: "flex-end", gap: 3 },
  note: { paddingBottom: 3 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
});
