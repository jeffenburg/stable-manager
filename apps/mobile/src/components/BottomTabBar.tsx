import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, gradients, Label, lines } from "../ui";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const ICON_SIZE = 24;

/**
 * The five tabs' icons (DESIGN.md §14; redrawn 4 Dec 2026, when the line icons read as a
 * spreadsheet): a horse's head for the Yard, a chequered flag for Racing, a folded paper for
 * News, a rosette for the Office's standings and money, a house for Home. The active one is
 * filled and sits on a warm glow; the rest are outlines.
 */
const ICONS: Record<
  string,
  {
    on: ComponentProps<typeof MaterialCommunityIcons>["name"];
    off: ComponentProps<typeof MaterialCommunityIcons>["name"];
  }
> = {
  index: { on: "home-variant", off: "home-variant-outline" },
  yard: { on: "horse-variant", off: "horse-variant" },
  racing: { on: "flag-checkered", off: "flag-outline" },
  news: { on: "newspaper-variant", off: "newspaper-variant-outline" },
  office: { on: "seal-variant", off: "seal" },
};

/** Each tab's own colour (4 Dec 2026, "something a bit more jazzy"): amber, turf green, racing red, newsprint cream, rosette gold. */
export const TAB_COLOURS: Record<
  string,
  { on: string; dim: string; glow: readonly [string, string] }
> = {
  index: {
    on: "#ffb24f",
    dim: "#8a6a3c",
    glow: ["rgba(255,178,79,0.32)", "rgba(240,138,36,0.08)"],
  },
  yard: { on: "#6fd08c", dim: "#3f7a50", glow: ["rgba(111,208,140,0.30)", "rgba(40,120,70,0.08)"] },
  racing: {
    on: "#ff6b6b",
    dim: "#8a4646",
    glow: ["rgba(255,107,107,0.30)", "rgba(180,50,50,0.08)"],
  },
  news: {
    on: "#f3e4c2",
    dim: "#8c846f",
    glow: ["rgba(243,228,194,0.28)", "rgba(200,180,140,0.06)"],
  },
  office: {
    on: "#f0d36a",
    dim: "#8a7a3a",
    glow: ["rgba(240,211,106,0.32)", "rgba(200,160,40,0.08)"],
  },
};

function TabIcon({ route, color, focused }: { route: string; color: string; focused: boolean }) {
  const icon = ICONS[route] ?? { on: "circle", off: "circle-outline" };
  return (
    <View
      style={[
        styles.iconWrap,
        focused && styles.iconWrapOn,
        focused && { borderColor: `${color}66` },
      ]}
    >
      {focused ? (
        <LinearGradient
          colors={[...(TAB_COLOURS[route]?.glow ?? TAB_COLOURS.index?.glow ?? ["#000", "#000"])]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <MaterialCommunityIcons
        name={focused ? icon.on : icon.off}
        size={focused ? ICON_SIZE + 2 : ICON_SIZE}
        color={color}
        style={focused ? [styles.iconOn, { textShadowColor: `${color}99` }] : undefined}
      />
    </View>
  );
}

export function BottomTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      <LinearGradient
        colors={gradients.tabBar.colors}
        locations={gradients.tabBar.locations}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.highlight} />
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const options = descriptors[route.key]?.options;
        const label = typeof options?.title === "string" ? options.title : route.name;
        const palette = TAB_COLOURS[route.name] ?? TAB_COLOURS.index;
        const color = focused ? (palette?.on ?? colors.accent) : (palette?.dim ?? colors.faint);
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={() => {
              const event = emitter.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}
            style={styles.tab}
          >
            <TabIcon route={route.name} color={color} focused={focused} />
            <Label color={color} style={styles.label}>
              {label}
            </Label>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    paddingTop: 8,
    paddingHorizontal: 6,
    borderTopWidth: 1,
    borderTopColor: lines.strip,
    backgroundColor: "rgba(9,12,10,0.99)",
  },
  highlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: lines.header,
  },
  tab: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 2, minHeight: 48 },
  iconWrap: {
    width: 44,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  iconWrapOn: { borderWidth: 1 },
  iconOn: {
    textShadowColor: "rgba(255,169,76,0.55)",
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 0 },
  },
  label: { textTransform: "none", letterSpacing: 0 },
});
