import { type SilksSpec, silksHex } from "@stable/sim";
import { memo, type ReactNode } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Path, Polygon } from "react-native-svg";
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

// Geometry, logical px, y down, ground at y = 44. Facing right.
const BODY = { x: 18, y: 14, w: 32, h: 14 };
const SHOULDER = { x: 45, y: 17 }; // neck pivot
const NECK = { w: 10, len: 19, base: 52 }; // base: degrees forward of vertical
const HEAD = { w: 8, len: 14, base: 100 }; // relative to the neck, degrees forward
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
  number: number;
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
  points,
}: {
  pose: SharedValue<Pose>;
  upper: AngleKey;
  lower: AngleKey;
  x: number;
  y: number;
  colour: string;
  points: string;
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
            { backgroundColor: points, borderRadius: lowerW / 2, height: lowerLen + 1 },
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
            points={palette.points}
          />
          <Leg
            pose={pose}
            upper="ffU"
            lower="ffL"
            x={FORE_HIP.x + 2}
            y={FORE_HIP.y}
            colour={palette.far}
            points={palette.points}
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
            points={palette.points}
          />
          <Leg
            pose={pose}
            upper="nfU"
            lower="nfL"
            x={FORE_HIP.x}
            y={FORE_HIP.y}
            colour={palette.body}
            points={palette.points}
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
            {/* Broad at the shoulder, narrowing to the poll, the mane a dark strip up the back. */}
            <Svg width={NECK.w} height={NECK.len} viewBox={`0 0 ${NECK.w} ${NECK.len}`}>
              <Polygon
                points={`0,${NECK.len} ${NECK.w},${NECK.len} ${NECK.w - 2.5},0 2.5,0`}
                fill={palette.body}
              />
              <Polygon points={`0,${NECK.len} 2.2,${NECK.len} 3.6,1 2.5,0`} fill={palette.points} />
            </Svg>
          </Joint>
          <NeckHead pose={pose} palette={palette} />
          {/* Saddlecloth with the number; ours ringed in the accent. */}
          <View
            style={[
              styles.abs,
              styles.cloth,
              {
                left: CLOTH.x,
                top: CLOTH.y,
                width: CLOTH.w,
                height: CLOTH.h,
                borderColor: ours ? colors.accent : "transparent",
              },
            ]}
          >
            <Text style={styles.number} allowFontScaling={false}>
              {number}
            </Text>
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
      left: endX - HEAD.w / 2,
      top: endY,
      transform: [{ rotate: `${neckDeg - HEAD.base - pose.value.head}deg` }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        { width: HEAD.w, height: HEAD.len + 3, transformOrigin: "50% 0%" },
        style,
      ]}
    >
      <Svg width={HEAD.w} height={HEAD.len + 3} viewBox={`0 0 ${HEAD.w} ${HEAD.len + 3}`}>
        {/* Ears: two small blades at the poll. */}
        <Polygon points={`1.2,3 2.4,0 3.4,3`} fill={palette.points} />
        <Polygon points={`4,3 5.2,0.4 6.2,3`} fill={palette.points} />
        {/* The head: broad at the poll, tapering to the muzzle. */}
        <Path d={`M0 3h${HEAD.w}l-1.2 ${HEAD.len - 2}q-2.8 2.4 -5.4 0L0 3z`} fill={palette.body} />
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
