import { Link, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { API_URL, DEFAULT_SEED } from "../config";
import { previewRace, previewSeed } from "../lib/preview-race";
import { DEFAULT_SILKS } from "../lib/silks-picker";
import { usePrefsStore } from "../state/prefs-store";
import { usePreviewStore } from "../state/preview-store";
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
  const router = useRouter();
  const setPreview = usePreviewStore((s) => s.setPreview);
  const status = useWorldStore((s) => s.status);
  const seed = useWorldStore((s) => s.seed);
  const generationMs = useWorldStore((s) => s.generationMs);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  const world = useWorldStore((s) => s.world);
  const careerId = useWorldStore((s) => s.careerId);
  const deleteAllCareers = useWorldStore((s) => s.deleteAllCareers);
  const devAddYearling = useWorldStore((s) => s.devAddYearling);
  const devMakeCrop = useWorldStore((s) => s.devMakeCrop);
  const devSeasonReview = useWorldStore((s) => s.devSeasonReview);
  const [yearlingNote, setYearlingNote] = useState<string | null>(null);
  // Opened from the front door (no career, no navigator): Back closes it and the
  // screens that need the navigator are hidden.
  const fromFrontDoor = useWorldStore((s) => s.devOpen && s.world === null);
  const setDevOpen = useWorldStore((s) => s.setDevOpen);
  const loadMs = useWorldStore((s) => s.loadMs);
  const lastSave = useWorldStore((s) => s.lastSave);
  const saveError = useWorldStore((s) => s.saveError);
  const newCareer = useWorldStore((s) => s.newCareer);
  const saveNow = useWorldStore((s) => s.saveNow);

  const showRanges = usePrefsStore((s) => s.showRanges);
  const setShowRanges = usePrefsStore((s) => s.setShowRanges);
  const showEnergy = usePrefsStore((s) => s.showEnergy);
  const showSprites = usePrefsStore((s) => s.showSprites);
  const setShowSprites = usePrefsStore((s) => s.setShowSprites);
  const setShowEnergy = usePrefsStore((s) => s.setShowEnergy);
  const [seedInput, setSeedInput] = useState(seed || DEFAULT_SEED);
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
      {fromFrontDoor ? (
        <Pressable accessibilityRole="button" onPress={() => setDevOpen(false)} style={styles.back}>
          <Text style={styles.backLabel}>‹ Back</Text>
        </Pressable>
      ) : (
        <Link href="/(tabs)/office" style={styles.back}>
          <Text style={styles.backLabel}>‹ Back</Text>
        </Link>
      )}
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
          onPress={() =>
            void newCareer({
              name: "",
              stable_name: "",
              region: "newmarket",
              silks: DEFAULT_SILKS,
              seed: seedInput,
            })
          }
          style={({ pressed }) => [
            styles.button,
            (pressed || status === "loading") && styles.buttonPressed,
          ]}
        >
          <Text style={styles.buttonLabel}>
            {status === "loading" ? "Working…" : "New career from this seed"}
          </Text>
        </Pressable>
      </View>
      <Text style={styles.body}>
        Seed "{seed}" ·{" "}
        {generationMs !== null
          ? `generated in ${generationMs} ms on this device`
          : `opened from the save in ${loadMs ?? "?"} ms`}
      </Text>
      <Text style={styles.body}>
        {world?.horses.length ?? 0} horses · {world?.people.length ?? 0} people ·{" "}
        {world?.fixtures.length ?? 0} fixtures · {world?.races.length ?? 0} races
      </Text>
      <Text style={styles.body}>Player stable: {playerStableId ?? "—"}</Text>
      <Text style={styles.body}>Date: {world?.current_date ?? "—"}</Text>

      <Text style={styles.section}>Save</Text>
      <Text style={styles.body}>Career: {careerId ?? "—"}</Text>
      <Text style={styles.body}>
        {lastSave
          ? `Last save: ${Math.round(lastSave.bytes / 1024).toLocaleString()} KB` +
            ` and ${lastSave.logs} new race logs in ${lastSave.ms} ms at ${lastSave.at.slice(11, 19)} UTC`
          : "Not saved yet this session."}
      </Text>
      {saveError ? <Text style={[styles.body, { color: "#e05a4f" }]}>{saveError}</Text> : null}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={!careerId}
          onPress={() => void saveNow()}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>Save now</Text>
        </Pressable>
      </View>

      <Text style={styles.section}>Race view</Text>
      <Text style={styles.body}>
        A random scheduled race on a synthetic field, straight into the live view, to judge the
        look. Nothing is written to the world.
      </Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={!world}
          onPress={() => {
            if (!world) return;
            const preview = previewRace(world, previewSeed());
            if (!preview) return;
            setPreview(preview);
            router.push({
              pathname: "/race/live/[id]",
              params: { id: preview.raceId, mode: "preview" },
            });
          }}
          style={({ pressed }) => [styles.button, (pressed || !world) && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>Random race</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={!world}
          onPress={() => {
            if (!world) return;
            // A Group 1 on a synthetic field with one runner as ours, straight into the big-day scene.
            const preview = previewRace(world, previewSeed(), "group1", true);
            if (!preview) return;
            setPreview(preview);
            router.push({
              pathname: "/race/live/[id]",
              params: { id: preview.raceId, mode: "preview" },
            });
          }}
          style={({ pressed }) => [styles.button, (pressed || !world) && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>Group 1 test run (with our runner)</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={!world}
          onPress={() => {
            if (!world) return;
            // Twenty round the Roodee over five furlongs: the draw and the wide-in-running cost on show.
            const preview = previewRace(world, previewSeed(), "any", true, {
              track: "Chester",
              distance_f: 5,
              size: 20,
            });
            if (!preview) return;
            setPreview(preview);
            router.push({
              pathname: "/race/live/[id]",
              params: { id: preview.raceId, mode: "preview" },
            });
          }}
          style={({ pressed }) => [styles.button, (pressed || !world) && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>Chester 5f, 20 runners (with our runner)</Text>
        </Pressable>
      </View>

      <Text style={styles.section}>Yearlings</Text>
      <Text style={styles.body}>
        Puts one unnamed yearling of the coming crop in our yard now, to try naming it from its page
        (Yard).
      </Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={!world}
          onPress={() => {
            const name = devAddYearling();
            setYearlingNote(name ? `Added: ${name}` : "No yearling added (no career open?)");
          }}
          style={({ pressed }) => [styles.button, (pressed || !world) && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>Add an unnamed yearling</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={!world}
          onPress={() => {
            const n = devMakeCrop();
            setYearlingNote(
              n > 0
                ? `This year's crop is made: ${n} yearlings. The catalogue is open (Home from 15 Sep, or below).`
                : "This year's crop is already made.",
            );
          }}
          style={({ pressed }) => [styles.button, (pressed || !world) && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>Make this year's crop and catalogue now</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={!world}
          onPress={() => router.push("/sale")}
          style={({ pressed }) => [styles.button, (pressed || !world) && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>Open the sale catalogue</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={!world}
          onPress={() => {
            const year = devSeasonReview();
            if (year !== null) router.push(`/review/${year}`);
          }}
          style={({ pressed }) => [styles.button, (pressed || !world) && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>This season's review now</Text>
        </Pressable>
      </View>
      {yearlingNote ? <Text style={styles.body}>{yearlingNote}</Text> : null}

      <Text style={styles.section}>Saves</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            Alert.alert(
              "Delete all saves?",
              "Every career on this phone goes, the open one too. This cannot be undone.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete all",
                  style: "destructive",
                  onPress: () => {
                    void deleteAllCareers().then(() => {
                      if (fromFrontDoor) setDevOpen(false);
                      else router.replace("/");
                    });
                  },
                },
              ],
            )
          }
          style={({ pressed }) => [styles.button, styles.danger, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonLabel}>Delete all saves</Text>
        </Pressable>
      </View>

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
      <View style={styles.row}>
        <Text style={[styles.body, { flex: 1 }]}>
          Energy bars in the running order under the race view (experiment)
        </Text>
        <Switch
          accessibilityLabel="Show energy bars in the running order"
          onValueChange={setShowEnergy}
          thumbColor={showEnergy ? "#f08a24" : "#8d857b"}
          trackColor={{ false: "rgba(255,255,255,0.15)", true: "rgba(240,138,36,0.4)" }}
          value={showEnergy}
        />
      </View>
      <View style={styles.row}>
        <Text style={[styles.body, { flex: 1 }]}>
          Runner sprites in the race view (off shows the numbered discs)
        </Text>
        <Switch
          accessibilityLabel="Show runner sprites in the race view"
          onValueChange={setShowSprites}
          thumbColor={showSprites ? "#f08a24" : "#8d857b"}
          trackColor={{ false: "rgba(255,255,255,0.15)", true: "rgba(240,138,36,0.4)" }}
          value={showSprites}
        />
      </View>

      <Text style={styles.section}>Design system</Text>
      {fromFrontDoor ? (
        <Text style={styles.body}>Open a career to reach the sprite lab and the UI gallery.</Text>
      ) : (
        <>
          <Link href="/sprite-lab" style={styles.back}>
            <Text style={styles.backLabel}>Open the sprite lab ›</Text>
          </Link>
          <Link href="/ui" style={styles.back}>
            <Text style={styles.backLabel}>Open the UI gallery ›</Text>
          </Link>
        </>
      )}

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
  // Rows wrap, so a run of buttons never pushes one off the screen (4 Dec 2026).
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 10 },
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
  danger: { backgroundColor: "#c0392b" },
  buttonLabel: { color: "#12100e", fontWeight: "800", fontSize: 15 },
  body: { color: "#e4ddd3", fontSize: 14, lineHeight: 21 },
  mono: { color: "#d8d2c8", fontSize: 12, fontFamily: "monospace", lineHeight: 18 },
});
