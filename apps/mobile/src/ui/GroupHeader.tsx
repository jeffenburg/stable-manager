import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { DisplayText, Label } from "./Text";
import { colors, lines, shadow, space } from "./tokens";

interface GroupHeaderProps {
  title: string;
  /** Smaller line after the title, e.g. "4 meetings". */
  subtitle?: string;
  /** Right-hand slot: a count, a button. */
  right?: ReactNode;
  /** No top margin for the first group in a list. */
  first?: boolean;
}

/**
 * The prominent divider between groups in a list (the date in the race finder):
 * condensed uppercase title on the photo, a hairline rule beneath. Reused for
 * any section that needs more weight than a SectionHeader label.
 */
export function GroupHeader({ title, subtitle, right, first = false }: GroupHeaderProps) {
  return (
    <View style={[styles.wrap, !first && styles.spaced]}>
      <View style={styles.row}>
        <View style={styles.text}>
          <DisplayText size={20} weight={800} uppercase tracking={0.03} style={shadow.text}>
            {title}
          </DisplayText>
          {subtitle ? <Label color={colors.label}>{subtitle}</Label> : null}
        </View>
        {right}
      </View>
      <View style={styles.rule} />
    </View>
  );
}

/** A sub-header within a group: the meeting under a date. */
export function SubHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.sub}>
      <Label color={colors.textSoft} style={styles.subTitle}>
        {title}
      </Label>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  spaced: { marginTop: space[4] },
  row: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  text: { gap: 1 },
  rule: { height: 1, backgroundColor: lines.highlightStrong },
  sub: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space[1],
    marginBottom: -space[1],
  },
  subTitle: { letterSpacing: 1 },
});
