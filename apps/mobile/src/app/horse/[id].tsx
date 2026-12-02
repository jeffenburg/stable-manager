import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { useWorldStore } from "../../state/world-store";
import { BodyText, colors, DisplayText, Pane, Screen, shadow, type } from "../../ui";

/** Horse profile. The full screen is step 6; this proves the route and the back path. */
export default function HorseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const horse = useWorldStore((s) => s.world?.horses.find((h) => h.id === id) ?? null);

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to yard"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <DisplayText
          size={type.horseName}
          weight={800}
          uppercase
          tracking={0.01}
          style={[shadow.text, styles.title]}
        >
          {horse?.name ?? "Unknown horse"}
        </DisplayText>
      </View>
      <Pane padding={14}>
        <BodyText color={colors.textSoft}>The profile is built in step 6.</BodyText>
      </Pane>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  back: {
    width: 44,
    height: 44,
    marginLeft: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { flex: 1 },
});
