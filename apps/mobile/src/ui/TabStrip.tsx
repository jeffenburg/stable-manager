import { Pressable, StyleSheet, View } from "react-native";
import { Pane } from "./Pane";
import { DisplayText } from "./Text";
import { colors, type } from "./tokens";

export interface TabItem<K extends string> {
  key: K;
  label: string;
}

interface TabStripProps<K extends string> {
  items: readonly TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  /** "spread" fills the bar (sections of one thing); "left" packs the tabs like a header. */
  align?: "spread" | "left";
}

/**
 * The raised rounded bar of condensed uppercase tabs. Switches sections on a
 * horse, sorts the Yard, filters races: one component everywhere.
 */
export function TabStrip<K extends string>({
  items,
  value,
  onChange,
  align = "spread",
}: TabStripProps<K>) {
  return (
    <Pane
      variant="tabStrip"
      paddingHorizontal={10}
      contentStyle={align === "left" ? styles.rowLeft : styles.row}
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.key)}
            style={styles.tab}
          >
            <DisplayText
              size={type.sectionTab}
              weight={700}
              uppercase
              tracking={0.06}
              color={active ? colors.text : colors.muted}
            >
              {item.label}
            </DisplayText>
            <View style={[styles.underline, active && styles.underlineActive]} />
          </Pressable>
        );
      })}
    </Pane>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between" },
  rowLeft: { flexDirection: "row", justifyContent: "flex-start", gap: 22 },
  tab: { minHeight: 44, paddingHorizontal: 2, justifyContent: "center" },
  underline: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "transparent",
  },
  underlineActive: { backgroundColor: colors.accent },
});
