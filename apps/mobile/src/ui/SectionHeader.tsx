import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Label } from "./Text";
import { space } from "./tokens";

/** A 10px uppercase label with an optional right-hand slot, used between panels. */
export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <Label>{title}</Label>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: space[1],
    marginBottom: -space[1],
  },
});
