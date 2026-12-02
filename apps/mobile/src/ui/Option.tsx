import { LinearGradient } from "expo-linear-gradient";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { DisplayText } from "./Text";
import { colors, gradients, lines } from "./tokens";

/**
 * Form controls from the design notes ("Form controls (new career)"): the
 * option pill (`.opt`) and the colour swatch (`.sw`). Both are memoised so a
 * row of twenty re-renders only the two that changed.
 */

export const OptionPill = memo(function OptionPill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.opt, selected && styles.optOn]}
    >
      {selected ? (
        <LinearGradient
          colors={gradients.accent.colors}
          locations={gradients.accent.locations}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <DisplayText
        size={14}
        weight={700}
        uppercase
        tracking={0.05}
        color={selected ? colors.onAccent : colors.label}
      >
        {label}
      </DisplayText>
    </Pressable>
  );
});

export const Swatch = memo(function Swatch({
  hex,
  name,
  selected,
  onPress,
}: {
  hex: string;
  name: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={4}
      style={[styles.swRing, selected && styles.swRingOn]}
    >
      <View style={[styles.sw, { backgroundColor: hex }, selected && styles.swOn]}>
        <View style={styles.swHighlight} />
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  opt: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: lines.header,
    backgroundColor: "rgba(0,0,0,0.3)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  optOn: { borderColor: colors.accent },
  swRing: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  swRingOn: { borderColor: colors.accent },
  sw: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.15)",
    overflow: "hidden",
  },
  swOn: { borderColor: colors.text },
  swHighlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.4)",
  },
});
