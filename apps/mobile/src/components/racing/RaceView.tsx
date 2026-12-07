import { LATERAL_SLOTS, RACE_EVENT, type SilksSpec } from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withRepeat,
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
import { FarTile, type SceneInput, type SceneSpec, StandBlock, sceneFor } from "./Scene";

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
  /** No number on the saddlecloth (the gallops, 5 Dec 2026: told apart by their lanes). */
  plainCloth?: boolean;
}

export interface RaceViewHandle {
  /** Jump to the line; the field then eases down as it would. */
  skip: () => void;
  /** Ping a runner: three rings spread from it, so a tap on the running order finds the horse. */
  flashRunner: (index: number) => void;
}

/** Where the view is: going into the stalls, racing, or easing down past the line. */
export type RaceViewStage = "going_in" | "running" | "eased";

interface RaceViewProps {
  model: ReplayModel;
  runners: readonly RaceViewRunner[];
  surfaceColour: string;
  /** The track's prestige (1–5): a grandstand at 4 and 5, a small stand below. */
  prestige?: number;
  /** The scenery's seed and the day's crowd (Scene.tsx); prestige alone gives a plain scene. */
  scene?: SceneInput;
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
  /** Straight off, no canter to the start and no stalls (the gallops, 5 Dec 2026). */
  straightOff?: boolean;
  /**
   * The camera's base zoom, on top of its own (the gallops 2, 7 Dec 2026, the user: "easier to
   * see who's cruising"): the window narrows, the horses draw larger, and on the gallops the
   * strip deepens to hold them.
   */
  zoom?: number;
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
/**
 * The gallops (DESIGN.md §6; 5 Dec 2026, "a much thinner track with a single rail, like a real
 * home gallop"): a strip of turf this deep under the far rail, open heath below it, and the
 * runners upsides within it.
 */
const GALLOP_STRIP = 46;

/** The gallop strip's depth at a zoom: deeper as the horses draw larger, within the view. */
function gallopStrip(zoom: number): number {
  return Math.min(VIEW_H - FAR_RAIL_Y - 8, Math.round(GALLOP_STRIP * zoom));
}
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
/** The field waits this far behind the stalls (furlongs) and walks in from there, spread a little. */
const LOAD_F = 22 / PX_PER_FURLONG;
const WAIT_SPREAD_F = 14 / PX_PER_FURLONG;
/** The starting stalls: this wide at the start line, and at most this tall. */
const STALL_W = 26;
const STALL_H = NEAR_RAIL_Y - FAR_RAIL_Y - 4;
const STALL_GREEN = "#1f4d2b";
const STALL_GREEN_LIGHT = "#2f6b3c";

function stageAt(t: number, total: number): RaceViewStage {
  "worklet";
  if (t < 0) return "going_in";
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
      scene,
      playing,
      speed,
      startAtLine = false,
      onBoundary,
      onClock,
      onLine,
      onStage,
      showSprites = true,
      straightOff = false,
      zoom = 1,
    },
    ref,
  ) {
    const [width, setWidth] = useState(0);
    const widthSv = useSharedValue(0);
    const total = model.total;
    const end = model.last + VIEW.easeS;
    const t = useSharedValue(startAtLine ? end : straightOff ? 0 : PRE_ROLL_S);
    const playingSv = useSharedValue(playing);
    const speedSv = useSharedValue(speed);
    /** The eased camera, the zoom, and the kick-for-home shake, all driven per frame. */
    const cam = useSharedValue(Number.NaN);
    const scale = useSharedValue((startAtLine ? VIEW.zoomMax : 1) * zoom);
    const shake = useSharedValue(0);
    /**
     * Ready once the scene has drawn its first frame (4 Dec 2026): until then a dark "Going in"
     * panel covers the green, and the race clock waits so the going-in is not skipped.
     */
    const [ready, setReady] = useState(startAtLine);
    const readySv = useSharedValue(startAtLine);
    useEffect(() => {
      if (ready || width <= 0) return;
      let second = 0;
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => {
          readySv.value = true;
          setReady(true);
        });
      });
      return () => {
        cancelAnimationFrame(first);
        cancelAnimationFrame(second);
      };
    }, [ready, width, readySv]);
    /** The photo flash: 1 as the leader crosses the line in a tight finish, fading at once. */
    const flash = useSharedValue(0);
    /** The runner being pinged from the running order, and the ping's phase (1 → 0, three times). */
    const ping = useSharedValue(-1);
    const pingPhase = useSharedValue(0);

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
      flashRunner: (index: number) => {
        ping.value = index;
        pingPhase.value = 1;
        pingPhase.value = withRepeat(
          withTiming(0, { duration: 420, easing: Easing.out(Easing.quad) }),
          3,
          false,
        );
      },
    }));

    // Out of the stalls the field starts from rest (each runner eases in over the first furlong),
    // so the leader the camera and the screens follow does too; otherwise the camera runs off at
    // the logged speed and the field drifts left behind it (5 Dec 2026).
    const leadAt = (now: number): number => {
      "worklet";
      const t1 = model.times[1] ?? 0;
      if (now > 0 && now < t1 && t1 > 0) {
        let lead1 = 0;
        for (const p of model.pos) lead1 = Math.max(lead1, p[1] ?? 0);
        const u = now / t1;
        return lead1 * u * u * (2 - u);
      }
      return leaderAt(model.pos, model.times, now);
    };

    // The leader's position, running on past the line as it eases down.
    const leaderPosAt = (now: number): number => {
      "worklet";
      const lead = leadAt(now);
      if (now <= total) return lead;
      const li = leaderIndexAt(model.pos, model.times, total);
      const v = li >= 0 ? speedAt(model.pos[li] ?? [], model.times, total) : 0;
      return lead + easedAfterLine(v, now - total).dist;
    };

    useFrameCallback((frame) => {
      const dt = (frame.timeSincePreviousFrame ?? 16) / 1000;
      const w = widthSv.value;
      if (w <= 0 || !readySv.value) return;
      // Race time. The ease-down past the line always plays out, paused or not. A tight
      // finish gets the photographer's flash as the leader crosses the line.
      let lead = leaderPosAt(t.value);
      if ((playingSv.value || t.value >= total) && t.value < end) {
        const before = t.value;
        // The going-in always runs at real time, whatever speed the race is set to (4 Dec 2026).
        const rate = t.value < 0 ? Math.min(1, speedSv.value) : speedSv.value;
        t.value = Math.min(t.value + dt * rate, end);
        lead = leaderPosAt(t.value);
        if (model.photoFinish && before < total && t.value >= total) {
          flash.value = 1;
          flash.value = withTiming(0, {
            duration: VIEW.photoFlashMs,
            easing: Easing.out(Easing.quad),
          });
        }
      }
      // Zoom and camera ease toward their targets; the first frame snaps.
      const left = model.distance_f - lead;
      const targetZoom = zoomAt(left) * zoom;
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

    const leader = useDerivedValue(() => leadAt(t.value));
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
    const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value * 0.85 }));

    const gallops = scene?.gallops ?? false;
    const strip = gallopStrip(zoom);
    const sceneSpec = useMemo(
      () => sceneFor(scene ?? { seed: "plain", prestige, crowd: 0 }),
      [scene, prestige],
    );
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
              spec={sceneSpec}
            />
          ) : null}
          <View
            style={[
              styles.track,
              { backgroundColor: surfaceColour },
              gallops ? { height: strip + RAIL } : null,
            ]}
          >
            {width > 0 ? <TrackTextureMemo camLeft={cam} scale={scale} width={width} /> : null}
            <LinearGradient
              colors={["rgba(0,0,0,0.22)", "rgba(0,0,0,0)"]}
              style={styles.trackShade}
              pointerEvents="none"
            />
          </View>
          {gallops ? <View style={[styles.heath, { top: FAR_RAIL_Y + strip + RAIL }]} /> : null}
          <View style={[styles.rail, { top: FAR_RAIL_Y }]} />
          {gallops ? null : <View style={[styles.rail, { top: NEAR_RAIL_Y }]} />}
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
                  runners={model.pos.length}
                  sprites={showSprites}
                  gallops={scene?.gallops ?? false}
                  strip={strip}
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
                  ping={ping}
                  pingPhase={pingPhase}
                  gallops={gallops}
                  strip={strip}
                  zoom={zoom}
                />
              ))
            : null}
        </Animated.View>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.flash, flashStyle]}
          pointerEvents="none"
        />
        {ready ? null : (
          <View style={styles.loading} pointerEvents="none">
            <ActivityIndicator color={colors.accent} />
            <Label color={colors.textSoft}>Going in</Label>
          </View>
        )}
      </View>
    );
  }),
);

const FarLayerMemo = memo(FarLayer);
const TrackTextureMemo = memo(TrackTexture);
const FurlongMarkerMemo = memo(FurlongMarker);
const RunnerMarkerMemo = memo(RunnerMarker);

/**
 * The stands' side beyond the far rail, scrolling at half the track's speed: the scene's
 * tiles of trees, hedge, fence and rail-side crowd, and the stand with its apron of
 * marquees and trucks, which arrives with the winning post and stops where the camera stops.
 * What is drawn comes from Scene.tsx, by track and by the day (3 Dec 2026).
 */
function FarLayer({
  camLeft,
  width,
  distance,
  spec,
}: {
  camLeft: SharedValue<number>;
  width: number;
  distance: number;
  spec: SceneSpec;
}) {
  const par = VIEW.farParallax;
  const tiles = Math.ceil(width / FAR_TILE) + 2;
  // The stand's right end meets the post where the camera stops at the line.
  const camFinal = cameraLeft(distance, width, distance, VIEW.zoomMax);
  const standRight = VIEW.postAnchor * width + camFinal * PX_PER_FURLONG * par;
  const blockWidth = spec.stand.width + spec.apron.reduce((n, a) => n + a.width + 6, 0);
  const standStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: standRight - blockWidth - camLeft.value * PX_PER_FURLONG * par }],
  }));
  const indexes = Array.from({ length: tiles }, (_, i) => i);
  // A big day's crowd has a few people jumping: one shared beat for all of them.
  const bob = useSharedValue(0);
  useEffect(() => {
    if (!spec.jumping) {
      bob.value = 0;
      return;
    }
    bob.value = withRepeat(
      withTiming(1, { duration: 380, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return () => {
      cancelAnimation(bob);
    };
  }, [spec.jumping, bob]);
  return (
    <View style={styles.far} pointerEvents="none">
      <View style={[styles.farTiles, { width: FAR_TILE * tiles }]}>
        {indexes.map((i) => (
          <FarTileSlot key={i} index={i} tiles={tiles} camLeft={camLeft} spec={spec} bob={bob} />
        ))}
      </View>
      <Animated.View style={[styles.stand, standStyle]}>
        {spec.stand.width > 0 ? <StandBlock spec={spec} bob={bob} /> : null}
      </Animated.View>
    </View>
  );
}

/**
 * One tile of the far strip. The tiles differ (each has its own trees and people), so the
 * strip cannot wrap by a single tile width as it used to: the crowd jumped every 260 px
 * (4 Dec 2026). Each tile now rides round the whole strip on its own, leaving at the left
 * edge and re-entering off the right, so the scenery repeats with the strip's period and
 * nothing moves but the scroll.
 */
function FarTileSlot({
  index,
  tiles,
  camLeft,
  spec,
  bob,
}: {
  index: number;
  tiles: number;
  camLeft: SharedValue<number>;
  spec: SceneSpec;
  bob: SharedValue<number>;
}) {
  const par = VIEW.farParallax;
  const period = tiles * FAR_TILE;
  const style = useAnimatedStyle(() => {
    const px = camLeft.value * PX_PER_FURLONG * par;
    const x = ((((index * FAR_TILE - px) % period) + period) % period) - FAR_TILE;
    return { transform: [{ translateX: x }] };
  });
  return (
    <Animated.View style={[styles.farTileSlot, style]}>
      <FarTile spec={spec} width={FAR_TILE} index={index} bob={bob} />
    </Animated.View>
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
function Stalls({
  t,
  runners,
  sprites,
}: {
  t: SharedValue<number>;
  /** The field: one bay a runner, from the rail (4 Dec 2026). */
  runners: number;
  sprites: boolean;
}) {
  const gateStyle = useAnimatedStyle(() => ({
    opacity: t.value < 0 ? 1 : Math.max(0, 1 - t.value / 0.3),
    transform: [{ translateX: t.value < 0 ? 0 : Math.min(10, t.value * 40) }],
  }));
  // One bay a runner, against the rail, each as deep as a lane; a field bigger than the
  // track's lanes squeezes the bays to fill the width.
  const top = sprites ? SPRITE_TOP : DISC_TOP;
  const bottom = sprites ? SPRITE_BOTTOM : DISC_BOTTOM;
  const lane = (bottom - top) / (LATERAL_SLOTS - 1);
  const count = Math.max(1, runners);
  const bayH = count <= LATERAL_SLOTS ? lane : STALL_H / count;
  const height = Math.min(STALL_H, bayH * count + (sprites ? lane : 0));
  const bays = Array.from({ length: count }, (_, i) => i * (height / count));
  return (
    <View style={[styles.stalls, { height }]} pointerEvents="none">
      {bays.map((top) => (
        <View key={top} style={[styles.bay, { top, height: height / count }]}>
          <View style={styles.bayLower} />
        </View>
      ))}
      <View style={styles.stallRoof} />
      <Animated.View style={[styles.stallGate, gateStyle]}>
        {bays.map((top) => (
          <View
            key={top}
            style={[
              styles.gateLower,
              { top: top + height / count / 2, height: height / count / 2 },
            ]}
          />
        ))}
      </Animated.View>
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
  runners,
  sprites,
  gallops = false,
  strip = GALLOP_STRIP,
}: {
  furlong: number;
  distance: number;
  camLeft: SharedValue<number>;
  scale: SharedValue<number>;
  width: number;
  t: SharedValue<number>;
  runners: number;
  sprites: boolean;
  /** The gallops: no stalls and no winning post; the top of the gallop instead. */
  gallops?: boolean;
  /** The gallop strip's depth. */
  strip?: number;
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
      <View
        style={[
          styles.markerLine,
          isPost && styles.postLine,
          isStart && styles.startLine,
          gallops ? { bottom: VIEW_H - FAR_RAIL_Y - strip } : null,
        ]}
      />
      {isStart && !gallops ? <Stalls t={t} runners={runners} sprites={sprites} /> : null}
      {isPost && !gallops ? (
        <View style={styles.winningPost}>
          <View style={styles.winningPostDisc}>
            <View style={styles.winningPostEye} />
          </View>
        </View>
      ) : null}
      <Label
        color={isPost ? colors.accent : "rgba(255,255,255,0.75)"}
        style={[styles.markerLabel, gallops ? { bottom: VIEW_H - FAR_RAIL_Y - strip + 3 } : null]}
      >
        {isPost
          ? gallops
            ? "Top"
            : "Post"
          : isStart
            ? gallops
              ? "Bottom"
              : "Start"
            : `${left % 1 === 0 ? left : left.toFixed(1)}f`}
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
  ping,
  pingPhase,
  gallops = false,
  strip = GALLOP_STRIP,
  zoom = 1,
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
  ping: SharedValue<number>;
  pingPhase: SharedValue<number>;
  /** The gallops: the runners within the thin strip. */
  gallops?: boolean;
  /** The gallop strip's depth, and the base zoom: larger horses sit lower in a deeper strip. */
  strip?: number;
  zoom?: number;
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
  const loadOrder = runner.variant.loadOrder ?? 0.5;
  const breakDelayShare = runner.variant.breakDelay ?? 0.5;
  // When this horse walks into its stall: spread through the going-in, the last one home with
  // a moment to spare before the gates open.
  const loadAt = -VIEW.goingInS + 0.3 + loadOrder * (VIEW.goingInS - 0.3 - VIEW.loadWalkS - 0.4);
  const waitBehind = LOAD_F + WAIT_SPREAD_F * loadOrder;
  const missedBreak = (events[0] ?? 0) === RACE_EVENT.slow_start;
  // How long after the gates open this horse gets going: a shade for most, longer for one that
  // missed the break; it stands in the stall until then and makes the logged first furlong up.
  const breakDelay = missedBreak ? VIEW.missedBreakS : breakDelayShare * VIEW.breakSpreadS;
  const lineTime = model.lineTimes[index] ?? model.total;
  const afterV = model.afterV[index] ?? 0;
  const strideF = VIEW.strideLengthF * strideScale;
  const top = gallops ? FAR_RAIL_Y + Math.round(12 * zoom) : sprites ? SPRITE_TOP : DISC_TOP;
  const bottom = gallops ? FAR_RAIL_Y + strip - 4 : sprites ? SPRITE_BOTTOM : DISC_BOTTOM;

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
    // Before the Off: standing behind the stalls, then walking into its own at its own time.
    const goingIn = now < 0;
    const walking = goingIn && now >= loadAt && now < loadAt + VIEW.loadWalkS;
    const inStall = goingIn && now >= loadAt + VIEW.loadWalkS;
    // After the Off: in the stall until its break, then making up the logged first furlong.
    const t1 = times[1] ?? 1;
    const atBreak = now >= 0 && now < t1 && breakDelay > 0;
    const heldAtBreak = atBreak && now < breakDelay;
    // The sprites' stride: one per stride length of ground covered, so the tempo follows
    // the speed and never jumps.
    let phase = p / strideF + phaseOffset;
    if (goingIn) {
      if (walking) {
        const u = (now - loadAt) / VIEW.loadWalkS;
        const eased = u * u * (3 - 2 * u);
        p = -waitBehind * (1 - eased);
        phase = (waitBehind * eased) / VIEW.canterStrideF + phaseOffset;
      } else if (inStall) {
        p = 0;
        phase = waitBehind / VIEW.canterStrideF + phaseOffset;
      } else {
        p = -waitBehind;
        phase = phaseOffset;
      }
    } else if (atBreak) {
      const p1 = pos[1] ?? 0;
      const u = heldAtBreak ? 0 : (now - breakDelay) / Math.max(0.1, t1 - breakDelay);
      // From a standstill (5 Dec 2026, when horses slid out of the stalls before their legs got
      // going): u²(2 − u) starts at rest and ends at the furlong's own speed, so the stride, read
      // from the ground covered, picks up with the horse instead of gliding while the pose blends.
      p = p1 * u * u * (2 - u);
      phase = waitBehind / VIEW.canterStrideF + p / strideF + phaseOffset;
    } else if (now > total) {
      const vLine = speedAt(pos, times, total);
      if (now <= tLine) {
        // The winner has finished; this horse is still racing to the line at its last speed.
        p = sampleAt(pos, times, total, false) + vLine * (now - total);
        phase = p / strideF + phaseOffset;
      } else {
        // Past its own line: easing down to a canter, the stride lengthening, from its own
        // speed or that of a slower horse ahead in its lane (model.afterV), never through it.
        const tau = now - tLine;
        p = model.distance_f + easedAfterLine(afterV, tau).dist;
        phase =
          model.distance_f / strideF + phaseOffset + easedPhaseAfterLine(afterV, tau, strideScale);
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
      facingLeft: false,
      standing: (goingIn && !walking) || heldAtBreak,
      pastLine,
    };
  });

  // The gait, the jockey's drive and standing still blend over a few tenths so nothing pops.
  // The draw layer across the track, one per lateral slot, so a horse nearer the camera is
  // always drawn over one further across (4 Dec 2026: four bands left horses in the same band
  // drawn in cloth order, an inside horse over an outside one). Set from the JS side when it
  // changes (a few times a race), since zIndex must never be animated per frame.
  const [layer, setLayer] = useState(0);
  useAnimatedReaction(
    () => Math.round((1 - frame.value.depth) * (LATERAL_SLOTS - 1)),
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
  // The ping from the running order: a ring spreading from the horse and fading, three times.
  const pingStyle = useAnimatedStyle(() => {
    const on = ping.value === index;
    const p = pingPhase.value;
    return {
      opacity: on ? p : 0,
      transform: [{ scale: on ? 1 + (1 - p) * 1.1 : 1 }],
    };
  });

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
        {runner.ours ? <View style={styles.ourGround} /> : null}
        <Animated.View style={[styles.pingSprite, pingStyle]} />
        <RunnerSprite
          pose={pose}
          coat={runner.coat}
          silks={runner.silks}
          number={runner.plainCloth ? null : runner.number}
          ours={runner.ours}
        />
        {runner.ours ? (
          <View style={styles.ourChevronWrap}>
            <View style={styles.ourChevronOutline} />
            <View style={styles.ourChevron} />
          </View>
        ) : null}
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[styles.runner, { width: size, height: size, zIndex: layer }, discWrapStyle]}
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
            borderWidth: 1,
            borderColor: "rgba(0,0,0,0.45)",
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
      <Animated.View
        style={[
          styles.pingDisc,
          { left: -8, top: -8, width: size + 16, height: size + 16, borderRadius: half + 8 },
          pingStyle,
        ]}
      />
      {runner.ours ? (
        <View style={[styles.ourChevronWrap, { left: half - 11 }]}>
          <View style={styles.ourChevronOutline} />
          <View style={styles.ourChevron} />
        </View>
      ) : null}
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
  farTileSlot: { position: "absolute", left: 0, bottom: 0 },
  stand: { position: "absolute", left: 0, bottom: FAR_RAIL_Y - FAR_GROUND_Y },
  track: {
    position: "absolute",
    top: FAR_RAIL_Y,
    left: 0,
    right: 0,
    height: NEAR_RAIL_Y - FAR_RAIL_Y + RAIL,
    overflow: "hidden",
  },
  trackShade: { position: "absolute", top: 0, left: 0, right: 0, height: 56 },
  /** Below the gallop strip: open heath, a shade darker than the turf. */
  heath: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#4a7d3a",
  },
  flash: { backgroundColor: "#ffffff" },
  loading: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#0f1a12",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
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
  postLine: { width: 2, backgroundColor: "rgba(255,255,255,0.9)" },
  startLine: { width: 2, backgroundColor: "rgba(255,255,255,0.8)" },
  // The winning post: a lollipop, a white stick with a red disc and a white circle in it.
  winningPost: {
    position: "absolute",
    left: -1,
    top: FAR_RAIL_Y - 40,
    width: 3,
    height: 40,
    backgroundColor: "#f6f3ec",
    alignItems: "center",
  },
  winningPostDisc: {
    position: "absolute",
    top: -8,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#d7262c",
    borderWidth: 3,
    borderColor: "#d7262c",
    alignItems: "center",
    justifyContent: "center",
  },
  winningPostEye: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#ffffff" },
  markerLabel: { position: "absolute", bottom: VIEW_H - NEAR_RAIL_Y + 3, left: 5 },
  // Our runner (4 Dec 2026, replacing an orange ring that did nothing): a patch of the accent
  // on the ground under the horse and a chevron riding above it.
  ourGround: {
    position: "absolute",
    left: SPRITE_W * 0.18,
    bottom: 0,
    width: SPRITE_W * 0.64,
    height: 7,
    borderRadius: 4,
    backgroundColor: "rgba(255,169,76,0.55)",
  },
  ourChevronWrap: {
    position: "absolute",
    top: -22,
    left: SPRITE_W / 2 - 11,
    width: 22,
    height: 16,
  },
  ourChevronOutline: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderTopWidth: 16,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "#1a1410",
  },
  ourChevron: {
    position: "absolute",
    top: 1,
    left: 3,
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 11,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: colors.accentBright,
  },
  pingSprite: {
    position: "absolute",
    bottom: -5,
    left: SPRITE_W / 2 - 22,
    width: 44,
    height: 16,
    borderRadius: 22,
    borderWidth: 2.5,
    borderColor: colors.accentBright,
  },
  pingDisc: { position: "absolute", borderWidth: 2.5, borderColor: colors.accentBright },
  stalls: {
    position: "absolute",
    left: -STALL_W + 8,
    top: FAR_RAIL_Y + 2,
    width: STALL_W,
    height: STALL_H,
  },
  // The stalls (4 Dec 2026): dark green bays with the lower half padded solid and the top half
  // open, a thin roof rail, and the front gates on the right that swing away at the Off.
  stallRoof: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -2,
    height: 2,
    backgroundColor: STALL_GREEN_LIGHT,
  },
  bay: {
    position: "absolute",
    left: 0,
    right: 0,
    borderWidth: 1,
    borderColor: STALL_GREEN,
    justifyContent: "flex-end",
  },
  bayLower: { height: "50%", backgroundColor: STALL_GREEN },
  stallGate: {
    position: "absolute",
    right: -3,
    top: 0,
    bottom: 0,
    width: 3,
  },
  gateLower: {
    position: "absolute",
    left: 0,
    right: 0,
    backgroundColor: STALL_GREEN_LIGHT,
    borderTopWidth: 1,
    borderTopColor: "#f4f1ea",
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
