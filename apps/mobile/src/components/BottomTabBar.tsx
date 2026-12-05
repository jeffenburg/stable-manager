import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { Tabs } from "expo-router";
import { type ComponentProps, useEffect, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type TabBadges, tabBadges } from "../lib/tab-badges";
import { useWorldStore } from "../state/world-store";
import { colors, fontFamily, gradients, lines } from "../ui";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const ICON_SIZE = 24;
const TILE_W = 54;
const TILE_H = 40;
const LIP = 4;
/** How far the active tile rises out of the bar. */
const LIFT = 9;

/**
 * The five tabs' icons (DESIGN.md §14): a house for Home, a horse's head for the Yard, a
 * chequered flag for Racing, a folded paper for News, a rosette for the Office.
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

/**
 * Each tab's own colour (4 Dec 2026): amber, turf green, racing red, newsprint cream, rosette
 * gold. `on` lights the active tile's face and fades to `deep` at its foot; `lip` is the
 * edge under it that makes it a button; `dim` colours a resting tile's icon and label.
 */
export const TAB_COLOURS: Record<
  string,
  { on: string; deep: string; lip: string; dim: string; glow: readonly [string, string] }
> = {
  index: {
    on: "#ffb24f",
    deep: "#d9791c",
    lip: "#7a420c",
    dim: "#a0783f",
    glow: ["rgba(255,178,79,0.32)", "rgba(240,138,36,0.08)"],
  },
  yard: {
    on: "#7ddc98",
    deep: "#2f9a57",
    lip: "#175330",
    dim: "#4f9465",
    glow: ["rgba(111,208,140,0.30)", "rgba(40,120,70,0.08)"],
  },
  racing: {
    on: "#ff7a6e",
    deep: "#cf3a3a",
    lip: "#6e1a1d",
    dim: "#a85656",
    glow: ["rgba(255,107,107,0.30)", "rgba(180,50,50,0.08)"],
  },
  news: {
    on: "#f7ead0",
    deep: "#bfa978",
    lip: "#5e5136",
    dim: "#9c9279",
    glow: ["rgba(243,228,194,0.28)", "rgba(200,180,140,0.06)"],
  },
  office: {
    on: "#f6dc72",
    deep: "#c49a22",
    lip: "#634d0f",
    dim: "#a08c45",
    glow: ["rgba(240,211,106,0.32)", "rgba(200,160,40,0.08)"],
  },
};

/** The icon on a lit tile: near-black, stamped into the colour like a game button's glyph. */
const INK_ON = "#1c1408";
const REST_FACE = ["#2a332d", "#151b17"] as const;
const REST_LIP = "#050706";

const SPRING = { damping: 11, stiffness: 220, mass: 0.7 } as const;

/**
 * One tab as a raised tile (DESIGN.md §14, 4 Dec 2026 "gamify them"): a face on a lip, so it
 * reads as a button to press. The active tile lights in its colour and springs up out of the
 * bar; a press squashes the tile into its lip; a count rides on its corner.
 */
function TabTile({
  route,
  label,
  focused,
  badge,
  onPress,
}: {
  route: string;
  label: string;
  focused: boolean;
  badge: number;
  onPress: () => void;
}) {
  const palette = TAB_COLOURS[route] ?? TAB_COLOURS.index;
  const icon = ICONS[route] ?? { on: "circle", off: "circle-outline" };
  const reduced = useReducedMotion();

  const lift = useSharedValue(focused ? 1 : 0);
  const press = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    lift.value = reduced ? (focused ? 1 : 0) : withSpring(focused ? 1 : 0, SPRING);
  }, [focused, reduced, lift]);

  useEffect(() => {
    if (badge <= 0 || reduced) return;
    pop.value = withSequence(withTiming(1.35, { duration: 120 }), withSpring(1, SPRING));
  }, [badge, reduced, pop]);

  const tileStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -LIFT * lift.value + LIP * press.value },
      { scale: 1 + 0.08 * lift.value - 0.04 * press.value },
    ],
  }));
  const lipStyle = useAnimatedStyle(() => ({ paddingBottom: LIP * (1 - press.value) }));
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  const face = focused ? [palette?.on ?? colors.accent, palette?.deep ?? colors.accent] : REST_FACE;
  const iconColour = focused ? INK_ON : (palette?.dim ?? colors.faint);

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={badge > 0 ? `${label}, ${badge}` : label}
      onPress={onPress}
      onPressIn={() => {
        press.value = reduced ? 1 : withTiming(1, { duration: 70 });
      }}
      onPressOut={() => {
        press.value = reduced ? 0 : withSpring(0, SPRING);
      }}
      style={styles.tab}
    >
      <Animated.View style={tileStyle}>
        {focused ? (
          <View
            pointerEvents="none"
            style={[styles.halo, { backgroundColor: palette?.glow[0] ?? "transparent" }]}
          />
        ) : null}
        <Animated.View
          style={[
            styles.lip,
            { backgroundColor: focused ? (palette?.lip ?? REST_LIP) : REST_LIP },
            lipStyle,
          ]}
        >
          <View
            style={[
              styles.face,
              { borderColor: focused ? `${palette?.on ?? colors.accent}` : lines.strip },
            ]}
          >
            <LinearGradient
              colors={[...face] as [string, string]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.gloss, focused ? styles.glossOn : styles.glossRest]} />
            <MaterialCommunityIcons
              name={focused ? icon.on : icon.off}
              size={ICON_SIZE}
              color={iconColour}
            />
          </View>
        </Animated.View>
        {badge > 0 ? (
          <Animated.View style={[styles.badge, badgeStyle]}>
            <Text style={styles.badgeText}>{badge > 9 ? "9+" : badge}</Text>
          </Animated.View>
        ) : null}
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          { color: focused ? (palette?.on ?? colors.accent) : (palette?.dim ?? colors.faint) },
          focused && styles.labelOn,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const NO_BADGES: TabBadges = { index: 0, racing: 0 };

export function BottomTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const badges = useMemo(() => (world ? tabBadges(world) : NO_BADGES), [world]);
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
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
        const badge =
          route.name === "index" ? badges.index : route.name === "racing" ? badges.racing : 0;
        return (
          <TabTile
            key={route.key}
            route={route.name}
            label={label}
            focused={focused}
            badge={badge}
            onPress={() => {
              const event = emitter.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    paddingTop: 10,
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
  tab: { flex: 1, alignItems: "center", gap: 5, minHeight: 60 },
  halo: {
    position: "absolute",
    left: -8,
    right: -8,
    top: -6,
    bottom: -8,
    borderRadius: 22,
  },
  lip: { borderRadius: 14, paddingBottom: LIP },
  face: {
    width: TILE_W,
    height: TILE_H,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  gloss: { position: "absolute", top: 0, left: 0, right: 0, height: TILE_H * 0.45 },
  glossOn: { backgroundColor: "rgba(255,255,255,0.26)" },
  glossRest: { backgroundColor: "rgba(255,255,255,0.05)" },
  badge: {
    position: "absolute",
    top: -7,
    right: -9,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: "#e23b3b",
    borderWidth: 2,
    borderColor: "#0b0e0c",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontFamily: fontFamily.displayHeavy,
    fontSize: 12,
    lineHeight: 14,
    color: "#fff",
    includeFontPadding: false,
  },
  label: {
    fontFamily: fontFamily.display,
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  labelOn: { fontFamily: fontFamily.displayHeavy },
});
