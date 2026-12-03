import { SILKS_COLOURS, type SilksSpec } from "@stable/sim";
import { Link } from "expo-router";
import { useEffect, useState } from "react";
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { RunnerSprite } from "../components/racing/RunnerSprite";
import {
  COATS,
  type Coat,
  GAIT_BLEND_MS,
  GAIT_NAMES,
  gaitTarget,
  poseAt,
  strideSeconds,
} from "../lib/gallop";
import { useWorldStore } from "../state/world-store";
import { BodyText, Button, Caption, colors, Label, OptionPill, Pane, Screen, space } from "../ui";

/** The eight key poses, as marks along the stride bar. */
const TICKS = [0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5];
/** The speed slider's range, as a fraction of the field's par speed. */
const SPEED = { min: 0.4, max: 1.15 } as const;
/** Marks on the speed bar where the gait changes (DESIGN.md §8 "Gaits"). */
const SPEED_TICKS = [0.7, 1.0, 1.04];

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
 * Sprite lab (dev; DESIGN.md §8 "Third pass" and "Gaits"): one procedural runner, large, on
 * a plain ground, with the stride under the thumb, a speed slider that takes it from a canter
 * through the racing gallop to flat out, and the coat, silks and effort states to hand, so
 * the drawing can be judged before it goes into a race.
 */
export default function SpriteLabScreen() {
  const playerSilks = useWorldStore((s) => s.world?.player?.silks ?? null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.95);
  const [driving, setDriving] = useState(false);
  const [labour, setLabour] = useState(false);
  const [pushed, setPushed] = useState(false);
  const [coat, setCoat] = useState<Coat>("bay");
  const [silksIndex, setSilksIndex] = useState(0);
  const [scale, setScale] = useState(5);
  const [ours, setOurs] = useState(true);

  const phase = useSharedValue(0);
  const gaitV = useSharedValue(1);
  const labourV = useSharedValue(0);
  const pushedV = useSharedValue(0);
  const pose = useDerivedValue(() =>
    poseAt(phase.value, gaitV.value, labourV.value, pushedV.value),
  );

  const target = gaitTarget(speed, driving);
  useEffect(() => {
    gaitV.value = withTiming(target, { duration: GAIT_BLEND_MS });
  }, [target, gaitV]);
  useEffect(() => {
    labourV.value = withTiming(labour ? 1 : 0, { duration: 300 });
  }, [labour, labourV]);
  useEffect(() => {
    pushedV.value = withTiming(pushed ? 1 : 0, { duration: 300 });
  }, [pushed, pushedV]);

  // The stride clock: the phase advances at the active gait's tempo, so the horse slows
  // into a canter and quickens flat out without the cycle ever jumping.
  const clock = useFrameCallback((info) => {
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    phase.value = (phase.value + dt / strideSeconds(gaitV.value)) % 1;
  }, false);
  useEffect(() => {
    clock.setActive(playing);
  }, [playing, clock]);

  const silksOptions = playerSilks
    ? [{ label: "Mine", spec: playerSilks }, ...PRESET_SILKS]
    : PRESET_SILKS;
  const silks = silksOptions[silksIndex]?.spec ?? null;

  const scrub = (x: number) => {
    setPlaying(false);
    phase.value = Math.min(0.999, Math.max(0, x));
  };

  return (
    <Screen>
      <Link href="/dev" style={styles.back}>
        <BodyText color={colors.accent}>‹ Dev</BodyText>
      </Link>
      <Label>Sprite lab</Label>
      <Caption>
        The procedural runner, drawn from parts and posed by joint angles. Scrub the stride or let
        it run; the speed slider takes it from a canter through the racing gallop to flat out.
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
        <View style={styles.row}>
          <Label>Speed</Label>
          <Caption>
            {Math.round(speed * 100)}% of par · {GAIT_NAMES[target]}
          </Caption>
        </View>
        <Bar
          label="Speed against par"
          value={(speed - SPEED.min) / (SPEED.max - SPEED.min)}
          ticks={SPEED_TICKS.map((s) => ((s - SPEED.min) / (SPEED.max - SPEED.min)) * 100)}
          onChange={(f) => setSpeed(SPEED.min + f * (SPEED.max - SPEED.min))}
        />

        <Label>Stride</Label>
        <Bar label="Stride phase" marker={phase} ticks={TICKS} onChange={scrub} />
        <View style={styles.row}>
          <Button
            label={playing ? "Pause" : "Play"}
            height={36}
            variant={playing ? "primary" : "secondary"}
            onPress={() => setPlaying((p) => !p)}
          />
        </View>

        <Label>Effort</Label>
        <View style={styles.row}>
          <Caption>Driving</Caption>
          <Toggle value={driving} onChange={setDriving} />
          <Caption>Labouring</Caption>
          <Toggle value={labour} onChange={setLabour} />
          <Caption>Pushed</Caption>
          <Toggle value={pushed} onChange={setPushed} />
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
          Driving forces flat out at any speed, as the finish, a kick or a challenge does in a race.{" "}
          {SILKS_COLOURS.length} silks colours; coats are a hash of the horse id until the schema
          carries one. At 1× this is the race-view size.
        </Caption>
      </Pane>
    </Screen>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      thumbColor={value ? colors.accent : "#8d857b"}
      trackColor={{ false: "rgba(255,255,255,0.15)", true: "rgba(240,138,36,0.4)" }}
    />
  );
}

/**
 * A bar the thumb can press or drag along. `value` (0..1) places a static marker; `marker`
 * places one from a shared value on the UI thread. `onChange` gets the fraction along the bar.
 */
function Bar({
  label,
  value,
  marker,
  ticks,
  onChange,
}: {
  label: string;
  value?: number;
  marker?: SharedValue<number>;
  ticks: number[];
  onChange: (fraction: number) => void;
}) {
  const [width, setWidth] = useState(1);
  const at = (e: GestureResponderEvent) =>
    onChange(Math.min(1, Math.max(0, e.nativeEvent.locationX / width)));
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      onLayout={(e: LayoutChangeEvent) => setWidth(Math.max(1, e.nativeEvent.layout.width))}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={at}
      onResponderMove={at}
      style={styles.bar}
    >
      {marker ? (
        <SharedMarker value={marker} width={width} />
      ) : (
        <View style={[styles.marker, { left: (value ?? 0) * width - 1 }]} />
      )}
      {ticks.map((pct) => (
        <View key={pct} style={[styles.tick, { left: `${pct}%` }]} />
      ))}
    </View>
  );
}

function SharedMarker({ value, width }: { value: SharedValue<number>; width: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: (((value.value % 1) + 1) % 1) * width - 1 }],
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
