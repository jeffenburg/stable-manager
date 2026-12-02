import { LATERAL_SLOTS, logCell, orderAt, type RaceLog } from "@stable/sim";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { colors, Label, lines } from "../../ui";

interface PositionStripProps {
  log: RaceLog;
  /** Segment index to draw. */
  segment: number;
  /** Runner indexes that are ours, drawn in the accent. */
  ours: ReadonlySet<number>;
}

const PAD = 12;
const HEIGHT = 112;
const DOT = 6;

/**
 * The 16-dot position strip from the mockup: the course runs left to right,
 * the stands' side is at the top, furlong markers behind, the post in the
 * accent. One dot per runner at its furlongs covered and lateral slot.
 */
export function PositionStrip({ log, segment, ours }: PositionStripProps) {
  const [width, setWidth] = useState(0);
  const d = log.distance_f;
  const inner = Math.max(0, width - 2 * PAD);
  const x = (furlongs: number) => PAD + (furlongs / d) * inner;
  const y = (slot: number) => 10 + (slot / (LATERAL_SLOTS - 1)) * (HEIGHT - 20);
  const order = orderAt(log, segment);
  const rankOf = new Map(order.map((o) => [o.runner, o.rank]));

  // Labels: start, the whole furlongs left down to one, and the post.
  const marks: Array<{ f: number; label: string }> = [{ f: 0, label: "Start" }];
  for (let left = Math.floor(d - 1e-9) - 1; left >= 1; left--) {
    if (d - left > 0) marks.push({ f: d - left, label: `${left}f` });
  }
  marks.push({ f: d, label: "Post" });
  const shownMarks = marks.filter((m, i) => i === 0 || i === marks.length - 1 || d - m.f <= 5);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.labels}>
        {shownMarks.map((m) => (
          <Label
            key={m.label}
            color={m.label === "Post" ? colors.accent : colors.muted}
            style={[styles.label, { left: Math.max(0, x(m.f) - 16) }]}
          >
            {m.label}
          </Label>
        ))}
      </View>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          {marks.map((m) => (
            <Line
              key={m.label}
              x1={x(m.f)}
              x2={x(m.f)}
              y1={6}
              y2={HEIGHT - 6}
              stroke={m.label === "Post" ? colors.accent : lines.strip}
              strokeWidth={m.label === "Post" ? 2 : 1}
            />
          ))}
          {log.runners.map((_, i) => {
            const pos = logCell(log, "position", i, segment);
            const slot = logCell(log, "slot", i, segment);
            const rank = rankOf.get(i) ?? 0;
            const mine = ours.has(i);
            const fill = mine
              ? colors.accent
              : rank < 4
                ? colors.label
                : rank < 8
                  ? colors.faint
                  : "#5e5852";
            return (
              <Circle
                key={log.runners[i]}
                cx={x(pos)}
                cy={y(slot)}
                r={mine ? DOT + 1 : DOT}
                fill={fill}
                stroke={mine ? colors.bg : "none"}
                strokeWidth={mine ? 2 : 0}
              />
            );
          })}
        </Svg>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  labels: { height: 16, position: "relative" },
  label: { position: "absolute", top: 0, width: 36, textAlign: "center" },
});
