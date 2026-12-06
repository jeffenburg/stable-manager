import { Ionicons } from "@expo/vector-icons";
import type { MoreInstructions } from "@stable/sim";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { MORE_ROWS, moreCount } from "../../lib/orders";
import { Caption, colors, Label, OptionPill } from "../../ui";

/**
 * More instructions (DESIGN.md §7; brief 6.8, 5 Dec 2026): collapsed by default under the basic
 * three, each row one sideways line of choices, and the two switches for a horse that idles and
 * for a green one. Used on the pre-race screen and for a horse's usual instructions.
 */
export function MoreOrders({
  value,
  onChange,
  disabled = false,
  startOpen = false,
}: {
  value: MoreInstructions;
  onChange: (next: MoreInstructions) => void;
  disabled?: boolean;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const n = moreCount(value);
  const set = (patch: Partial<MoreInstructions>) => {
    if (!disabled) onChange({ ...value, ...patch });
  };
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={styles.head}
        hitSlop={6}
      >
        <Label color={colors.accent}>More instructions{n > 0 ? ` · ${n} set` : ""}</Label>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.accent} />
      </Pressable>
      {open ? (
        <View style={styles.body}>
          {MORE_ROWS.map((row) => (
            <View key={row.key} style={styles.row}>
              <Caption>{row.label}</Caption>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.line}
              >
                {row.options.map(([k, label]) => (
                  <OptionPill
                    key={String(k)}
                    label={label}
                    selected={value[row.key] === k}
                    onPress={() => set({ [row.key]: k } as Partial<MoreInstructions>)}
                  />
                ))}
              </ScrollView>
            </View>
          ))}
          <View style={styles.pills}>
            <OptionPill
              label="Don't hit the front too soon"
              selected={value.hold_front}
              onPress={() => set({ hold_front: !value.hold_front })}
            />
            <OptionPill
              label="Education ride"
              selected={value.education}
              onPress={() => set({ education: !value.education })}
            />
          </View>
          <Caption color={colors.faint}>
            A better jockey carries these out; a poor one may forget or botch them.
          </Caption>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  body: { gap: 8 },
  row: { gap: 4 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  line: { flexDirection: "row", gap: 6 },
});
