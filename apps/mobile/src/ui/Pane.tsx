import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, View, type ViewProps, type ViewStyle } from "react-native";
import { colors, gradients, lines, radius, shadow } from "./tokens";

type PaneVariant = "pane" | "tabStrip" | "header" | "tabBar" | "sheet";

interface PaneProps extends ViewProps {
  variant?: PaneVariant;
  /** Inner padding. Defaults to none so lists can run edge to edge. */
  padding?: number;
  paddingHorizontal?: number;
  paddingVertical?: number;
  /** Accent (or other) left border, as on staff quotes and the course note. */
  leftBorder?: string;
  radiusOverride?: number;
  children?: ReactNode;
  contentStyle?: ViewStyle;
}

/**
 * The glass panel: gradient fill, hairline border, a 1px top highlight and a
 * deep drop shadow. The outer view carries the shadow (Android elevation
 * needs an opaque background), the inner view clips the gradient.
 */
export function Pane({
  variant = "pane",
  padding,
  paddingHorizontal,
  paddingVertical,
  leftBorder,
  radiusOverride,
  children,
  style,
  contentStyle,
  ...rest
}: PaneProps) {
  const r = radiusOverride ?? (variant === "tabStrip" ? radius.strip : radius.pane);
  const g = gradients[variant];
  return (
    <View
      {...rest}
      style={[
        styles.outer,
        variant === "sheet" && styles.solid,
        { borderRadius: r },
        variant === "header" ? shadow.header : shadow.pane,
        style,
      ]}
    >
      <View
        style={[
          styles.inner,
          { borderRadius: r },
          leftBorder ? { borderLeftWidth: 3, borderLeftColor: leftBorder } : null,
        ]}
      >
        <LinearGradient colors={g.colors} locations={g.locations} style={StyleSheet.absoluteFill} />
        <View style={styles.highlight} />
        <View
          style={[
            {
              padding,
              paddingHorizontal: paddingHorizontal ?? padding,
              paddingVertical: paddingVertical ?? padding,
            },
            contentStyle,
          ]}
        >
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { backgroundColor: "rgba(11,14,12,0.96)" },
  solid: { backgroundColor: colors.bg },
  inner: { overflow: "hidden", borderWidth: 1, borderColor: lines.pane },
  highlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: lines.highlight,
  },
});
