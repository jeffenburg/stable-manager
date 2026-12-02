import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { selectPlayerHorses, selectPlayerStable, useWorldStore } from "../state/world-store";

/**
 * Step 2 placeholder: proves the world is in memory and names the player's
 * stable. Replaced by the tab navigator in step 4.
 */
export default function Index() {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const seed = useWorldStore((s) => s.seed);
  const generationMs = useWorldStore((s) => s.generationMs);
  const stable = useWorldStore(selectPlayerStable);
  const horses = useWorldStore(selectPlayerHorses);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom }]}>
      <Text style={styles.title}>STABLE MANAGER</Text>
      <Text style={styles.body}>
        World from seed "{seed}": {world?.horses.length ?? 0} horses, {world?.stables.length ?? 0}{" "}
        stables, {world?.races.length ?? 0} races. Date {world?.current_date}.
      </Text>
      <Text style={styles.body}>
        Your stable: {stable?.name ?? "—"} ({horses.length} horses, {stable?.box_count ?? 0} boxes).
      </Text>
      <Text style={styles.caption}>Generated on this device in {generationMs ?? "?"} ms.</Text>
      <Link href="/dev" style={styles.link}>
        <Text style={styles.linkLabel}>Open dev screen</Text>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0d110e", paddingHorizontal: 24, gap: 12 },
  title: { color: "#f3ede6", fontSize: 32, fontWeight: "800", letterSpacing: 0.5 },
  body: { color: "#e4ddd3", fontSize: 15, lineHeight: 22 },
  caption: { color: "#f08a24", fontSize: 13 },
  link: { marginTop: 16, paddingVertical: 12, alignSelf: "flex-start" },
  linkLabel: { color: "#f08a24", fontSize: 16, fontWeight: "700" },
});
