import Constants from "expo-constants";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatShortDate } from "../../lib/format";
import { heroPlacement, WELCOME_HERO } from "../../lib/hero";
import { type CareerRow, lastPlayedWords } from "../../lib/saves";
import { APP_ASSETS, BodyText, Button, Caption, colors, fontFamily, shadow } from "../../ui";

/** The entrance (DESIGN.md §14 "Welcome", 3 Dec 2026): a slow push-out, the title, then the buttons. */
const ENTRANCE = {
  zoomFrom: 1.06,
  zoomMs: 1200,
  titleDelayMs: 300,
  titleMs: 520,
  titleRise: 12,
  buttonsDelayMs: 800,
  buttonsMs: 420,
} as const;

/** The gradient over the hero: clear to 45%, then down to the dark at the bottom. */
const HERO_GRADIENT = {
  colors: ["rgba(9,12,10,0)", "rgba(9,12,10,0.88)"] as const,
  locations: [0.45, 1] as const,
};

/**
 * The crest's stamp onto the slot above the title. Empty until the artwork arrives; the
 * sequence already calls it after the title, so the stamp drops in without re-plumbing.
 */
export function stampCrest(_progress: SharedValue<number>, _reducedMotion: boolean): void {
  // Nothing yet: a 96 × 96 slot waits above the title.
}

/**
 * Welcome (DESIGN.md §14 "New career flow"): the first screen on every cold start. The
 * hero under a bottom-heavy gradient, the chrome title, one line of promise,
 * New career and Continue · <last stable>, then the meta line.
 */
export function WelcomeScreen({
  last,
  count,
  now,
  onNew,
  onContinue,
  onDev,
}: {
  /** The most recently played career, if any. */
  last: CareerRow | null;
  /** How many careers are saved. */
  count: number;
  now: string;
  onNew: () => void;
  onContinue: () => void;
  /** The developer screen, reachable with no career open. */
  onDev?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const version = Constants.expoConfig?.version ?? "dev";
  const reducedMotion = useReducedMotion();
  const [settled, setSettled] = useState(false);

  const placement = useMemo(
    () =>
      heroPlacement({
        imageW: WELCOME_HERO.width,
        imageH: WELCOME_HERO.height,
        screenW,
        screenH,
        focus: WELCOME_HERO.focus,
        target: WELCOME_HERO.target,
        zoom: WELCOME_HERO.zoom,
      }),
    [screenW, screenH],
  );

  const zoom = useSharedValue(reducedMotion ? 1 : ENTRANCE.zoomFrom);
  const titleIn = useSharedValue(0);
  const buttonsIn = useSharedValue(0);
  const crest = useSharedValue(0);

  useEffect(() => {
    zoom.value = reducedMotion
      ? 1
      : withTiming(1, { duration: ENTRANCE.zoomMs, easing: Easing.out(Easing.cubic) });
    titleIn.value = withDelay(
      ENTRANCE.titleDelayMs,
      withTiming(1, { duration: ENTRANCE.titleMs, easing: Easing.out(Easing.cubic) }),
    );
    buttonsIn.value = withDelay(
      ENTRANCE.buttonsDelayMs,
      withTiming(1, { duration: ENTRANCE.buttonsMs }),
    );
    stampCrest(crest, reducedMotion);
    const t = setTimeout(() => setSettled(true), ENTRANCE.buttonsDelayMs + ENTRANCE.buttonsMs);
    return () => clearTimeout(t);
  }, [reducedMotion, zoom, titleIn, buttonsIn, crest]);

  // A tap anywhere skips to the settled state.
  const skip = () => {
    if (settled) return;
    for (const v of [zoom, titleIn, buttonsIn]) cancelAnimation(v);
    zoom.value = 1;
    titleIn.value = 1;
    buttonsIn.value = 1;
    setSettled(true);
  };

  const heroStyle = useAnimatedStyle(() => ({ transform: [{ scale: zoom.value }] }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleIn.value,
    transform: [{ translateY: reducedMotion ? 0 : (1 - titleIn.value) * ENTRANCE.titleRise }],
  }));
  const buttonsStyle = useAnimatedStyle(() => ({ opacity: buttonsIn.value }));

  return (
    <View style={styles.root} onTouchStart={skip}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.heroClip, heroStyle]}>
        <Image
          source={APP_ASSETS.welcomeHero}
          contentFit="fill"
          transition={0}
          style={{
            position: "absolute",
            left: placement.left,
            top: placement.top,
            width: placement.width,
            height: placement.height,
          }}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>
      <LinearGradient
        colors={[...HERO_GRADIENT.colors]}
        locations={[...HERO_GRADIENT.locations]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={styles.content}>
        <View style={styles.spacer} />
        <Animated.View style={[styles.titleBlock, titleStyle]}>
          {/* Room for the game crest when the artwork lands: a 96 px square, empty for now. */}
          <View style={styles.logoSlot} accessibilityElementsHidden />
          <ChromeTitle lines={["Stable", "Manager"]} />
          <BodyText color={colors.textSoft} style={[styles.promise, shadow.text]}>
            Twelve boxes, a rented yard and a licence. Everything else you have to earn.
          </BodyText>
        </Animated.View>
        <Animated.View style={[styles.buttons, buttonsStyle]}>
          <Button label="New career" height={52} onPress={onNew} />
          {last ? (
            <Button
              label={`Continue · ${last.name}`}
              variant="secondary"
              height={52}
              onPress={onContinue}
              accessibilityLabel={
                count > 1 ? `Continue, ${count} careers saved` : `Continue ${last.name}`
              }
            />
          ) : null}
        </Animated.View>
        <Animated.View
          style={[styles.meta, { paddingBottom: Math.max(insets.bottom, 18) }, buttonsStyle]}
        >
          <Caption style={shadow.text}>
            {last
              ? `Last played ${lastPlayedWords(last.updated_at, now)} · ${formatShortDate(last.current_date)}${count > 1 ? ` · ${count} careers` : ""}`
              : "No careers on this phone yet"}
          </Caption>
          {onDev ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Developer screen"
              hitSlop={12}
              onPress={onDev}
            >
              <Caption style={shadow.text}>Dev · v{version} ›</Caption>
            </Pressable>
          ) : (
            <Caption style={shadow.text}>v{version}</Caption>
          )}
        </Animated.View>
      </View>
    </View>
  );
}

/** The title's colours: a bone-gold face, a dark outline, a hard burnt-orange drop. */
const CHROME = {
  face: "#f4e6c6",
  outline: "#1a1410",
  drop: "#c96a1c",
  outlinePx: 2,
  /** How far the drop reaches down: a solid extrusion, one copy per pixel (6 Dec 2026, was 3). */
  dropPx: 8,
} as const;
const DROP_OFFSETS: readonly number[] = Array.from({ length: CHROME.dropPx }, (_, i) => i + 1);
const OUTLINE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

/**
 * "STABLE MANAGER" as a display treatment built from layered text: the face over a dark
 * outline (eight offset copies) over a hard drop in the burnt orange, extruded solid
 * eight pixels down. A masked gradient face is the full treatment once a mask view is in the
 * project; the solid bone-gold face is the design's stated fallback, never a flat title.
 */
function ChromeTitle({ lines }: { lines: readonly string[] }) {
  const text = lines.join("\n").toUpperCase();
  return (
    <View style={styles.chrome} accessibilityRole="header" accessibilityLabel={lines.join(" ")}>
      {DROP_OFFSETS.map((dy) => (
        <Text
          key={`drop${dy}`}
          style={[styles.chromeText, styles.chromeLayer, { color: CHROME.drop, top: dy }]}
          aria-hidden
        >
          {text}
        </Text>
      ))}
      {OUTLINE_OFFSETS.map(([dx, dy]) => (
        <Text
          key={`${dx},${dy}`}
          style={[
            styles.chromeText,
            styles.chromeLayer,
            { color: CHROME.outline, left: dx * CHROME.outlinePx, top: dy * CHROME.outlinePx },
          ]}
          aria-hidden
        >
          {text}
        </Text>
      ))}
      <Text style={[styles.chromeText, { color: CHROME.face }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  heroClip: { overflow: "hidden" },
  content: { flex: 1, paddingHorizontal: 24 },
  spacer: { flex: 1 },
  titleBlock: { gap: 6 },
  logoSlot: { width: 96, height: 96, marginBottom: 14 },
  // The drop hangs below the face's box; pad by what it gained so the promise keeps its gap.
  chrome: { alignSelf: "flex-start", paddingBottom: CHROME.dropPx - 3 },
  chromeText: {
    fontFamily: fontFamily.displayHeavy,
    fontSize: 60,
    lineHeight: 56,
    letterSpacing: 0.6,
    includeFontPadding: false,
  },
  chromeLayer: { position: "absolute", left: 0, top: 0 },
  promise: { maxWidth: 300, marginTop: 8 },
  buttons: { gap: 10, marginTop: 28 },
  meta: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 18,
  },
});
