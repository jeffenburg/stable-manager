import { RACE_EVENT, type SilksSpec } from "@stable/sim";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  interpolateColor,
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { type Coat, GAIT, GAIT_BLEND_MS, gaitTarget, poseAt } from "../../lib/gallop";
import {
  boundariesPassed,
  cameraLeft,
  FAR_SCALE,
  fieldSpeedAt,
  leaderAt,
  leaderIndexAt,
  PX_PER_FURLONG,
  type ReplayModel,
  sampleAt,
  segmentAt,
  slotDepth,
  slotY,
  speedAt,
  VIEW,
  zoomAt,
} from "../../lib/replay";
import { colors, DisplayText, fontFamily, Label } from "../../ui";
import { RunnerSprite, SPRITE_FRONT, SPRITE_H, SPRITE_W } from "./RunnerSprite";

export interface RaceViewRunner {
  /** Racecard number shown on the disc. */
  number: number;
  name: string;
  /** Silks' body colour. */
  colour: string;
  /** The silks and coat the sprite is drawn in. */
  silks: SilksSpec | null;
  coat: Coat;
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
  /** Experiment: an energy bar under each runner (DESIGN.md §8). */
  showEnergy?: boolean;
  /** The procedural runner sprites; off shows the numbered discs (dev toggle). */
  showSprites?: boolean;
}

const BAND_HEIGHT = 160;
const RAIL = 2;
/** With sprites, the far rail's hooves sit this far down the band and the near rail's this far up. */
const SPRITE_TOP = 48;
const SPRITE_BOTTOM = 8;
/** The trail streams back from the saddlecloth. */
const TRAIL_X = 29;
const TRAIL_Y = 20;
const ENERGY_BAR_W = 24;
/** Labouring starts as the logged energy falls through this and is full at the lower. */
const LABOUR_FROM = 55;
const LABOUR_FULL = 20;
/** The texture tile: mown stripes every 30 px (2.5 lengths) and a rail post every 36 px (3 lengths); 180 px repeats both. */
const TILE = 180;
const STRIPE = 30;
const POST_GAP = 36;
const POST_W = 2;
const POST_H = 6;
const INSET = 14;
/** Effort trail: pixels per unit of speed above the field, and its cap. */
const TRAIL_PX_PER_REL = 120;
const TRAIL_MAX = 36;
const TRAIL_EFFORT_BONUS = 10;

/**
 * The rolling race view (DESIGN.md §8 "Presentation"). A camera window of
 * about 80 m follows the leader, easing toward it and zooming in over the
 * last two furlongs; rails, posts, stripes and markers scroll past; every
 * runner is interpolated between the log's samples on the UI thread and
 * reads as a horse under effort: a stride that shortens and labours as its
 * energy goes, a trail when it quickens, a check when blocked, a slide when
 * switched, a dim when it weakens.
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
    showEnergy = true,
    showSprites = true,
  },
  ref,
) {
  const [width, setWidth] = useState(0);
  const widthSv = useSharedValue(0);
  const t = useSharedValue(startAtLine ? model.total : 0);
  const playingSv = useSharedValue(playing);
  const speedSv = useSharedValue(speed);
  /** The eased camera, the zoom, and the kick-for-home shake, all driven per frame. */
  const cam = useSharedValue(Number.NaN);
  const scale = useSharedValue(startAtLine ? VIEW.zoomMax : 1);
  const shake = useSharedValue(0);
  const slowMo = useSharedValue(0);
  const total = model.total;

  useEffect(() => {
    playingSv.value = playing;
  }, [playing, playingSv]);
  useEffect(() => {
    speedSv.value = speed;
  }, [speed, speedSv]);
  useEffect(() => {
    widthSv.value = width;
  }, [width, widthSv]);

  useImperativeHandle(ref, () => ({
    skip: () => {
      t.value = total;
      cam.value = Number.NaN;
    },
  }));

  useFrameCallback((frame) => {
    const dt = (frame.timeSincePreviousFrame ?? 16) / 1000;
    const w = widthSv.value;
    if (w <= 0) return;
    // Race time: half speed for the last 50 m of a tight finish.
    let lead = leaderAt(model.pos, model.times, t.value);
    const tightNow = model.tightFinish && lead > model.distance_f - VIEW.slowMoFurlongs;
    slowMo.value = tightNow && t.value < total ? 1 : 0;
    if (playingSv.value && t.value < total) {
      const mult = speedSv.value * (tightNow ? VIEW.slowMoFactor : 1);
      t.value = Math.min(t.value + dt * mult, total);
      lead = leaderAt(model.pos, model.times, t.value);
    }
    // Zoom and camera ease toward their targets; the first frame snaps.
    const left = model.distance_f - lead;
    const targetZoom = zoomAt(left);
    const target = cameraLeft(lead, w, model.distance_f, scale.value);
    if (Number.isNaN(cam.value)) {
      scale.value = targetZoom;
      cam.value = cameraLeft(lead, w, model.distance_f, scale.value);
    } else {
      scale.value += (targetZoom - scale.value) * Math.min(1, dt * VIEW.zoomEase);
      cam.value += (target - cam.value) * Math.min(1, dt * VIEW.cameraEase);
    }
    // A slight shake when the leader kicks for home inside the last three furlongs.
    const k = segmentAt(model.times, t.value);
    const li = leaderIndexAt(model.pos, model.times, t.value);
    const leaderEvent = li >= 0 ? (model.event[li]?.[k] ?? 0) : 0;
    const age = t.value - (model.times[k] ?? 0);
    shake.value =
      leaderEvent === RACE_EVENT.kicked && left <= 3 && age < 0.4 && t.value < total
        ? 2 * (1 - age / 0.4)
        : 0;
  });

  const leader = useDerivedValue(() => leaderAt(model.pos, model.times, t.value));
  const fieldSpeed = useDerivedValue(() => fieldSpeedAt(model.pos, model.times, t.value));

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

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: shake.value * Math.sin(t.value * 97) },
      { translateY: shake.value * Math.cos(t.value * 131) },
    ],
  }));
  // The strip breathes with the stride during the slow-motion finish.
  const pulseStyle = useAnimatedStyle(() => {
    const phase = (t.value / 0.45) * Math.PI * 2;
    return { opacity: slowMo.value * 0.07 * (0.5 + 0.5 * Math.sin(phase)) };
  });

  const furlongs: number[] = [];
  for (let f = 0; f <= Math.floor(model.distance_f + 1e-9); f++) furlongs.push(f);
  if (model.distance_f % 1 !== 0) furlongs.push(model.distance_f);

  return (
    <View
      style={[styles.band, { backgroundColor: surfaceColour }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Animated.View style={[StyleSheet.absoluteFill, shakeStyle]}>
        {width > 0 ? <TrackTexture camLeft={cam} scale={scale} width={width} /> : null}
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
                camLeft={cam}
                scale={scale}
                width={width}
              />
            ))
          : null}
        {width > 0
          ? runners.map((r, i) => (
              <RunnerMarker
                key={r.number}
                index={i}
                runner={r}
                model={model}
                t={t}
                camLeft={cam}
                scale={scale}
                leader={leader}
                fieldSpeed={fieldSpeed}
                showEnergy={showEnergy}
                sprites={showSprites}
              />
            ))
          : null}
      </Animated.View>
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.pulse, pulseStyle]}
        pointerEvents="none"
      />
    </View>
  );
});

/**
 * What moves between the furlong markers: mown stripes across the grass and
 * posts along both rails, tiled and scrolled with the camera so the ground is
 * seen to pass even when no marker is in view.
 */
function TrackTexture({
  camLeft,
  scale,
  width,
}: {
  camLeft: SharedValue<number>;
  scale: SharedValue<number>;
  width: number;
}) {
  const tiles = Math.ceil((width * VIEW.zoomMax) / TILE) + 2;
  const style = useAnimatedStyle(() => {
    const px = camLeft.value * PX_PER_FURLONG;
    const shift = ((px % TILE) + TILE) % TILE;
    return { transform: [{ translateX: -shift * scale.value }, { scaleX: scale.value }] };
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
  scale,
  width,
}: {
  furlong: number;
  distance: number;
  camLeft: SharedValue<number>;
  scale: SharedValue<number>;
  width: number;
}) {
  const isPost = Math.abs(furlong - distance) < 1e-9;
  const isStart = furlong === 0;
  const left = Math.max(0, distance - furlong);
  const style = useAnimatedStyle(() => {
    const x = (furlong - camLeft.value) * PX_PER_FURLONG * scale.value;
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
  index,
  runner,
  model,
  t,
  camLeft,
  scale,
  leader,
  fieldSpeed,
  showEnergy,
  sprites,
}: {
  index: number;
  runner: RaceViewRunner;
  model: ReplayModel;
  t: SharedValue<number>;
  camLeft: SharedValue<number>;
  scale: SharedValue<number>;
  leader: SharedValue<number>;
  fieldSpeed: SharedValue<number>;
  showEnergy: boolean;
  sprites: boolean;
}) {
  const size = runner.ours ? VIEW.ourDisc : VIEW.disc;
  const half = size / 2;
  const pos = model.pos[index] ?? [];
  const slot = model.slot[index] ?? [];
  const energy = model.energy[index] ?? [];
  const events = model.event[index] ?? [];
  const times = model.times;
  const phaseOffset = index * 0.37;
  const top = sprites ? SPRITE_TOP : INSET;
  const bottom = BAND_HEIGHT - (sprites ? SPRITE_BOTTOM : INSET);

  // Everything a frame needs about this runner, computed once per frame on the UI thread.
  const frame = useDerivedValue(() => {
    const now = t.value;
    const p = sampleAt(pos, times, now, false);
    const s = sampleAt(slot, times, now, true);
    const k = segmentAt(times, now);
    const age = now - (times[k] ?? 0);
    const e = sampleAt(energy, times, now, false);
    const ev = events[k] ?? 0;
    const v = speedAt(pos, times, now);
    const vf = fieldSpeed.value;
    const tired = 1 - e / 100;
    const isLeader = p >= leader.value - 1e-6 && now > 0.5;
    const finalFurlong = model.distance_f - leader.value <= 1 && now < model.total;
    const running = now > 0 && now < model.total && v > 0;
    // Stride: one per stride length of ground covered, so the tempo follows the speed and
    // never jumps; longer and heavier as energy goes (the discs' bob).
    const strideHz = v / (VIEW.strideLengthF * (1 + 0.25 * tired));
    const bobPhase = now * strideHz + phaseOffset;
    const bobAmp = 1.2 * (1 + tired);
    const bobY = running ? -Math.abs(Math.sin(Math.PI * bobPhase)) * bobAmp : 0;
    const surgeX = running ? Math.cos(2 * Math.PI * bobPhase) * 0.8 : 0;
    const phase = p / VIEW.strideLengthF + phaseOffset;
    // Effort and its opposite.
    const effort =
      ev === RACE_EVENT.kicked || ev === RACE_EVENT.challenged || (finalFurlong && v >= vf);
    const weak = ev === RACE_EVENT.weakened || ev === RACE_EVENT.outpaced;
    const check = ev === RACE_EVENT.blocked && age < 0.4 ? -3 * Math.sin((Math.PI * age) / 0.4) : 0;
    const overshoot =
      ev === RACE_EVENT.switched && age < 0.6
        ? 4 * Math.sin((Math.PI * age) / 0.6) * Math.exp(-age * 2)
        : 0;
    const wideDrift = ev === RACE_EVENT.wide ? -3 : 0; // outward is up the band now
    // Micro-drift: more when wide or switching, none for the leader on the rail.
    const driftAmp =
      ev === RACE_EVENT.wide || ev === RACE_EVENT.switched ? 2 : isLeader && s < 1 ? 0 : 1;
    const driftY = running ? driftAmp * Math.sin(now * 1.7 + index * 1.3) : 0;
    const rel = vf > 0 ? (v - vf) / vf : 0;
    let trail = Math.min(TRAIL_MAX, Math.max(0, rel * TRAIL_PX_PER_REL));
    if (effort) trail += TRAIL_EFFORT_BONUS;
    if (weak) trail *= 0.3;
    if (!running) trail = 0;
    // The gait (DESIGN.md §8 "Gaits") from speed against the field and the effort state;
    // labouring from the energy left, and at once when the log says weakened or outpaced.
    const gait = gaitTarget(vf > 0 ? v / vf : 0, effort, running);
    let labour = Math.max(0, Math.min(1, (LABOUR_FROM - e) / (LABOUR_FROM - LABOUR_FULL)));
    if (weak && running) labour = Math.max(labour, 0.6);
    const x = (p - camLeft.value) * PX_PER_FURLONG * scale.value + surgeX + check;
    const y = slotY(s, top, bottom) + (sprites ? 0 : bobY) + overshoot + wideDrift + driftY;
    const depth = slotDepth(s);
    return {
      x,
      y,
      depth,
      zoom: scale.value,
      isLeader,
      effort: effort && running,
      weak,
      trail,
      energy: e,
      phase,
      gait,
      labour,
    };
  });

  // The gait and the jockey's drive blend over a few tenths so nothing pops.
  const gaitSv = useSharedValue<number>(GAIT.canter);
  const pushedSv = useSharedValue(0);
  useAnimatedReaction(
    () => ({ gait: frame.value.gait, pushed: frame.value.effort ? 1 : 0 }),
    (cur, prev) => {
      if (!prev || cur.gait !== prev.gait)
        gaitSv.value = withTiming(cur.gait, { duration: GAIT_BLEND_MS });
      if (!prev || cur.pushed !== prev.pushed)
        pushedSv.value = withTiming(cur.pushed, { duration: 300 });
    },
  );
  const pose = useDerivedValue(() =>
    poseAt(frame.value.phase, gaitSv.value, frame.value.labour, pushedSv.value),
  );

  const discWrapStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: frame.value.x - half }, { translateY: frame.value.y - half }],
  }));
  // The sprite stands with its hooves on the slot's line and its chest at the logged
  // position; nearer the stands it is larger and drawn over those further across.
  const spriteWrapStyle = useAnimatedStyle(() => {
    const k = (1 - (1 - FAR_SCALE) * frame.value.depth) * frame.value.zoom;
    return {
      zIndex: Math.round((1 - frame.value.depth) * 100),
      opacity: frame.value.weak ? 0.8 : 1,
      transform: [
        { translateX: frame.value.x - SPRITE_FRONT },
        { translateY: frame.value.y - SPRITE_H },
        { scale: k },
      ],
    };
  });
  const discStyle = useAnimatedStyle(() => ({
    opacity: frame.value.weak ? 0.72 : 1,
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: frame.value.effort ? 1 : 0,
  }));
  const trailStyle = useAnimatedStyle(() => ({
    width: frame.value.trail,
    opacity: frame.value.trail > 0 ? (frame.value.effort ? 0.8 : 0.45) : 0,
    transform: [{ translateX: -frame.value.trail }],
  }));
  // The energy bar: what the horse has left, green to amber to red as it drains.
  const barWidth = sprites ? ENERGY_BAR_W : size;
  const energyStyle = useAnimatedStyle(() => ({
    width: (barWidth * Math.max(0, Math.min(100, frame.value.energy))) / 100,
    backgroundColor: interpolateColor(
      frame.value.energy,
      [0, 35, 65, 100],
      [colors.bad, colors.warn, colors.good, colors.good],
    ),
  }));

  if (sprites) {
    return (
      <Animated.View
        style={[styles.runner, styles.spriteWrap, spriteWrapStyle]}
        pointerEvents="none"
      >
        <Animated.View
          style={[
            styles.trail,
            { backgroundColor: runner.colour, top: TRAIL_Y, left: TRAIL_X },
            trailStyle,
          ]}
        />
        <RunnerSprite
          pose={pose}
          coat={runner.coat}
          silks={runner.silks}
          number={runner.number}
          ours={runner.ours}
        />
        {showEnergy ? (
          <View
            style={[
              styles.energyTrack,
              { top: SPRITE_H + 1, left: SPRITE_FRONT - ENERGY_BAR_W - 6, width: ENERGY_BAR_W },
            ]}
          >
            <Animated.View style={[styles.energyFill, energyStyle]} />
          </View>
        ) : null}
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[styles.runner, { width: size, height: size }, discWrapStyle]}
      pointerEvents="none"
    >
      <Animated.View
        style={[styles.trail, { backgroundColor: runner.colour, top: half - 2 }, trailStyle]}
      />
      {showEnergy ? (
        <View style={[styles.energyTrack, { top: size + 1, width: size }]}>
          <Animated.View style={[styles.energyFill, energyStyle]} />
        </View>
      ) : null}
      <Animated.View
        style={[
          styles.disc,
          discStyle,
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
        <Animated.View style={[styles.glow, { borderRadius: half }, glowStyle]} />
        <DisplayText
          size={runner.ours ? 13 : 11}
          weight={800}
          color="#ffffff"
          style={styles.number}
          tracking={0}
        >
          {String(runner.number)}
        </DisplayText>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: {
    height: BAND_HEIGHT,
    overflow: "hidden",
    borderRadius: 6,
  },
  pulse: { backgroundColor: "#ffffff" },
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
  stands: { position: "absolute", bottom: 4, left: 8, letterSpacing: 0.8 },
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
  spriteWrap: { width: SPRITE_W, height: SPRITE_H, transformOrigin: "88% 100%" },
  trail: { position: "absolute", left: 0, height: 4, borderRadius: 2 },
  energyTrack: {
    position: "absolute",
    left: 0,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: "rgba(0,0,0,0.45)",
    overflow: "hidden",
  },
  energyFill: { height: 3, borderRadius: 1.5 },
  disc: {
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  glow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.9)",
  },
  number: {
    fontFamily: fontFamily.displayHeavy,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
});
