import { StyleSheet, View } from "react-native";
import { Pane } from "./Pane";
import { BodyText, NumberText } from "./Text";
import { colors, lines, type } from "./tokens";

export interface AttributeItem {
  label: string;
  /** 1–100, or null for unknown. */
  value: number | null;
  /** Optional range shown after the number (the dev-screen toggle). */
  range?: string;
}

/**
 * Two columns of `label … number`, 6px row padding, hairlines, numbers 20px
 * condensed and colour-banded. Only the number is coloured.
 */
export function AttributeTable({ items }: { items: readonly AttributeItem[] }) {
  const half = Math.ceil(items.length / 2);
  const columns = [items.slice(0, half), items.slice(half)];
  return (
    <Pane paddingVertical={6} paddingHorizontal={14} contentStyle={styles.columns}>
      {columns.map((column, c) => (
        <View key={c === 0 ? "left" : "right"} style={styles.column}>
          {column.map((item, i) => (
            <View key={item.label} style={[styles.row, i === column.length - 1 && styles.lastRow]}>
              <BodyText size={type.row} color={colors.label}>
                {item.label}
              </BodyText>
              <View style={styles.valueCell}>
                <NumberText value={item.value} size={type.numberLg} weight={800} band />
                {item.range ? (
                  <BodyText size={type.label} color={colors.faint}>
                    {item.range}
                  </BodyText>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ))}
    </Pane>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: "row", columnGap: 22 },
  column: { flex: 1 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  lastRow: { borderBottomWidth: 0 },
  valueCell: { alignItems: "flex-end" },
});
