import { Ionicons } from "@expo/vector-icons";
import { GALLOP, gallopLots } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  Pane,
  Screen,
  shadow,
  tapTarget,
  type,
} from "../../ui";

/**
 * View gallops (DESIGN.md §6 "Watching your horses on the gallops"; reworked 5 Dec 2026): this
 * morning's work as it went, two or three to a lot by the level of their work. Watch a lot
 * and the work rider's verdict follows.
 */
export default function GallopsScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const watchGallop = useWorldStore((s) => s.watchGallop);
  const lots = useMemo(() => (world ? gallopLots(world) : []), [world]);
  if (!world) return null;
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/yard"));
  const name = (id: string) => world.horses.find((h) => h.id === id)?.name ?? "—";

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={close}
          hitSlop={8}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.flex}>
          <DisplayText
            size={13}
            weight={700}
            uppercase
            tracking={0.12}
            color={colors.accent}
            style={shadow.text}
          >
            First lot · this morning's work
          </DisplayText>
          <DisplayText size={type.screenTitle} weight={800} uppercase style={shadow.text}>
            The gallops
          </DisplayText>
        </View>
      </View>

      {lots.length === 0 ? (
        <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
          <BodyText>Nothing to watch this morning.</BodyText>
          <Caption>
            When two or more of ours do Work or Strong work on the same morning, they go up the
            gallop together and you can watch them here: Work as a half-speed, Strong work as a
            gallop.
          </Caption>
        </Pane>
      ) : (
        lots.map((lot) => (
          <Pane key={lot.id} paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
            <Label>
              {GALLOP.pace[lot.pace].label} · {lot.trip} furlongs
            </Label>
            <BodyText weight={700}>{lot.horse_ids.map(name).join(", ")}</BodyText>
            {lot.watched ? (
              <Caption>Watched. The work rider's verdict is in the inbox.</Caption>
            ) : (
              <Button
                label="Watch them work"
                height={44}
                icon={<Ionicons name="eye-outline" size={18} color={colors.onAccent} />}
                onPress={() => {
                  if (watchGallop(lot.id)) router.push("/gallops/watch");
                  else showToast("Can't watch that lot", "It has gone or been watched");
                }}
              />
            )}
          </Pane>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 4 },
  back: {
    width: tapTarget,
    height: tapTarget,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -12,
  },
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: 6 },
});
