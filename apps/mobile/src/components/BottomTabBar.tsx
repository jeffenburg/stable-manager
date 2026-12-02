import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, gradients, Label, lines } from "../ui";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const ICON_SIZE = 22;

/** Line icons for the five tabs (DESIGN.md §14). */
function TabIcon({ route, color }: { route: string; color: string }) {
  switch (route) {
    case "index":
      return <Ionicons name="home-outline" size={ICON_SIZE} color={color} />;
    case "yard":
      return <MaterialCommunityIcons name="barn" size={ICON_SIZE} color={color} />;
    case "racing":
      return <Ionicons name="list-outline" size={ICON_SIZE} color={color} />;
    case "market":
      return <Ionicons name="basket-outline" size={ICON_SIZE} color={color} />;
    default:
      return <Ionicons name="document-text-outline" size={ICON_SIZE} color={color} />;
  }
}

/** Home · Yard · Racing · Market · Office. Active in the accent, the rest faint. */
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
        const color = focused ? colors.accent : colors.faint;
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
            <TabIcon route={route.name} color={color} />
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
  tab: { flex: 1, alignItems: "center", gap: 3, paddingVertical: 4, minHeight: 44 },
  label: { textTransform: "none", letterSpacing: 0 },
});
