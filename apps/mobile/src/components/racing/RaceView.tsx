import { LATERAL_SLOTS } from "@stable/sim";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";
import {
  boundariesPassed,
  cameraLeft,
  leaderAt,
  PX_PER_FURLONG,
  type ReplayModel,
  sampleAt,
  slotY,
  VIEW,
} from "../../lib/replay";
import { colors, DisplayText, fontFamily, Label } from "../../ui";

export interface RaceViewRunner {
  /** Racecard number shown on the disc. */
  number: number;
  name: string;
  /** Silks' body colour. */
  colour: string;
  ours: boolean;
}

export interface RaceViewHandle {
  /** Jump to the frozen finish. */
  skip: () => void;
}

interface RaceViewProps {
  model: ReplayModel;
  runners: readonly RaceViewRunner[];
  surfaceColour: string;
  playing: boolean;
  speed: number;
  /** Start frozen on the line (the result view). */
  startAtLine?: boolean;
  /** The leader has passed another segment boundary (0 at the gate). */
  onBoundary?: (passed: number) => void;
  /** Every tenth of a second of race time. */
  onClock?: (tenths: number) => void;
  /** The leader has reached the line. */
  onLine?: () => void;
}

const BAND_HEIGHT = 150;
const TAG_HEIGHT = 18;
const RAIL = 2;
/** The texture tile: mown stripes every 30 px (2.5 lengths) and a rail post every 36 px (3 lengths); 180 px repeats both. */
const TILE = 180;
const STRIPE = 30;
const POST_GAP = 36;
const POST_W = 2;
const POST_H = 6;
const INSET = 14;

/**
 * The rolling race view (DESIGN.md §8 "Presentation"). A camera window of
 * about 80 m follows the leader; rails, furlong markers and the post scroll
 * past; every runner is interpolated between the log's samples on the UI
 * thread, so motion is continuous at any speed.
 */
export const RaceView = forwardRef<RaceViewHandle, RaceViewProps>(function RaceView(
  {
    model,
    runners,
    surfaceColour,
    playing,
    speed,
    startAtLine = false,
    onBoundary,
    onClock,
    onLine,
  },
  ref,
) {
  const [width, setWidth] = useState(0);
  const t = useSharedValue(startAtLine ? model.total : 0);
  const playingSv = useSharedValue(playing);
  const speedSv = useSharedValue(speed);
  const total = model.total;

  useEffect(() => {
    playingSv.value = playing;
  }, [playing, playingSv]);
  useEffect(() => {
    speedSv.value = speed;
  }, [speed, speedSv]);

  useImperativeHandle(ref, () => ({
    skip: () => {
      t.value = total;
    },
  }));

  useFrameCallback((frame) => {
    if (!playingSv.value || t.value >= total) return;
    const dt = (frame.timeSincePreviousFrame ?? 16) / 1000;
    const next = t.value + dt * speedSv.value;
    t.value = Math.min(next, total);
  });

  const leader = useDerivedValue(() => leaderAt(model.pos, model.times, t.value));
  const camLeft = useDerivedValue(() => cameraLeft(leader.value, width, model.distance_f));

  const boundary = useCallback((n: number) => onBoundary?.(n), [onBoundary]);
  const clock = useCallback((n: number) => onClock?.(n), [onClock]);
  const line = useCallback(() => onLine?.(), [onLine]);

  useAnimatedReaction(
    () => boundariesPassed(model.times, t.value),
    (n, prev) => {
      if (n !== prev) runOnJS(boundary)(n);
    },
  );
  useAnimatedReaction(
    () => Math.floor(t.value * 10),
    (n, prev) => {
      if (n !== prev) runOnJS(clock)(n);
    },
  );
  useAnimatedReaction(
    () => t.value >= total,
    (done, prev) => {
      if (done && prev === false) runOnJS(line)();
    },
  );

  const furlongs: number[] = [];
  for (let f = 0; f <= Math.floor(model.distance_f + 1e-9); f++) furlongs.push(f);
  if (model.distance_f % 1 !== 0) furlongs.push(model.distance_f);

  return (
    <View
      style={[styles.band, { backgroundColor: surfaceColour }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 ? <TrackTexture camLeft={camLeft} width={width} /> : null}
      <View style={[styles.rail, styles.railTop]} />
      <View style={[styles.rail, styles.railBottom]} />
      <Label color="rgba(255,255,255,0.7)" style={styles.stands}>
        Stands' side
      </Label>
      {width > 0
        ? furlongs.map((f) => (
            <FurlongMarker
              key={f}
              furlong={f}
              distance={model.distance_f}
              camLeft={camLeft}
              width={width}
            />
          ))
        : null}
      {width > 0
        ? runners.map((r, i) => (
            <RunnerMarker
              key={r.number}
              runner={r}
              pos={model.pos[i] ?? []}
              slot={model.slot[i] ?? []}
              times={model.times}
              t={t}
              camLeft={camLeft}
              leader={leader}
            />
          ))
        : null}
    </View>
  );
});

/**
 * What moves between the furlong markers: mown stripes across the grass and
 * posts along both rails, tiled and scrolled with the camera so the ground is
 * seen to pass even when no marker is in view.
 */
function TrackTexture({ camLeft, width }: { camLeft: SharedValue<number>; width: number }) {
  const tiles = Math.ceil(width / TILE) + 2;
  const style = useAnimatedStyle(() => {
    const px = camLeft.value * PX_PER_FURLONG;
    const shift = ((px % TILE) + TILE) % TILE;
    return { transform: [{ translateX: -shift }] };
  });
  const stripes = Array.from({ length: (TILE / STRIPE) * tiles }, (_, i) => i);
  const posts = Array.from({ length: (TILE / POST_GAP) * tiles }, (_, i) => i);
  return (
    <Animated.View style={[styles.texture, { width: TILE * tiles }, style]} pointerEvents="none">
      {stripes.map((i) => (
        <View
          key={`s${i}`}
          style={[styles.stripe, { left: i * STRIPE }, i % 2 === 1 && styles.stripeDark]}
        />
      ))}
      {posts.map((i) => (
        <View key={`p${i}`} style={[styles.post, styles.postTop, { left: i * POST_GAP }]} />
      ))}
      {posts.map((i) => (
        <View key={`q${i}`} style={[styles.post, styles.postBottom, { left: i * POST_GAP }]} />
      ))}
    </Animated.View>
  );
}

function FurlongMarker({
  furlong,
  distance,
  camLeft,
  width,
}: {
  furlong: number;
  distance: number;
  camLeft: SharedValue<number>;
  width: number;
}) {
  const isPost = Math.abs(furlong - distance) < 1e-9;
  const isStart = furlong === 0;
  const left = Math.max(0, distance - furlong);
  const style = useAnimatedStyle(() => {
    const x = (furlong - camLeft.value) * PX_PER_FURLONG;
    return {
      transform: [{ translateX: x }],
      opacity: x < -40 || x > width + 40 ? 0 : 1,
    };
  });
  return (
    <Animated.View style={[styles.marker, style]} pointerEvents="none">
      <View style={[styles.markerLine, isPost && styles.postLine, isStart && styles.startLine]} />
      <Label color={isPost ? colors.accent : "rgba(255,255,255,0.75)"} style={styles.markerLabel}>
        {isPost ? "Post" : isStart ? "Start" : `${left % 1 === 0 ? left : left.toFixed(1)}f`}
      </Label>
    </Animated.View>
  );
}

function RunnerMarker({
  runner,
  pos,
  slot,
  times,
  t,
  camLeft,
  leader,
}: {
  runner: RaceViewRunner;
  pos: readonly number[];
  slot: readonly number[];
  times: readonly number[];
  t: SharedValue<number>;
  camLeft: SharedValue<number>;
  leader: SharedValue<number>;
}) {
  const size = runner.ours ? VIEW.ourDisc : VIEW.disc;
  const half = size / 2;
  const style = useAnimatedStyle(() => {
    const p = sampleAt(pos, times, t.value, false);
    const s = sampleAt(slot, times, t.value, true);
    const x = (p - camLeft.value) * PX_PER_FURLONG - half;
    const y = slotY(s, BAND_HEIGHT, INSET) - half;
    return { transform: [{ translateX: x }, { translateY: y }] };
  });
  // The tag sits below the disc on the stands' half of the track and above it on the far
  // half, so it never clips against a rail.
  const tagStyle = useAnimatedStyle(() => {
    const p = sampleAt(pos, times, t.value, false);
    const s = sampleAt(slot, times, t.value, true);
    const isLeader = p >= leader.value - 1e-6 && t.value > 0.5;
    const below = s < LATERAL_SLOTS / 2;
    return {
      opacity: isLeader ? 1 : 0,
      transform: [{ translateY: below ? size + 3 : -(TAG_HEIGHT + 3) }],
    };
  });
  return (
    <Animated.View
      style={[styles.runner, { width: size, height: size }, style]}
      pointerEvents="none"
    >
      <Animated.View style={[styles.tag, tagStyle]}>
        <DisplayText size={11} weight={700} color={colors.text} numberOfLines={1}>
          {runner.name}
        </DisplayText>
      </Animated.View>
      <View
        style={[
          styles.disc,
          {
            width: size,
            height: size,
            borderRadius: half,
            backgroundColor: runner.colour,
            borderWidth: runner.ours ? 2.5 : 1,
            borderColor: runner.ours ? colors.accent : "rgba(0,0,0,0.45)",
          },
        ]}
      >
        <DisplayText
          size={runner.ours ? 13 : 11}
          weight={800}
          color="#ffffff"
          style={styles.number}
          tracking={0}
        >
          {String(runner.number)}
        </DisplayText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: {
    height: BAND_HEIGHT,
    overflow: "hidden",
    borderRadius: 6,
  },
  rail: {
    position: "absolute",
    left: 0,
    right: 0,
    height: RAIL,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  railTop: { top: 0 },
  railBottom: { bottom: 0 },
  texture: { position: "absolute", top: 0, bottom: 0, left: 0 },
  stripe: { position: "absolute", top: 0, bottom: 0, width: STRIPE },
  stripeDark: { backgroundColor: "rgba(0,0,0,0.07)" },
  post: {
    position: "absolute",
    width: POST_W,
    height: POST_H,
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  postTop: { top: RAIL },
  postBottom: { bottom: RAIL },
  stands: { position: "absolute", top: 4, left: 8, letterSpacing: 0.8 },
  marker: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 40,
    alignItems: "flex-start",
  },
  markerLine: {
    position: "absolute",
    top: RAIL,
    bottom: RAIL,
    left: 0,
    width: 1,
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  postLine: { width: 3, backgroundColor: colors.accent },
  startLine: { width: 2, backgroundColor: "rgba(255,255,255,0.8)" },
  markerLabel: { position: "absolute", bottom: 5, left: 4 },
  runner: { position: "absolute", top: 0, left: 0, alignItems: "center" },
  tag: {
    position: "absolute",
    top: 0,
    height: TAG_HEIGHT,
    justifyContent: "center",
    paddingHorizontal: 5,
    borderRadius: 4,
    backgroundColor: "rgba(9,12,10,0.85)",
    maxWidth: 120,
  },
  disc: {
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  number: {
    fontFamily: fontFamily.displayHeavy,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
});
