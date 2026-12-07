import { LinearGradient } from "expo-linear-gradient";
import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { Pane } from "./Pane";
import { SectionHeader } from "./SectionHeader";
import { BodyText } from "./Text";
import { bars, colors, lines, type } from "./tokens";

export interface MakeUpItem {
  label: string;
  /** −1 (a clear weakness) to 1 (a clear strength), 0 typical; null when unknown. */
  value: number | null;
}

export interface MakeUpSection {
  title: string;
  items: readonly MakeUpItem[];
}

/**
 * A horse's make-up (DESIGN-NOTES "Make-up bars", 7 Dec 2026): for each section a section header
 * ("Running", "Make-up") over its own pane of bars in two columns, a label over each bar. A bar
 * runs from the centre, right in the accent for a strength, left in blue for a weakness, nothing
 * either way for typical; unknown is an empty track.
 */
export function MakeUpBars({ sections }: { sections: readonly MakeUpSection[] }) {
  return (
    <>
      {sections.map((section) => {
        const half = Math.ceil(section.items.length / 2);
        const columns = [section.items.slice(0, half), section.items.slice(half)];
        return (
          <Fragment key={section.title}>
            <SectionHeader title={section.title} />
            <Pane paddingVertical={6} paddingHorizontal={14} contentStyle={styles.columns}>
              {columns.map((column, c) => (
                <View key={c === 0 ? "left" : "right"} style={styles.column}>
                  {column.map((item) => (
                    <View
                      key={item.label}
                      style={styles.row}
                      accessibilityLabel={`${item.label}: ${words(item.value)}`}
                    >
                      <BodyText
                        size={type.row}
                        color={item.value === null ? colors.faint : colors.label}
                      >
                        {item.label}
                      </BodyText>
                      <MakeUpBar value={item.value} />
                    </View>
                  ))}
                </View>
              ))}
            </Pane>
          </Fragment>
        );
      })}
    </>
  );
}

/** One bar from the centre: right for a strength, left for a weakness. */
export function MakeUpBar({ value }: { value: number | null }) {
  if (value === null) return <View style={styles.track} />;
  const v = Math.max(-1, Math.min(1, value));
  const half = Math.abs(v) * 50;
  const strong = v > 0;
  const colour = strong ? bars.strong : bars.weak;
  return (
    <View style={styles.track}>
      {half >= bars.minHalf ? (
        <LinearGradient
          colors={
            strong
              ? [`${colour}${bars.startAlpha}`, colour]
              : [colour, `${colour}${bars.startAlpha}`]
          }
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[
            styles.fill,
            strong ? { left: "50%" } : { left: `${50 - half}%` },
            { width: `${half}%` },
          ]}
        />
      ) : null}
      <View style={styles.centre} />
    </View>
  );
}

function words(v: number | null): string {
  if (v === null) return "unknown";
  if (v >= 0.6) return "a real strength";
  if (v >= 0.25) return "a strength";
  if (v <= -0.6) return "a real weakness";
  if (v <= -0.25) return "a weakness";
  return "typical";
}

const styles = StyleSheet.create({
  columns: { flexDirection: "row", columnGap: 22 },
  column: { flex: 1 },
  row: { paddingVertical: 5, gap: 6 },
  track: {
    height: bars.height,
    borderRadius: bars.height / 2,
    backgroundColor: lines.track,
    overflow: "hidden",
  },
  fill: { position: "absolute", top: 0, bottom: 0 },
  centre: {
    position: "absolute",
    left: "50%",
    top: 0,
    bottom: 0,
    width: 1,
    marginLeft: -0.5,
    backgroundColor: lines.highlightStrong,
  },
});
