import { SILKS_COLOURS, type SilksSpec } from "@stable/sim";
import { Link } from "expo-router";
import { useEffect, useState } from "react";
import { type LayoutChangeEvent, Pressable, StyleSheet, Switch, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { RunnerSprite } from "../components/racing/RunnerSprite";
import { COATS, type Coat, poseAt } from "../lib/gallop";
import { useWorldStore } from "../state/world-store";
import { BodyText, Button, Caption, colors, Label, OptionPill, Pane, Screen, space } from "../ui";

/** A racing stride at full speed is about 0.44 s (replay.ts VIEW.strideLengthF). */
const STRIDE_MS = 440;
/** The eight key poses, as marks along the stride bar. */
const TICKS = [0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5];

const PRESET_SILKS: Array<{ label: string; spec: SilksSpec }> = [
  {
    label: "Royal blue / white",
    spec: {
      body: "sash",
      body_colour: "royal blue",
      body_colour_2: "white",
      sleeves: "plain",
      sleeve_colour: "royal blue",
      cap: "plain",
      cap_colour: "white",
    },
  },
  {
    label: "Emerald / yellow",
    spec: {
      body: "hoops",
      body_colour: "emerald green",
      body_colour_2: "yellow",
      sleeves: "plain",
      sleeve_colour: "yellow",
      cap: "plain",
      cap_colour: "emerald green",
    },
  },
  {
    label: "Maroon / grey",
    spec: {
      body: "plain",
      body_colour: "maroon",
      body_colour_2: "grey",
      sleeves: "plain",
      sleeve_colour: "grey",
      cap: "plain",
      cap_colour: "maroon",
    },
  },
  {
    label: "Black / orange",
    spec: {
      body: "star",
      body_colour: "black",
      body_colour_2: "orange",
      sleeves: "plain",
      sleeve_colour: "orange",
      cap: "plain",
      cap_colour: "black",
    },
  },
];

/**
 * Sprite lab (dev; DESIGN.md §8 "Third pass"): one procedural runner, large, on a plain
 * ground, with the stride under the thumb and the coat, silks and effort states to hand,
 * so the drawing can be judged before it goes into a race.
 */
export default function SpriteLabScreen() {
  const playerSilks = useWorldStore((s) => s.world?.player?.silks ?? null);
  const [playing, setPlaying] = useState(true);
  const [tempo, setTempo] = useState(1);
  const [labour, setLabour] = useState(false);
  const [pushed, setPushed] = useState(false);
  const [coat, setCoat] = useState<Coat>("bay");
  const [silksIndex, setSilksIndex] = useState(0);
  const [scale, setScale] = useState(5);
  const [ours, setOurs] = useState(true);
  const [barWidth, setBarWidth] = useState(1);

  const phase = useSharedValue(0);
  const labourV = useSharedValue(0);
  const pushedV = useSharedValue(0);
  const pose = useDerivedValue(() => poseAt(phase.value, labourV.value, pushedV.value));

  useEffect(() => {
    labourV.value = withTiming(labour ? 1 : 0, { duration: 300 });
  }, [labour, labourV]);
  useEffect(() => {
    pushedV.value = withTiming(pushed ? 1 : 0, { duration: 300 });
  }, [pushed, pushedV]);
  useEffect(() => {
    if (!playing) {
      cancelAnimation(phase);
      return;
    }
    phase.value = phase.value % 1;
    phase.value = withRepeat(
      withTiming(phase.value + 1, { duration: STRIDE_MS / tempo, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(phase);
  }, [playing, tempo, phase]);

  const silksOptions = playerSilks
    ? [{ label: "Mine", spec: playerSilks }, ...PRESET_SILKS]
    : PRESET_SILKS;
  const silks = silksOptions[silksIndex]?.spec ?? null;

  const scrub = (x: number) => {
    setPlaying(false);
    phase.value = Math.min(0.999, Math.max(0, x / barWidth));
  };

  return (
    <Screen>
      <Link href="/dev" style={styles.back}>
        <BodyText color={colors.accent}>‹ Dev</BodyText>
      </Link>
      <Label>Sprite lab</Label>
      <Caption>
        The procedural runner, drawn from parts and posed by joint angles. Scrub the stride or let
        it run; the tempo is relative to racing speed.
      </Caption>

      <View style={styles.stage}>
        <View style={styles.ground} />
        <RunnerSprite
          pose={pose}
          coat={coat}
          silks={silks}
          number={7}
          ours={ours}
          scale={scale}
          style={{ marginBottom: 6 }}
        />
      </View>

      <Pane padding={12} contentStyle={styles.controls}>
        <Label>Stride</Label>
        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel="Stride phase"
          onLayout={(e: LayoutChangeEvent) => setBarWidth(Math.max(1, e.nativeEvent.layout.width))}
          onPressIn={(e) => scrub(e.nativeEvent.locationX)}
          onPress={(e) => scrub(e.nativeEvent.locationX)}
          style={styles.bar}
        >
          <PhaseMarker phase={phase} width={barWidth} />
          {TICKS.map((pct) => (
            <View key={pct} style={[styles.tick, { left: `${pct}%` }]} />
          ))}
        </Pressable>
        <View style={styles.row}>
          <Button
            label={playing ? "Pause" : "Play"}
            height={36}
            variant={playing ? "primary" : "secondary"}
            onPress={() => setPlaying((p) => !p)}
          />
          {[0.5, 1, 1.5].map((t) => (
            <OptionPill
              key={t}
              label={`${t}×`}
              selected={tempo === t}
              onPress={() => {
                setTempo(t);
                setPlaying(true);
              }}
            />
          ))}
        </View>

        <Label>Effort</Label>
        <View style={styles.row}>
          <Caption>Labouring</Caption>
          <Switch
            value={labour}
            onValueChange={setLabour}
            thumbColor={labour ? colors.accent : "#8d857b"}
            trackColor={{ false: "rgba(255,255,255,0.15)", true: "rgba(240,138,36,0.4)" }}
          />
          <Caption>Pushed along</Caption>
          <Switch
            value={pushed}
            onValueChange={setPushed}
            thumbColor={pushed ? colors.accent : "#8d857b"}
            trackColor={{ false: "rgba(255,255,255,0.15)", true: "rgba(240,138,36,0.4)" }}
          />
        </View>

        <Label>Coat</Label>
        <View style={styles.wrap}>
          {COATS.map((c) => (
            <OptionPill key={c} label={c} selected={coat === c} onPress={() => setCoat(c)} />
          ))}
        </View>

        <Label>Silks</Label>
        <View style={styles.wrap}>
          {silksOptions.map((o, i) => (
            <OptionPill
              key={o.label}
              label={o.label}
              selected={silksIndex === i}
              onPress={() => setSilksIndex(i)}
            />
          ))}
          <OptionPill label="Our ring" selected={ours} onPress={() => setOurs((v) => !v)} />
        </View>

        <Label>Size</Label>
        <View style={styles.wrap}>
          {[1, 2, 3, 5].map((s) => (
            <OptionPill
              key={s}
              label={`${s}×`}
              selected={scale === s}
              onPress={() => setScale(s)}
            />
          ))}
        </View>
        <Caption>
          {SILKS_COLOURS.length} silks colours; coats are a hash of the horse id until the schema
          carries one. At 1× this is the race-view size.
        </Caption>
      </Pane>
    </Screen>
  );
}

function PhaseMarker({ phase, width }: { phase: SharedValue<number>; width: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: (((phase.value % 1) + 1) % 1) * width - 1 }],
  }));
  return <Animated.View style={[styles.marker, style]} />;
}

const styles = StyleSheet.create({
  back: { paddingVertical: 10, alignSelf: "flex-start" },
  stage: {
    height: 300,
    marginVertical: space[2],
    borderRadius: 12,
    backgroundColor: "#2d3a2e",
    alignItems: "center",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  ground: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 6,
    backgroundColor: "#3f4d3f",
  },
  controls: { gap: 10 },
  bar: {
    height: 28,
    borderRadius: 6,
    backgroundColor: "rgba(255,255,255,0.08)",
    justifyContent: "center",
    overflow: "hidden",
  },
  tick: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  marker: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.accent,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
