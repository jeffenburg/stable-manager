import { Link } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { API_URL } from "../config";
import { usePrefsStore } from "../state/prefs-store";
import { useWorldStore } from "../state/world-store";

interface HealthResult {
  at: string;
  ok: boolean;
  detail: string;
  ms: number;
}

/**
 * Hidden developer screen (a route for now; linked from Office later).
 * Seed input and Regenerate, generation timing, and API health.
 */
export default function DevScreen() {
  const insets = useSafeAreaInsets();
  const status = useWorldStore((s) => s.status);
  const seed = useWorldStore((s) => s.seed);
  const generationMs = useWorldStore((s) => s.generationMs);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  const world = useWorldStore((s) => s.world);
  const loadWorld = useWorldStore((s) => s.loadWorld);

  const showRanges = usePrefsStore((s) => s.showRanges);
  const setShowRanges = usePrefsStore((s) => s.setShowRanges);
  const [seedInput, setSeedInput] = useState(seed);
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [checking, setChecking] = useState(false);

  const checkHealth = useCallback(async () => {
    setChecking(true);
    const t0 = performance.now();
    try {
      const res = await fetch(`${API_URL}/api/health`);
      const text = await res.text();
      setHealth({
        at: new Date().toLocaleTimeString(),
        ok: res.ok,
        detail: `${res.status} ${text.slice(0, 160)}`,
        ms: Math.round(performance.now() - t0),
      });
    } catch (e) {
      setHealth({
        at: new Date().toLocaleTimeString(),
        ok: false,
        detail: e instanceof Error ? e.message : String(e),
        ms: Math.round(performance.now() - t0),
      });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }}
    >
      <Link href="/(tabs)/office" style={styles.back}>
        <Text style={styles.backLabel}>‹ Back</Text>
      </Link>
      <Text style={styles.title}>DEV</Text>

      <Text style={styles.section}>World</Text>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Seed"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setSeedInput}
          placeholder="seed"
          placeholderTextColor="#8d857b"
          style={styles.input}
          value={seedInput}
        />
        <Pressable
          accessibilityRole="button"
          disabled={status === "loading" || seedInput.trim().length === 0}
          onPress={() => loadWorld(seedInput)}
          style={({ pressed }) => [
            styles.button,
            (pressed || status === "loading") && styles.buttonPressed,
          ]}
        >
          <Text style={styles.buttonLabel}>{status === "loading" ? "Working…" : "Regenerate"}</Text>
        </Pressable>
      </View>
      <Text style={styles.body}>
        Seed "{seed}" · generated in {generationMs ?? "?"} ms on this device
      </Text>
      <Text style={styles.body}>
        {world?.horses.length ?? 0} horses · {world?.people.length ?? 0} people ·{" "}
        {world?.fixtures.length ?? 0} fixtures · {world?.races.length ?? 0} races
      </Text>
      <Text style={styles.body}>Player stable: {playerStableId ?? "—"}</Text>
      <Text style={styles.body}>Date: {world?.current_date ?? "—"}</Text>

      <Text style={styles.section}>Display</Text>
      <View style={styles.row}>
        <Text style={[styles.body, { flex: 1 }]}>Show ± ranges beside perceived attributes</Text>
        <Switch
          accessibilityLabel="Show attribute ranges"
          onValueChange={setShowRanges}
          thumbColor={showRanges ? "#f08a24" : "#8d857b"}
          trackColor={{ false: "rgba(255,255,255,0.15)", true: "rgba(240,138,36,0.4)" }}
          value={showRanges}
        />
      </View>

      <Text style={styles.section}>Design system</Text>
      <Link href="/ui" style={styles.back}>
        <Text style={styles.backLabel}>Open the UI gallery ›</Text>
      </Link>

      <Text style={styles.section}>API</Text>
      <Text style={styles.mono}>{API_URL}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={checking}
          onPress={() => void checkHealth()}
          style={({ pressed }) => [styles.button, (pressed || checking) && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>{checking ? "Checking…" : "Check health"}</Text>
        </Pressable>
      </View>
      {health ? (
        <Text style={[styles.mono, { color: health.ok ? "#4fc98a" : "#e05a4f" }]}>
          {health.at} · {health.ms} ms · {health.detail}
        </Text>
      ) : (
        <Text style={styles.body}>Not checked yet.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0d110e", paddingHorizontal: 20 },
  back: { paddingVertical: 10, alignSelf: "flex-start" },
  backLabel: { color: "#f08a24", fontSize: 16 },
  title: { color: "#f3ede6", fontSize: 32, fontWeight: "800", marginBottom: 8 },
  section: {
    color: "#b8b0a6",
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginTop: 24,
    marginBottom: 8,
  },
  row: { flexDirection: "row", gap: 10, alignItems: "center", marginBottom: 10 },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(255,255,255,0.06)",
    color: "#f3ede6",
    paddingHorizontal: 12,
    fontSize: 16,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: "#f08a24",
    justifyContent: "center",
  },
  buttonPressed: { opacity: 0.6 },
  buttonLabel: { color: "#12100e", fontWeight: "800", fontSize: 15 },
  body: { color: "#e4ddd3", fontSize: 14, lineHeight: 21 },
  mono: { color: "#d8d2c8", fontSize: 12, fontFamily: "monospace", lineHeight: 18 },
});
