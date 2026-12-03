import { RACE_EVENT, type SilksSpec } from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  type Coat,
  GAIT,
  GAIT_BLEND_MS,
  gaitTarget,
  poseAt,
  type RunnerVariant,
} from "../../lib/gallop";
import {
  boundariesPassed,
  cameraLeft,
  cameraLeftAfterLine,
  easedAfterLine,
  easedPhaseAfterLine,
  FAR_SCALE,
  fieldSpeedAt,
  leaderAt,
  leaderIndexAt,
  PRE_ROLL_S,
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
  /** Its own stride phase, tempo, pitch and head carriage. */
  variant: RunnerVariant;
  ours: boolean;
}

export interface RaceViewHandle {
  /** Jump to the line; the field then eases down as it would. */
  skip: () => void;
}

/** Where the view is: cantering to post, in the stalls, racing, or easing down past the line. */
export type RaceViewStage = "going_behind" | "loading" | "running" | "eased";

interface RaceViewProps {
  model: ReplayModel;
  runners: readonly RaceViewRunner[];
  surfaceColour: string;
  /** The track's prestige (1–5): a grandstand at 4 and 5, a small stand below. */
  prestige?: number;
  playing: boolean;
  speed: number;
  /** Start eased down past the line (the result view). */
  startAtLine?: boolean;
  /** The leader has passed another segment boundary (0 at the gate). */
  onBoundary?: (passed: number) => void;
  /** Every tenth of a second of race time. */
  onClock?: (tenths: number) => void;
  /** The leader has reached the line. */
  onLine?: () => void;
  /** The stage has changed. */
  onStage?: (stage: RaceViewStage) => void;
  /** The procedural runner sprites; off shows the numbered discs (dev toggle). */
  showSprites?: boolean;
}

// The picture, top to bottom (DESIGN.md §8 "Third pass"): sky, the far layer (trees and
// the stand on the stands' side), the stands' rail, the track, the near rail.
const SKY_H = 46;
const FAR_GROUND_Y = 56;
const FAR_RAIL_Y = 64;
const NEAR_RAIL_Y = 168;
const VIEW_H = 172;
const RAIL = 2;
/** Hooves on the stands' rail sit this far below it; on the near rail this far above. */
const SPRITE_TOP = FAR_RAIL_Y + 10;
const SPRITE_BOTTOM = NEAR_RAIL_Y - 4;
/** The discs' band. */
const DISC_TOP = FAR_RAIL_Y + 14;
const DISC_BOTTOM = NEAR_RAIL_Y - 12;
/** The texture tile: a rail post every 36 px (2 lengths); 180 px of speckle repeats. */
const TILE = 180;
const POST_GAP = 36;
const POST_W = 2;
const POST_H = 6;
/** The far layer's tile of trees and hedge. */
const FAR_TILE = 260;
/** Effort trail: pixels per unit of speed above the field, and its cap. */
const TRAIL_PX_PER_REL = 120;
const TRAIL_MAX = 36;
const TRAIL_EFFORT_BONUS = 10;
/** The trail streams back from the saddlecloth (sprite-local px). */
const TRAIL_X = 29;
const TRAIL_Y = 20;
/** The change of gait as a horse pulls up past the line takes this long. */
const PULL_UP_BLEND_MS = 1200;
/** Labouring starts as the logged energy falls through this and is full at the lower. */
const LABOUR_FROM = 55;
const LABOUR_FULL = 20;
/** How far (furlongs) the field canters back to the start before the Off. */
const CANTER_IN_F = VIEW.canterSpeed * 0.08 * VIEW.canterToPostS;
/** The field pulls up this far behind the stalls (furlongs) and walks in from there. */
const LOAD_F = 20 / PX_PER_FURLONG;
/** The starting stalls: a gantry this wide at the start line, with this many bays drawn. */
const STALL_W = 26;
const STALL_H = NEAR_RAIL_Y - FAR_RAIL_Y - 4;
const STALL_BAYS = 7;

function stageAt(t: number, total: number): RaceViewStage {
  "worklet";
  if (t < -VIEW.loadS) return "going_behind";
  if (t < 0) return "loading";
  if (t < total) return "running";
  return "eased";
}

/**
 * The rolling race view (DESIGN.md §8 "Presentation"). Race time runs from the pre-race
 * canter (the field comes right to left to the start, then stands in the stalls) through
 * the race to the ease-down past the line. A camera window of about 50 m follows the
 * leader, easing toward it and zooming in over the last two furlongs, then follows the
 * winner out as the field drops to a canter; the sky and the stands' side scenery sit
 * above the far rail and scroll at half the track's speed, the stand arriving with the
 * post; rails, posts, stripes and markers scroll past; every runner is interpolated between
 * the log's samples on the UI thread and reads as a horse under effort: a gait from its
 * speed and the effort tags, labouring as its energy goes, a trail when it quickens, a
 * check when blocked, a slide when switched, a dim when it weakens.
 */
// Memoised at every level (3 Dec 2026): the live screen re-renders ten times a second for
// its clock, and nothing in here should re-render for that; the UI thread owns the motion.
export const RaceView = memo(
  forwardRef<RaceViewHandle, RaceViewProps>(function RaceView(
    {
      model,
      runners,
      surfaceColour,
      prestige = 3,
      playing,
      speed,
      startAtLine = false,
      onBoundary,
      onClock,
      onLine,
      onStage,
      showSprites = true,
    },
    ref,
  ) {
    const [width, setWidth] = useState(0);
    const widthSv = useSharedValue(0);
    const total = model.total;
    const end = model.last + VIEW.easeS;
    const t = useSharedValue(startAtLine ? end : PRE_ROLL_S);
    const playingSv = useSharedValue(playing);
    const speedSv = useSharedValue(speed);
    /** The eased camera, the zoom, and the kick-for-home shake, all driven per frame. */
    const cam = useSharedValue(Number.NaN);
    const scale = useSharedValue(startAtLine ? VIEW.zoomMax : 1);
    const shake = useSharedValue(0);
    const slowMo = useSharedValue(0);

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

    // The leader's position, running on past the line as it eases down.
    const leaderPosAt = (now: number): number => {
      "worklet";
      const lead = leaderAt(model.pos, model.times, now);
      if (now <= total) return lead;
      const li = leaderIndexAt(model.pos, model.times, total);
      const v = li >= 0 ? speedAt(model.pos[li] ?? [], model.times, total) : 0;
      return lead + easedAfterLine(v, now - total).dist;
    };

    useFrameCallback((frame) => {
      const dt = (frame.timeSincePreviousFrame ?? 16) / 1000;
      const w = widthSv.value;
      if (w <= 0) return;
      // Race time: half speed for the last 50 m of a tight finish. The ease-down past the
      // line always plays out, paused or not.
      let lead = leaderPosAt(t.value);
      const tightNow = model.tightFinish && lead > model.distance_f - VIEW.slowMoFurlongs;
      slowMo.value = tightNow && t.value < total ? 1 : 0;
      if ((playingSv.value || t.value >= total) && t.value < end) {
        const mult = speedSv.value * (tightNow ? VIEW.slowMoFactor : 1);
        t.value = Math.min(t.value + dt * mult, end);
        lead = leaderPosAt(t.value);
      }
      // Zoom and camera ease toward their targets; the first frame snaps.
      const left = model.distance_f - lead;
      const targetZoom = zoomAt(left);
      const target =
        t.value > total
          ? cameraLeftAfterLine(lead, w, scale.value)
          : cameraLeft(lead, w, model.distance_f, scale.value);
      if (Number.isNaN(cam.value)) {
        scale.value = targetZoom;
        cam.value = target;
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
    const stage = useCallback((s: RaceViewStage) => onStage?.(s), [onStage]);

    useAnimatedReaction(
      () => boundariesPassed(model.times, t.value),
      (n, prev) => {
        if (n !== prev) runOnJS(boundary)(n);
      },
    );
    useAnimatedReaction(
      () => Math.max(0, Math.floor(Math.min(total, t.value) * 10)),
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
    useAnimatedReaction(
      () => stageAt(t.value, total),
      (s, prev) => {
        if (s !== prev) runOnJS(stage)(s);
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
      <View style={styles.view} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Animated.View style={[StyleSheet.absoluteFill, shakeStyle]}>
          <LinearGradient colors={["#3d6fa6", "#9fc3e3"]} style={styles.sky} />
          <View style={styles.farGround} />
          {width > 0 ? (
            <FarLayerMemo
              camLeft={cam}
              width={width}
              distance={model.distance_f}
              prestige={prestige}
            />
          ) : null}
          <View style={[styles.track, { backgroundColor: surfaceColour }]}>
            {width > 0 ? <TrackTextureMemo camLeft={cam} scale={scale} width={width} /> : null}
            <LinearGradient
              colors={["rgba(0,0,0,0.22)", "rgba(0,0,0,0)"]}
              style={styles.trackShade}
              pointerEvents="none"
            />
          </View>
          <View style={[styles.rail, { top: FAR_RAIL_Y }]} />
          <View style={[styles.rail, { top: NEAR_RAIL_Y }]} />
          {width > 0
            ? furlongs.map((f) => (
                <FurlongMarkerMemo
                  key={f}
                  furlong={f}
                  distance={model.distance_f}
                  camLeft={cam}
                  scale={scale}
                  width={width}
                  t={t}
                />
              ))
            : null}
          {width > 0
            ? runners.map((r, i) => (
                <RunnerMarkerMemo
                  key={r.number}
                  index={i}
                  runner={r}
                  model={model}
                  t={t}
                  camLeft={cam}
                  scale={scale}
                  leader={leader}
                  fieldSpeed={fieldSpeed}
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
  }),
);

const FarLayerMemo = memo(FarLayer);
const TrackTextureMemo = memo(TrackTexture);
const FurlongMarkerMemo = memo(FurlongMarker);
const RunnerMarkerMemo = memo(RunnerMarker);

/**
 * The stands' side beyond the far rail, scrolling at half the track's speed: a tiled line
 * of trees and hedge, and the stand, which arrives with the winning post and stops where
 * the camera stops. A grandstand (two tiers, a roof, a crowd along its front) for the big
 * tracks, a small stand for the rest.
 */
function FarLayer({
  camLeft,
  width,
  distance,
  prestige,
}: {
  camLeft: SharedValue<number>;
  width: number;
  distance: number;
  prestige: number;
}) {
  const par = VIEW.farParallax;
  const tiles = Math.ceil(width / FAR_TILE) + 2;
  const tileStyle = useAnimatedStyle(() => {
    const px = camLeft.value * PX_PER_FURLONG * par;
    const shift = ((px % FAR_TILE) + FAR_TILE) % FAR_TILE;
    return { transform: [{ translateX: -shift }] };
  });
  // The stand's right end meets the post where the camera stops at the line.
  const camFinal = cameraLeft(distance, width, distance, VIEW.zoomMax);
  const standRight = VIEW.postAnchor * width + camFinal * PX_PER_FURLONG * par;
  const stand = standFor(prestige);
  const standStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: standRight - stand.width - camLeft.value * PX_PER_FURLONG * par }],
  }));
  const trees = Array.from({ length: tiles }, (_, i) => i);
  return (
    <View style={styles.far} pointerEvents="none">
      <Animated.View style={[styles.farTiles, { width: FAR_TILE * tiles }, tileStyle]}>
        {trees.map((i) => (
          <View key={i} style={[styles.farTile, { left: i * FAR_TILE }]}>
            <View style={[styles.tree, { left: 12, width: 34, height: 26, borderRadius: 14 }]} />
            <View style={[styles.tree, { left: 60, width: 22, height: 18, borderRadius: 10 }]} />
            <View style={[styles.hedge, { left: 90, width: 70 }]} />
            <View style={[styles.tree, { left: 170, width: 40, height: 30, borderRadius: 16 }]} />
            <View style={[styles.tree, { left: 216, width: 26, height: 20, borderRadius: 12 }]} />
          </View>
        ))}
      </Animated.View>
      <Animated.View style={[styles.stand, { width: stand.width }, standStyle]}>
        <Stand spec={stand} />
      </Animated.View>
    </View>
  );
}

interface StandSpec {
  width: number;
  tiers: number;
  roof: number;
  crowd: number;
}

function standFor(prestige: number): StandSpec {
  if (prestige >= 4) return { width: 380, tiers: 2, roof: 8, crowd: 46 };
  if (prestige >= 2) return { width: 150, tiers: 1, roof: 6, crowd: 18 };
  return { width: 100, tiers: 1, roof: 5, crowd: 12 };
}

/** The crowd's colours: a mix of clothes, drawn as pixels along the stand's front. */
const CROWD = ["#e8e2d4", "#b94a3a", "#3b5a8a", "#d9a441", "#5c7a44", "#2b2a2e", "#c77aa0"];

function Stand({ spec }: { spec: StandSpec }) {
  const tierH = 11;
  const bodyH = spec.tiers * tierH + 6;
  const windows = Array.from({ length: Math.floor((spec.width - 8) / 10) }, (_, i) => i);
  const crowd = Array.from({ length: spec.crowd }, (_, i) => i);
  return (
    <View style={{ width: spec.width, height: bodyH + spec.roof + 4 }}>
      <View style={[styles.roof, { height: spec.roof }]} />
      <View style={[styles.standBody, { height: bodyH }]}>
        {Array.from({ length: spec.tiers }, (_, tier) => 3 + tier * tierH).map((top) => (
          <View key={top} style={[styles.tier, { top, height: tierH - 3 }]}>
            {windows.map((w) => (
              <View key={w} style={[styles.window, { left: 4 + w * 10 }]} />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.crowdRow}>
        {crowd.map((i) => (
          <View
            key={i}
            style={[
              styles.person,
              {
                left: 3 + i * ((spec.width - 8) / spec.crowd),
                height: 3 + ((i * 7) % 3),
                backgroundColor: CROWD[(i * 5) % CROWD.length],
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

/** Speckle for the ground: positions from a small generator, the same on every tile. */
const SPECKS = Array.from({ length: 64 }, (_, i) => {
  const r = (i * 2654435761) >>> 0;
  return {
    left: (r % 1000) / 1000,
    top: ((r >>> 10) % 1000) / 1000,
    light: i % 3 === 0,
    wide: i % 4 === 0,
  };
});

/**
 * What moves between the furlong markers: a faint hoofprint speckle across the ground and
 * the posts along both rails, tiled and scrolled with the camera so the ground is seen to
 * pass even when no marker is in view. Horizontal and quiet, so the track reads as ground
 * and the furlong posts do the measuring (3 Dec 2026: the mown stripes read as a car park).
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
  const tileIndexes = Array.from({ length: tiles }, (_, i) => i);
  const posts = Array.from({ length: (TILE / POST_GAP) * tiles }, (_, i) => i);
  const bandH = NEAR_RAIL_Y - FAR_RAIL_Y;
  return (
    <>
      {/* Static: a lighter strip along each rail where the ground is walked, and two faint harrow lines. */}
      <View style={[styles.railStrip, { top: RAIL }]} pointerEvents="none" />
      <View style={[styles.railStrip, { bottom: RAIL }]} pointerEvents="none" />
      <View style={[styles.hairline, { top: bandH * 0.38 }]} pointerEvents="none" />
      <View style={[styles.hairline, { top: bandH * 0.71 }]} pointerEvents="none" />
      <Animated.View style={[styles.texture, { width: TILE * tiles }, style]} pointerEvents="none">
        {tileIndexes.map((t) =>
          SPECKS.map((sp, _i) => (
            <View
              key={`${t}-${sp.left}-${sp.top}`}
              style={[
                styles.speck,
                sp.light ? styles.speckLight : styles.speckDark,
                {
                  left: t * TILE + sp.left * TILE,
                  top: 10 + sp.top * (bandH - 20),
                  width: sp.wide ? 4 : 2,
                },
              ]}
            />
          )),
        )}
        {posts.map((i) => (
          <View key={`p${i}`} style={[styles.post, styles.postTop, { left: i * POST_GAP }]} />
        ))}
        {posts.map((i) => (
          <View key={`q${i}`} style={[styles.post, styles.postBottom, { left: i * POST_GAP }]} />
        ))}
      </Animated.View>
    </>
  );
}

/**
 * The starting stalls at the start line: a gantry across the track with its bays, the
 * front gates swinging open at the Off.
 */
function Stalls({ t }: { t: SharedValue<number> }) {
  const gateStyle = useAnimatedStyle(() => ({
    opacity: t.value < 0 ? 1 : Math.max(0, 1 - t.value / 0.3),
    transform: [{ translateX: t.value < 0 ? 0 : Math.min(10, t.value * 40) }],
  }));
  const bays = Array.from({ length: STALL_BAYS }, (_, i) => ((i + 1) * STALL_H) / (STALL_BAYS + 1));
  return (
    <View style={styles.stalls} pointerEvents="none">
      <View style={styles.stallRoof} />
      <View style={styles.stallFloor} />
      <View style={styles.stallBack} />
      {bays.map((top) => (
        <View key={top} style={[styles.stallBar, { top }]} />
      ))}
      <Animated.View style={[styles.stallGate, gateStyle]} />
    </View>
  );
}

function FurlongMarker({
  furlong,
  distance,
  camLeft,
  scale,
  width,
  t,
}: {
  furlong: number;
  distance: number;
  camLeft: SharedValue<number>;
  scale: SharedValue<number>;
  width: number;
  t: SharedValue<number>;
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
      {isStart ? <Stalls t={t} /> : null}
      {isPost ? (
        <View style={styles.winningPost}>
          <View style={styles.winningPostDisc} />
        </View>
      ) : null}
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
  sprites: boolean;
}) {
  const size = runner.ours ? VIEW.ourDisc : VIEW.disc;
  const half = size / 2;
  const pos = model.pos[index] ?? [];
  const slot = model.slot[index] ?? [];
  const energy = model.energy[index] ?? [];
  const events = model.event[index] ?? [];
  const times = model.times;
  const total = model.total;
  const { phase: phaseOffset, stride: strideScale, pitch, carriage } = runner.variant;
  const lineTime = model.lineTimes[index] ?? model.total;
  const strideF = VIEW.strideLengthF * strideScale;
  const top = sprites ? SPRITE_TOP : DISC_TOP;
  const bottom = sprites ? SPRITE_BOTTOM : DISC_BOTTOM;

  // Everything a frame needs about this runner, computed once per frame on the UI thread.
  const frame = useDerivedValue(() => {
    const now = t.value;
    let p = sampleAt(pos, times, now, false);
    const s = sampleAt(slot, times, now, true);
    const k = segmentAt(times, now);
    const age = now - (times[k] ?? 0);
    const e = sampleAt(energy, times, now, false);
    const ev = events[k] ?? 0;
    const v = speedAt(pos, times, now);
    const vf = fieldSpeed.value;
    const tired = 1 - e / 100;
    const isLeader = p >= leader.value - 1e-6 && now > 0.5;
    // This horse's own line: it gallops on past the winner's time until it gets there.
    const tLine = lineTime;
    const finalFurlong = model.distance_f - leader.value <= 1 && now < tLine;
    const running = now > 0 && now < tLine && v > 0;
    const pastLine = now > tLine;
    // Before the Off: cantering right to left to the start, then standing in the stalls.
    const toPost = now < -VIEW.loadS;
    const loading = now >= -VIEW.loadS && now < 0;
    // The sprites' stride: one per stride length of ground covered, so the tempo follows
    // the speed and never jumps.
    let phase = p / strideF + phaseOffset;
    if (toPost) {
      // 1 at the start of the roll, 0 at the stalls; the canter counts strides as it comes.
      const u = (-VIEW.loadS - now) / VIEW.canterToPostS;
      p = -LOAD_F + CANTER_IN_F * u;
      phase = ((1 - u) * CANTER_IN_F) / VIEW.canterStrideF + phaseOffset;
    } else if (loading) {
      // Walking forward into the stalls over the first part of the load, then standing.
      const u = Math.min(1, (now + VIEW.loadS) / (VIEW.loadS * 0.65));
      const eased = u * u * (3 - 2 * u);
      p = -LOAD_F * (1 - eased);
      phase = (CANTER_IN_F + LOAD_F * eased) / VIEW.canterStrideF + phaseOffset;
    } else if (now > total) {
      const vLine = speedAt(pos, times, total);
      if (now <= tLine) {
        // The winner has finished; this horse is still racing to the line at its last speed.
        p = sampleAt(pos, times, total, false) + vLine * (now - total);
        phase = p / strideF + phaseOffset;
      } else {
        // Past its own line: easing down from racing speed to a canter, the stride lengthening.
        const tau = now - tLine;
        p = model.distance_f + easedAfterLine(vLine, tau).dist;
        phase =
          model.distance_f / strideF + phaseOffset + easedPhaseAfterLine(vLine, tau, strideScale);
      }
    }
    // The discs' bob: tempo from speed, longer and heavier as energy goes.
    const strideHz = v / (VIEW.strideLengthF * (1 + 0.25 * tired));
    const bobPhase = now * strideHz + phaseOffset;
    const bobAmp = 1.2 * (1 + tired);
    const bobY = running ? -Math.abs(Math.sin(Math.PI * bobPhase)) * bobAmp : 0;
    const surgeX = running ? Math.cos(2 * Math.PI * bobPhase) * 0.8 : 0;
    // Effort and its opposite.
    const effort =
      ev === RACE_EVENT.kicked || ev === RACE_EVENT.challenged || (finalFurlong && v >= vf);
    const weak = ev === RACE_EVENT.weakened || ev === RACE_EVENT.outpaced;
    const check = ev === RACE_EVENT.blocked && age < 0.4 ? -3 * Math.sin((Math.PI * age) / 0.4) : 0;
    const overshoot =
      ev === RACE_EVENT.switched && age < 0.6
        ? 4 * Math.sin((Math.PI * age) / 0.6) * Math.exp(-age * 2)
        : 0;
    // Wide is away from the stands' rail: down the picture.
    const wideDrift = ev === RACE_EVENT.wide ? 3 : 0;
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
      phase,
      gait,
      labour,
      facingLeft: toPost,
      standing: loading && now + VIEW.loadS > VIEW.loadS * 0.6,
      pastLine,
    };
  });

  // The gait, the jockey's drive and standing still blend over a few tenths so nothing pops.
  // Which of four draw layers across the track the horse is in; set from the JS side when
  // it changes (a few times a race), since zIndex must never be animated per frame.
  const [layer, setLayer] = useState(0);
  useAnimatedReaction(
    () => Math.round((1 - frame.value.depth) * 4),
    (l, prev) => {
      if (l !== prev) runOnJS(setLayer)(l);
    },
  );
  const gaitSv = useSharedValue<number>(GAIT.canter);
  const pushedSv = useSharedValue(0);
  const standSv = useSharedValue(0);
  useAnimatedReaction(
    // One number, so the reaction only fires when something changes.
    () =>
      (frame.value.pastLine ? 1000 : 0) +
      frame.value.gait * 100 +
      (frame.value.effort ? 10 : 0) +
      (frame.value.standing ? 1 : 0),
    (cur, prev) => {
      const pastLine = cur >= 1000;
      const gait = Math.floor((cur % 1000) / 100);
      const pushed = Math.floor((cur % 100) / 10);
      const stand = cur % 10;
      const was = prev === null ? -1 : prev % 1000;
      // The pull-up past the line is a long, soft change of gait; everything else is quick.
      if (was < 0 || gait !== Math.floor(was / 100))
        gaitSv.value = withTiming(gait, { duration: pastLine ? PULL_UP_BLEND_MS : GAIT_BLEND_MS });
      if (was < 0 || pushed !== Math.floor((was % 100) / 10))
        pushedSv.value = withTiming(pushed, { duration: pastLine ? 700 : 300 });
      if (was < 0 || stand !== was % 10)
        standSv.value = withTiming(stand, { duration: GAIT_BLEND_MS });
    },
  );
  const pose = useDerivedValue(() => {
    const base = poseAt(
      frame.value.phase,
      gaitSv.value,
      frame.value.labour,
      pushedSv.value,
      standSv.value,
    );
    // This horse's own carriage: a couple of degrees on the body and the head.
    return { ...base, bodyRot: base.bodyRot + pitch, head: base.head + carriage };
  });

  const discWrapStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: frame.value.x - half }, { translateY: frame.value.y - half }],
  }));
  // The sprite stands with its hooves on the slot's line and its chest at the logged
  // position, scaled about that point: nearer the camera it is larger and drawn over
  // those further across. Going to post it faces the other way.
  const spriteWrapStyle = useAnimatedStyle(() => {
    const k = VIEW.spriteScale * (1 - (1 - FAR_SCALE) * frame.value.depth) * frame.value.zoom;
    return {
      opacity: frame.value.weak ? 0.8 : 1,
      transform: [
        { translateX: frame.value.x - SPRITE_FRONT },
        { translateY: frame.value.y - SPRITE_H },
        { scale: k },
        { scaleX: frame.value.facingLeft ? -1 : 1 },
      ],
    };
  });
  const discStyle = useAnimatedStyle(() => ({
    opacity: frame.value.weak ? 0.72 : 1,
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: frame.value.effort ? 1 : 0,
  }));
  // Only transforms and opacity are animated anywhere in the view (3 Dec 2026): on the new
  // architecture a width, left, top or zIndex animated per frame forces a shadow-tree commit
  // each frame, and sixteen horses' worth of those took the UI thread to 7 fps.
  const trailStyle = useAnimatedStyle(() => ({
    opacity: frame.value.trail > 0 ? (frame.value.effort ? 0.8 : 0.45) : 0,
    transform: [{ scaleX: Math.max(0.001, frame.value.trail / TRAIL_MAX) }],
  }));

  if (sprites) {
    return (
      <Animated.View
        style={[styles.runner, styles.spriteWrap, { zIndex: layer }, spriteWrapStyle]}
        pointerEvents="none"
      >
        <Animated.View
          style={[
            styles.trail,
            { backgroundColor: runner.colour, top: TRAIL_Y, left: TRAIL_X - TRAIL_MAX },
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
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[styles.runner, { width: size, height: size }, discWrapStyle]}
      pointerEvents="none"
    >
      <Animated.View
        style={[
          styles.trail,
          { backgroundColor: runner.colour, top: half - 2, left: -TRAIL_MAX },
          trailStyle,
        ]}
      />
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
  view: {
    height: VIEW_H,
    overflow: "hidden",
    borderRadius: 6,
    backgroundColor: "#9fc3e3",
  },
  sky: { position: "absolute", top: 0, left: 0, right: 0, height: SKY_H },
  farGround: {
    position: "absolute",
    top: SKY_H,
    left: 0,
    right: 0,
    height: FAR_RAIL_Y - SKY_H,
    backgroundColor: "#4f8a3f",
  },
  far: { position: "absolute", top: 0, left: 0, right: 0, height: FAR_RAIL_Y },
  farTiles: { position: "absolute", left: 0, bottom: FAR_RAIL_Y - FAR_GROUND_Y, height: 40 },
  farTile: { position: "absolute", bottom: 0, width: FAR_TILE, height: 40 },
  tree: { position: "absolute", bottom: 0, backgroundColor: "#2f5a2b" },
  hedge: {
    position: "absolute",
    bottom: 0,
    height: 9,
    borderRadius: 3,
    backgroundColor: "#3a6b33",
  },
  stand: { position: "absolute", left: 0, bottom: FAR_RAIL_Y - FAR_GROUND_Y },
  roof: { backgroundColor: "#3b3f46", borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  standBody: { backgroundColor: "#d9d3c4" },
  tier: { position: "absolute", left: 0, right: 0, backgroundColor: "#8d9aa6" },
  window: {
    position: "absolute",
    top: 1,
    width: 6,
    bottom: 1,
    backgroundColor: "#41526a",
  },
  crowdRow: { height: 5, backgroundColor: "#6f6a5e" },
  person: { position: "absolute", bottom: 1, width: 2 },
  track: {
    position: "absolute",
    top: FAR_RAIL_Y,
    left: 0,
    right: 0,
    height: NEAR_RAIL_Y - FAR_RAIL_Y + RAIL,
    overflow: "hidden",
  },
  trackShade: { position: "absolute", top: 0, left: 0, right: 0, height: 56 },
  pulse: { backgroundColor: "#ffffff" },
  rail: {
    position: "absolute",
    left: 0,
    right: 0,
    height: RAIL,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  texture: { position: "absolute", top: 0, bottom: 0, left: 0 },
  railStrip: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 7,
    backgroundColor: "rgba(255,255,255,0.055)",
  },
  hairline: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(0,0,0,0.05)",
  },
  speck: { position: "absolute", height: 1.5, borderRadius: 0.75 },
  speckDark: { backgroundColor: "rgba(0,0,0,0.24)" },
  speckLight: { backgroundColor: "rgba(255,255,255,0.17)" },
  post: {
    position: "absolute",
    width: POST_W,
    height: POST_H,
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  postTop: { top: RAIL },
  postBottom: { bottom: RAIL },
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
    top: FAR_RAIL_Y + RAIL,
    bottom: VIEW_H - NEAR_RAIL_Y,
    left: 0,
    width: 1,
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  postLine: { width: 3, backgroundColor: colors.accent },
  startLine: { width: 2, backgroundColor: "rgba(255,255,255,0.8)" },
  winningPost: {
    position: "absolute",
    left: 0,
    top: FAR_RAIL_Y - 24,
    width: 3,
    height: 24,
    backgroundColor: "#f4f1ea",
    alignItems: "center",
  },
  winningPostDisc: {
    position: "absolute",
    top: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.bad,
  },
  markerLabel: { position: "absolute", bottom: VIEW_H - NEAR_RAIL_Y + 3, left: 5 },
  stalls: {
    position: "absolute",
    left: -STALL_W + 8,
    top: FAR_RAIL_Y + 2,
    width: STALL_W,
    height: STALL_H,
  },
  stallRoof: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 3,
    backgroundColor: "#e9e5dc",
  },
  stallFloor: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  stallBack: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: "#e9e5dc",
  },
  stallBar: {
    position: "absolute",
    left: 3,
    right: 3,
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  stallGate: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 2.5,
    backgroundColor: "#f4f1ea",
  },
  runner: { position: "absolute", top: 0, left: 0, alignItems: "center" },
  spriteWrap: { width: SPRITE_W, height: SPRITE_H, transformOrigin: "88% 100%" },
  trail: {
    position: "absolute",
    width: TRAIL_MAX,
    height: 4,
    borderRadius: 2,
    transformOrigin: "100% 50%",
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
