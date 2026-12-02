import { names } from "@stable/content";
import { createRng, loadTracks } from "@stable/sim";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Hello screen for step 1. It imports from both workspace packages so a
 * render on the phone proves Metro resolves TypeScript source and JSON
 * through the hoisted monorepo. Replaced by the tabs in step 4.
 */
export default function Hello() {
  const insets = useSafeAreaInsets();
  const tracks = loadTracks();
  const rng = createRng("hello");
  const sample = Array.from({ length: 3 }, () => rng.pick(names.horseSingle)).join(" · ");

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom }]}>
      <Text style={styles.title}>STABLE MANAGER</Text>
      <Text style={styles.body}>Expo Router is running.</Text>
      <Text style={styles.body}>
        @stable/sim: {tracks.length} tracks loaded, first is {tracks[0]?.name ?? "none"}.
      </Text>
      <Text style={styles.body}>
        @stable/content: {names.horseSingle.length} single-word names.
      </Text>
      <Text style={styles.caption}>Seeded draw: {sample}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0d110e", paddingHorizontal: 24, gap: 12 },
  title: { color: "#f3ede6", fontSize: 32, fontWeight: "800", letterSpacing: 0.5 },
  body: { color: "#e4ddd3", fontSize: 15, lineHeight: 22 },
  caption: { color: "#f08a24", fontSize: 13, marginTop: 8 },
});
