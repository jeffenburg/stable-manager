import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Pressable, type PressableProps, StyleSheet, View } from "react-native";
import { DisplayText } from "./Text";
import { colors, gradients, lines, radius, shadow, tapTarget, type } from "./tokens";

type Variant = "primary" | "secondary";

interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  label?: string;
  /** Icon-only buttons pass an icon and an accessibilityLabel instead of a label. */
  icon?: ReactNode;
  variant?: Variant;
  /** Square icon button (38 by default in the mockups, still a 44 tap target). */
  square?: boolean;
  height?: number;
  flex?: boolean;
}

/**
 * Lit-from-above button: gradient fill, outer ring, top highlight, dark
 * bottom lip, drop shadow. Primary is the accent; secondary is glass.
 */
export function Button({
  label,
  icon,
  variant = "primary",
  square = false,
  height = 46,
  flex = false,
  disabled,
  accessibilityLabel,
  ...rest
}: ButtonProps) {
  const g = variant === "primary" ? gradients.accent : gradients.glass;
  const ring = variant === "primary" ? "rgba(255,180,100,0.25)" : "rgba(255,255,255,0.08)";
  const size = square ? 38 : height;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled ?? false }}
      disabled={disabled}
      hitSlop={square ? (tapTarget - size) / 2 : 0}
      {...rest}
      style={({ pressed }) => [
        styles.outer,
        shadow.button,
        {
          height: size,
          width: square ? size : undefined,
          borderRadius: radius.button,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          transform: pressed ? [{ translateY: 1 }] : [],
        },
        flex && styles.flex,
      ]}
    >
      <View style={[styles.inner, { borderRadius: radius.button, borderColor: ring }]}>
        <LinearGradient colors={g.colors} locations={g.locations} style={StyleSheet.absoluteFill} />
        <View
          style={[
            styles.highlight,
            {
              backgroundColor:
                variant === "primary" ? "rgba(255,255,255,0.55)" : lines.highlightStrong,
            },
          ]}
        />
        <View
          style={[
            styles.lip,
            { backgroundColor: variant === "primary" ? "rgba(0,0,0,0.22)" : "rgba(0,0,0,0.3)" },
          ]}
        />
        <View style={[styles.content, square ? null : styles.contentPadded]}>
          {icon}
          {label ? (
            <DisplayText
              size={type.button}
              weight={variant === "primary" ? 800 : 700}
              color={variant === "primary" ? colors.onAccent : colors.text}
              uppercase
              tracking={0.04}
            >
              {label}
            </DisplayText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: { backgroundColor: "rgba(20,24,21,1)" },
  flex: { flex: 1 },
  inner: { flex: 1, overflow: "hidden", borderWidth: 1 },
  highlight: { position: "absolute", top: 0, left: 0, right: 0, height: 1 },
  lip: { position: "absolute", bottom: 0, left: 0, right: 0, height: 3 },
  content: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  contentPadded: { paddingHorizontal: 16 },
});
