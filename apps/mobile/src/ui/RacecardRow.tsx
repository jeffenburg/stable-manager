import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { DisplayText, Label } from "./Text";
import { colors, lines, tapTarget, type } from "./tokens";

interface RacecardRowProps {
  number: number;
  name: string;
  /** Jockey, age and sex, last run. Pass nodes to colour a claim. */
  subtitle: ReactNode;
  /** Official rating; "—" when the horse has none. */
  or: number | null;
  /** Weight as "9-7"; empty before weights are published. */
  weight: string;
  draw: number | null;
  /** Our horse: accent name and a 10% orange tint. */
  ours?: boolean;
  onPress?: () => void;
  last?: boolean;
}

/** The racecard row from the notes: 44px, number · runner with a caption · OR · weight · draw. */
export function RacecardRow({
  number,
  name,
  subtitle,
  or,
  weight,
  draw,
  ours = false,
  onPress,
  last = false,
}: RacecardRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${number}, ${name}`}
      disabled={!onPress}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [
        styles.row,
        ours && styles.ours,
        pressed && styles.pressed,
        last && styles.last,
      ]}
    >
      <DisplayText size={type.numberSm} weight={700} color={colors.muted} style={styles.number}>
        {String(number)}
      </DisplayText>
      <View style={styles.text}>
        <DisplayText
          size={type.numberMd}
          weight={700}
          color={ours ? colors.accent : colors.text}
          numberOfLines={1}
        >
          {name}
        </DisplayText>
        <View style={styles.subtitle}>{subtitle}</View>
      </View>
      <DisplayText size={type.numberMd} weight={700} align="right" style={styles.or}>
        {or === null ? "—" : String(or)}
      </DisplayText>
      <DisplayText size={type.numberMd} weight={700} align="right" style={styles.weight}>
        {weight}
      </DisplayText>
      <DisplayText size={type.numberMd} weight={700} align="right" style={styles.draw}>
        {draw === null ? "" : String(draw)}
      </DisplayText>
    </Pressable>
  );
}

/** The column labels above the rows. */
export function RacecardHeader() {
  return (
    <View style={styles.header}>
      <Label style={styles.number}>No</Label>
      <Label style={styles.text}>Runner · jockey</Label>
      <Label style={styles.or} align="right">
        OR
      </Label>
      <Label style={styles.weight} align="right">
        Wt
      </Label>
      <Label style={styles.draw} align="right">
        Dr
      </Label>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: tapTarget,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 26,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.strip,
  },
  number: { width: 18 },
  text: { flex: 1, minWidth: 0 },
  subtitle: { flexDirection: "row", flexWrap: "wrap", marginTop: 1 },
  or: { width: 30 },
  weight: { width: 36 },
  draw: { width: 26 },
  ours: { backgroundColor: lines.ourTint },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
