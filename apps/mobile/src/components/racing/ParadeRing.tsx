import type { SilksSpec } from "@stable/sim";
import { useEffect } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Caption, colors, DisplayText, Label } from "../../ui";
import { Silks } from "../Silks";

/**
 * The parade ring before a big race (DESIGN.md §14 "Pre-race screen", brief 6.3b §2; built
 * 4 Dec 2026): the field walking round as silks discs on a dark oval for a couple of
 * seconds, ours a little larger, then the pre-race screen. A tap skips it. Only on a big
 * day: a pattern race or a prize of £100,000 or more.
 */

const RING_W = 300;
const RING_H = 150;
const DISC = 24;
const WALK_MS = 2600;
/** How far round the ring the field walks in the time: a third of a lap. */
const WALK_TURNS = 0.34;

export interface ParadeRunner {
  silks: SilksSpec | null;
  number: number;
  ours: boolean;
}

export function ParadeRing({
  visible,
  runners,
  title,
  onDone,
}: {
  visible: boolean;
  runners: readonly ParadeRunner[];
  title: string;
  onDone: () => void;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!visible) return;
    t.value = 0;
    t.value = withTiming(1, { duration: WALK_MS, easing: Easing.inOut(Easing.quad) });
    const timer = setTimeout(onDone, WALK_MS + 250);
    return () => clearTimeout(timer);
  }, [visible, onDone, t]);
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip the parade"
        style={styles.backdrop}
        onPress={onDone}
      >
        <Animated.View entering={FadeIn.duration(300)} style={styles.card}>
          <Label color={colors.accent}>Parade ring</Label>
          <DisplayText size={18} weight={800} uppercase numberOfLines={2} align="center">
            {title}
          </DisplayText>
          <View style={styles.ring}>
            <View style={styles.oval} />
            <View style={styles.ovalInner} />
            {runners.map((r, i) => (
              <Disc key={`${r.number}`} runner={r} index={i} count={runners.length} t={t} />
            ))}
          </View>
          <Caption align="center">
            {runners.length} runners walking round · tap to go to the start
          </Caption>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

function Disc({
  runner,
  index,
  count,
  t,
}: {
  runner: ParadeRunner;
  index: number;
  count: number;
  t: SharedValue<number>;
}) {
  const size = runner.ours ? DISC + 6 : DISC;
  const style = useAnimatedStyle(() => {
    const angle = (index / count + t.value * WALK_TURNS) * Math.PI * 2;
    const x = (RING_W / 2 - 14) * Math.cos(angle);
    const y = (RING_H / 2 - 12) * Math.sin(angle);
    // Discs on the near side of the oval sit in front: a little larger and above the rest.
    const near = (Math.sin(angle) + 1) / 2;
    return {
      transform: [{ translateX: x }, { translateY: y }, { scale: 0.85 + near * 0.3 }],
      zIndex: Math.round(near * 10),
      opacity: 0.75 + near * 0.25,
    };
  });
  return (
    <Animated.View
      style={[
        styles.disc,
        { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 },
        style,
      ]}
    >
      {runner.silks ? (
        <Silks spec={runner.silks} size={size} framed={false} />
      ) : (
        <View style={[styles.blank, { width: size, height: size, borderRadius: size / 2 }]} />
      )}
      <View style={[styles.number, runner.ours && styles.numberOurs]}>
        <DisplayText size={9} weight={800} color="#ffffff" tracking={0}>
          {String(runner.number)}
        </DisplayText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(5,8,6,0.82)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: { alignItems: "center", gap: 10, width: "100%" },
  ring: { width: RING_W, height: RING_H + 30, alignItems: "center", justifyContent: "center" },
  oval: {
    position: "absolute",
    width: RING_W,
    height: RING_H,
    borderRadius: RING_W / 2,
    backgroundColor: "#2c5a2b",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.35)",
  },
  ovalInner: {
    position: "absolute",
    width: RING_W - 70,
    height: RING_H - 60,
    borderRadius: RING_W / 2,
    backgroundColor: "#3b7a37",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  disc: {
    position: "absolute",
    left: "50%",
    top: "50%",
    alignItems: "center",
    justifyContent: "center",
  },
  blank: { backgroundColor: "#777" },
  number: {
    position: "absolute",
    bottom: -4,
    right: -4,
    minWidth: 14,
    height: 14,
    paddingHorizontal: 3,
    borderRadius: 7,
    backgroundColor: "#1c1f1c",
    alignItems: "center",
    justifyContent: "center",
  },
  numberOurs: { backgroundColor: colors.accent },
});
