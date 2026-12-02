import { StyleSheet, View } from "react-native";
import { Pane } from "./Pane";
import { DisplayText, Label } from "./Text";
import { lines, type } from "./tokens";

export interface HeadlineItem {
  value: string;
  label: string;
  color?: string;
}

/** Four or five big numbers in one panel, hairlines between, label underneath. */
export function HeadlineStrip({ items }: { items: readonly HeadlineItem[] }) {
  return (
    <Pane paddingVertical={8} paddingHorizontal={4} contentStyle={styles.row}>
      {items.map((item, i) => (
        <View key={item.label} style={[styles.cell, i > 0 && styles.divided]}>
          <DisplayText size={type.headline} weight={800} color={item.color} align="center">
            {item.value}
          </DisplayText>
          <Label align="center">{item.label}</Label>
        </View>
      ))}
    </Pane>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  cell: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 2 },
  divided: { borderLeftWidth: 1, borderLeftColor: lines.divider },
});
