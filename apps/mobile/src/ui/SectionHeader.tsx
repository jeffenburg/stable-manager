import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { DisplayText } from "./Text";
import { colors, shadow, space } from "./tokens";

/**
 * The heading between panels ("Entries so far", "Prize money", "Inbox"): 13px
 * condensed caps in the soft text colour, with an optional right-hand slot.
 * Heavier than the 10px field label so it reads as a heading on the photo.
 */
export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <DisplayText
        size={13}
        weight={700}
        uppercase
        tracking={0.08}
        color={colors.textSoft}
        style={shadow.text}
      >
        {title}
      </DisplayText>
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
