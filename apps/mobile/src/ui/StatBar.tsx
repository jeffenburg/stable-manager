import { StyleSheet, View } from "react-native";
import { BodyText, NumberText } from "./Text";
import { colors, lines, type } from "./tokens";

interface StatBarProps {
  label: string;
  /** 0–100. */
  value: number;
  /** Fill colour. Defaults to the accent; pass good/warn/bad for semantics. */
  color?: string;
  showValue?: boolean;
  /** Day-on-day change, drawn as a coloured arrow after the label. */
  delta?: number;
  /** The arrow is green when the number falls (fatigue), not when it rises. */
  lowerIsBetter?: boolean;
}

/** Label and number on one line, an 8px track underneath (the Training tab bars). */
export function StatBar({
  label,
  value,
  color = colors.accent,
  showValue = true,
  delta = 0,
  lowerIsBetter = false,
}: StatBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const improving = delta > 0 !== lowerIsBetter;
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: clamped }}>
      <View style={styles.head}>
        <BodyText size={type.row} color={colors.label}>
          {label}
          {delta !== 0 ? (
            <BodyText size={type.row} color={improving ? colors.good : colors.bad}>
              {` ${delta > 0 ? "▲" : "▼"}${Math.abs(delta)}`}
            </BodyText>
          ) : null}
        </BodyText>
        {showValue ? <NumberText value={clamped} size={18} /> : null}
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${clamped}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  track: { height: 8, borderRadius: 4, backgroundColor: lines.track, marginTop: 3 },
  fill: { height: 8, borderRadius: 4 },
});
