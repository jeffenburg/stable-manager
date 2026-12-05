import { type SilksSpec, silksHex } from "@stable/sim";
import { memo, type ReactNode } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Circle, Path, Polygon } from "react-native-svg";
import { COAT_PALETTE, type Coat, type Pose } from "../../lib/gallop";
import { colors, fontFamily } from "../../ui";

/**
 * The procedural runner (DESIGN.md §8 "Third pass", docs/design/sprites/README.md): a
 * side-on horse and jockey facing right, built from parts in a 64 × 44 logical box and
 * posed by joint angles. Every moving part is an Animated.View rotated about its joint on
 * the UI thread; the shapes inside are static (plain views and tiny SVGs) and never
 * re-render, so sixteen runners cost sixteen sets of transforms a frame and no more.
 * Stylised: solid fills, no outlines, no eyes, a strong silhouette.
 */
export const SPRITE_W = 64;
export const SPRITE_H = 44;
/** Where the chest is along the box: the race view puts the logged position here. */
export const SPRITE_FRONT = 56;

// Geometry, logical px, y down, ground at y = 44. Facing right.
const BODY = { x: 18, y: 14, w: 32, h: 14 };
const SHOULDER = { x: 45, y: 17 }; // neck pivot
const NECK = { w: 12, len: 19, base: 52, poll: 8 }; // base: degrees forward of vertical; poll: width at the top
const HEAD = { w: 9, len: 14, base: 100, pivot: 5 }; // relative to the neck, degrees forward; pivot: px down the head box
const TAIL = { x: 19, y: 15, w: 6, len: 15, base: 38 }; // base: degrees back of vertical
const HIND_HIP = { x: 25, y: 24 };
const FORE_HIP = { x: 45, y: 24 };
const LEG = { upperW: 5, upperLen: 9, lowerW: 3.4, lowerLen: 9, hoofH: 2.5 };
const SEAT = { x: 35, y: 13 }; // jockey pivot
const JOCKEY = { torsoW: 6, torsoLen: 11, base: 58, helmetR: 4, armW: 2.4, armLen: 9, legLen: 7 };
const CLOTH = { x: 29, y: 17, w: 11, h: 7 };

export interface RunnerSpriteProps {
  pose: SharedValue<Pose>;
  coat: Coat;
  silks: SilksSpec | null;
  /** The saddlecloth's number; null for a plain cloth. */
  number: number | null;
  ours: boolean;
  /** Logical px → screen px. */
  scale?: number;
  /** A tint for the whole runner (the far side of the track draws a touch darker); 0..1 of black over it. */
  style?: ViewStyle;
}

type AngleKey = keyof Pose;

/**
 * A part that rotates about its top-centre (hanging parts) or bottom-centre (parts that
 * stand up from a joint), placed with that pivot at (x, y) in the parent's frame. `sign` maps the pose's convention onto screen rotation: a part that
 * hangs DOWN swings its foot forward with an anticlockwise (negative) rotation; a part
 * that points UP tips forward with a clockwise (positive) one.
 */
function Joint({
  pose,
  pick,
  base,
  sign,
  x,
  y,
  w,
  h,
  pivot = "top",
  children,
}: {
  pose: SharedValue<Pose>;
  pick: AngleKey;
  base: number;
  sign: 1 | -1;
  x: number;
  y: number;
  w: number;
  h: number;
  pivot?: "top" | "bottom";
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${base + sign * pose.value[pick]}deg` }],
  }));
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: x - w / 2,
          top: pivot === "top" ? y : y - h,
          width: w,
          height: h,
          transformOrigin: pivot === "top" ? "50% 0%" : "50% 100%",
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Upper and lower segment with a hoof, hanging from a hip or shoulder. */
function Leg({
  pose,
  upper,
  lower,
  x,
  y,
  colour,
}: {
  pose: SharedValue<Pose>;
  upper: AngleKey;
  lower: AngleKey;
  x: number;
  y: number;
  colour: string;
}) {
  const { upperW, upperLen, lowerW, lowerLen, hoofH } = LEG;
  return (
    <Joint pose={pose} pick={upper} base={0} sign={-1} x={x} y={y} w={upperW} h={upperLen + 1}>
      <View style={[styles.fill, { backgroundColor: colour, borderRadius: upperW / 2 }]} />
      <Joint
        pose={pose}
        pick={lower}
        base={0}
        sign={-1}
        x={upperW / 2}
        y={upperLen - 1}
        w={lowerW}
        h={lowerLen + hoofH}
      >
        <View
          style={[
            styles.fill,
            { backgroundColor: colour, borderRadius: lowerW / 2, height: lowerLen + 1 },
          ]}
        />
        <View
          style={[
            styles.abs,
            {
              left: -0.6,
              top: lowerLen,
              width: lowerW + 1.2,
              height: hoofH,
              backgroundColor: "#141210",
              borderRadius: 1,
            },
          ]}
        />
      </Joint>
    </Joint>
  );
}

export const RunnerSprite = memo(function RunnerSprite({
  pose,
  coat,
  silks,
  number,
  ours,
  scale = 1,
  style,
}: RunnerSpriteProps) {
  const palette = COAT_PALETTE[coat];
  const bodyColour = silks ? silksHex(silks.body_colour) : colors.label;
  const sleeveColour = silks ? silksHex(silks.sleeve_colour) : colors.label;
  const capColour = silks ? silksHex(silks.cap_colour) : colors.label;

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pose.value.bodyY }, { rotate: `${pose.value.bodyRot}deg` }],
  }));
  const jockeyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pose.value.jockeyY }],
  }));

  return (
    <View
      style={[{ width: SPRITE_W * scale, height: SPRITE_H * scale }, style]}
      pointerEvents="none"
    >
      <Animated.View
        style={[
          styles.abs,
          { left: 0, top: 0, width: SPRITE_W, height: SPRITE_H, transformOrigin: "0% 0%" },
          { transform: [{ scale }] },
        ]}
      >
        <Animated.View style={[styles.abs, styles.box, bodyStyle]}>
          {/* Far legs first, so the body covers them. */}
          <Leg
            pose={pose}
            upper="fhU"
            lower="fhL"
            x={HIND_HIP.x + 2}
            y={HIND_HIP.y}
            colour={palette.far}
          />
          <Leg
            pose={pose}
            upper="ffU"
            lower="ffL"
            x={FORE_HIP.x + 2}
            y={FORE_HIP.y}
            colour={palette.far}
          />
          {/* Tail from the rump, sweeping back. */}
          <Joint
            pose={pose}
            pick="tail"
            base={TAIL.base}
            sign={1}
            x={TAIL.x}
            y={TAIL.y}
            w={TAIL.w}
            h={TAIL.len}
          >
            <Svg width={TAIL.w} height={TAIL.len} viewBox={`0 0 ${TAIL.w} ${TAIL.len}`}>
              <Path
                d={`M${TAIL.w / 2 - 1.5} 0h3c2 4 3 8 2 ${TAIL.len}l-2.5-3-2.5 3c-1-7 0-11 0-${TAIL.len}z`}
                fill={palette.points}
              />
            </Svg>
          </Joint>
          {/* Body: a deep capsule. */}
          <View
            style={[
              styles.abs,
              {
                left: BODY.x,
                top: BODY.y,
                width: BODY.w,
                height: BODY.h,
                borderRadius: BODY.h / 2,
                backgroundColor: palette.body,
              },
            ]}
          />
          {/* Near legs. */}
          <Leg
            pose={pose}
            upper="nhU"
            lower="nhL"
            x={HIND_HIP.x}
            y={HIND_HIP.y}
            colour={palette.body}
          />
          <Leg
            pose={pose}
            upper="nfU"
            lower="nfL"
            x={FORE_HIP.x}
            y={FORE_HIP.y}
            colour={palette.body}
          />
          {/* Neck, pointing up and forward from the shoulder, with the head hung off its end. */}
          <Joint
            pose={pose}
            pick="neck"
            base={NECK.base}
            sign={-1}
            x={SHOULDER.x}
            y={SHOULDER.y}
            w={NECK.w}
            h={NECK.len}
            pivot="bottom"
          >
            {/* Broad at the shoulder, narrowing a little to the poll, the mane a dark strip up the back. */}
            <Svg width={NECK.w} height={NECK.len} viewBox={`0 0 ${NECK.w} ${NECK.len}`}>
              <Polygon
                points={`0,${NECK.len} ${NECK.w},${NECK.len} ${(NECK.w + NECK.poll) / 2},0 ${(NECK.w - NECK.poll) / 2},0`}
                fill={palette.body}
              />
              <Polygon
                points={`0,${NECK.len} 2.6,${NECK.len} ${(NECK.w - NECK.poll) / 2 + 1.6},0 ${(NECK.w - NECK.poll) / 2},0`}
                fill={palette.points}
              />
            </Svg>
          </Joint>
          <NeckHead pose={pose} palette={palette} />
          {/* Saddlecloth with the number; ours in the accent (the ring was dropped 4 Dec 2026). */}
          <View
            style={[
              styles.abs,
              styles.cloth,
              {
                left: CLOTH.x,
                top: CLOTH.y,
                width: CLOTH.w,
                height: CLOTH.h,
                borderColor: "transparent",
                backgroundColor: ours ? colors.accent : undefined,
              },
            ]}
          >
            {number !== null ? (
              <Text style={styles.number} allowFontScaling={false}>
                {number}
              </Text>
            ) : null}
          </View>
          {/* The jockey, crouched over the withers. */}
          <Animated.View style={[styles.abs, styles.box, jockeyStyle]}>
            <Joint
              pose={pose}
              pick="jockeyLean"
              base={JOCKEY.base}
              sign={-1}
              x={SEAT.x}
              y={SEAT.y}
              w={JOCKEY.torsoW}
              h={JOCKEY.torsoLen}
              pivot="bottom"
            >
              <View style={[styles.fill, { backgroundColor: bodyColour, borderRadius: 2 }]} />
              {/* Helmet at the top of the torso. */}
              <View
                style={[
                  styles.abs,
                  {
                    left: JOCKEY.torsoW / 2 - JOCKEY.helmetR,
                    top: -JOCKEY.helmetR * 1.4,
                    width: JOCKEY.helmetR * 2,
                    height: JOCKEY.helmetR * 2,
                    borderRadius: JOCKEY.helmetR,
                    backgroundColor: capColour,
                  },
                ]}
              />
              {/* Arm from the shoulder down and forward to the reins; it pumps when pushed. */}
              <Joint
                pose={pose}
                pick="arm"
                base={-93}
                sign={1}
                x={JOCKEY.torsoW / 2}
                y={2}
                w={JOCKEY.armW}
                h={JOCKEY.armLen}
              >
                <View style={[styles.fill, { backgroundColor: sleeveColour, borderRadius: 1.2 }]} />
              </Joint>
            </Joint>
            {/* Leg: thigh forward and down from the seat, boot at the end. */}
            <View
              style={[
                styles.abs,
                {
                  left: SEAT.x - 1,
                  top: SEAT.y - 1,
                  width: 3,
                  height: JOCKEY.legLen,
                  borderRadius: 1.5,
                  backgroundColor: "#f1ebe0",
                  transformOrigin: "50% 0%",
                  transform: [{ rotate: "-28deg" }],
                },
              ]}
            >
              <View
                style={[
                  styles.abs,
                  {
                    left: -0.5,
                    top: JOCKEY.legLen - 1,
                    width: 4,
                    height: 3.5,
                    borderRadius: 1,
                    backgroundColor: "#141210",
                  },
                ]}
              />
            </View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
});

/** The head hangs off the neck's end: the same two angles composed, with ears on top. */
function NeckHead({
  pose,
  palette,
}: {
  pose: SharedValue<Pose>;
  palette: { body: string; points: string };
}) {
  // The head follows the neck: place it at the neck's end for the current neck angle, then
  // add its own angle. Both read from the pose each frame; the maths is a few sines.
  const style = useAnimatedStyle(() => {
    const neckDeg = NECK.base - pose.value.neck;
    const rad = (neckDeg * Math.PI) / 180;
    // The neck's far end, rotating about the shoulder: up (−y) tilted forward (+x).
    const endX = SHOULDER.x + Math.sin(rad) * NECK.len;
    const endY = SHOULDER.y - Math.cos(rad) * NECK.len;
    return {
      // Placed by translation, never by left/top: those are layout props and a layout per
      // frame per horse is what took the race view to 7 fps on the new architecture.
      transform: [
        { translateX: endX - HEAD.w / 2 },
        { translateY: endY - HEAD.pivot },
        { rotate: `${neckDeg - HEAD.base - pose.value.head}deg` },
      ],
    };
  });
  const h = HEAD.len + HEAD.pivot;
  const cx = HEAD.w / 2;
  return (
    <Animated.View
      style={[
        styles.abs,
        { left: 0, top: 0, width: HEAD.w, height: h, transformOrigin: `${cx}px ${HEAD.pivot}px` },
        style,
      ]}
    >
      <Svg width={HEAD.w} height={h} viewBox={`0 0 ${HEAD.w} ${h}`}>
        {/* One ear, short, just behind the poll; the far one shows as a sliver. */}
        <Polygon
          points={`${cx - 2.6},${HEAD.pivot - 2} ${cx - 1.4},${HEAD.pivot - 5.2} ${cx},${HEAD.pivot - 2.2}`}
          fill={palette.points}
        />
        <Polygon
          points={`${cx + 0.2},${HEAD.pivot - 2.4} ${cx + 1.2},${HEAD.pivot - 4.6} ${cx + 2.2},${HEAD.pivot - 2.2}`}
          fill={palette.points}
        />
        {/* The poll: a round joint that overlaps the neck's end at any angle, so the throat never opens. */}
        <Circle cx={cx} cy={HEAD.pivot} r={cx} fill={palette.body} />
        {/* The head: full width at the poll, a straight nose tapering to a rounded muzzle. */}
        <Path
          d={`M0 ${HEAD.pivot}h${HEAD.w}l-1.6 ${HEAD.len - 2.5}q-2.9 3 -5.8 0L0 ${HEAD.pivot}z`}
          fill={palette.body}
        />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  box: { left: 0, top: 0, width: SPRITE_W, height: SPRITE_H },
  fill: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 },
  cloth: {
    backgroundColor: "#f6f1e8",
    borderRadius: 1.5,
    borderWidth: 1.2,
    alignItems: "center",
    justifyContent: "center",
  },
  number: {
    fontFamily: fontFamily.displayHeavy,
    fontSize: 6,
    lineHeight: 7,
    color: "#141210",
    includeFontPadding: false,
  },
});
