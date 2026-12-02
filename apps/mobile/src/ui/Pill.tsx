import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { DisplayText } from "./Text";
import { colors, gradients, radius, type } from "./tokens";

type PillVariant = "accent" | "glass" | "dark";

/** Small uppercase badge: type, status, next run. */
export function Pill({
  label,
  variant = "glass",
  color: solid,
}: {
  label: string;
  variant?: PillVariant;
  /** A solid colour instead of a gradient variant (type-code pills). */
  color?: string;
}) {
  const g = gradients[variant];
  const color = solid
    ? "#ffffff"
    : variant === "accent"
      ? colors.onAccent
      : variant === "glass"
        ? colors.text
        : colors.textSoft;
  return (
    <View style={[styles.pill, solid ? { backgroundColor: solid } : null]}>
      {solid ? null : (
        <LinearGradient colors={g.colors} locations={g.locations} style={StyleSheet.absoluteFill} />
      )}
      <View
        style={[
          styles.highlight,
          {
            backgroundColor:
              variant === "accent"
                ? "rgba(255,255,255,0.35)"
                : variant === "glass"
                  ? "rgba(255,255,255,0.18)"
                  : "rgba(255,255,255,0.10)",
          },
        ]}
      />
      <DisplayText size={type.pill} weight={700} uppercase tracking={0.06} color={color}>
        {label}
      </DisplayText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: radius.badge,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: "hidden",
    alignSelf: "flex-start",
  },
  highlight: { position: "absolute", top: 0, left: 0, right: 0, height: 1 },
});
