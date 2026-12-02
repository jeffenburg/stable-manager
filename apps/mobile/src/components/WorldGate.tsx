import { type ReactNode, useEffect } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { DEFAULT_SEED } from "../config";
import { useWorldStore } from "../state/world-store";

/**
 * Renders its children once a world exists. On first mount it kicks off
 * generation of the default seed. A regeneration from the dev screen keeps
 * the current world on screen until the new one is ready, so navigation
 * state survives.
 */
export function WorldGate({ children }: { children: ReactNode }) {
  const status = useWorldStore((s) => s.status);
  const world = useWorldStore((s) => s.world);
  const error = useWorldStore((s) => s.error);
  const loadWorld = useWorldStore((s) => s.loadWorld);

  useEffect(() => {
    if (status === "idle") loadWorld(DEFAULT_SEED);
  }, [status, loadWorld]);

  if (world) return <>{children}</>;

  return (
    <View style={styles.screen}>
      {status === "error" ? (
        <>
          <Text style={styles.title}>World generation failed</Text>
          <Text style={styles.body}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => loadWorld(DEFAULT_SEED)}
            style={styles.button}
          >
            <Text style={styles.buttonLabel}>Try again</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color="#f08a24" size="large" />
          <Text style={styles.title}>Generating the world</Text>
          <Text style={styles.body}>1,500 horses, 40 stables, a season of racing.</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#0d110e",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 12,
  },
  title: { color: "#f3ede6", fontSize: 20, fontWeight: "700", marginTop: 8 },
  body: { color: "#b8b0a6", fontSize: 14, textAlign: "center" },
  button: {
    marginTop: 12,
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: "#f08a24",
    justifyContent: "center",
  },
  buttonLabel: { color: "#12100e", fontWeight: "800", fontSize: 16 },
});
