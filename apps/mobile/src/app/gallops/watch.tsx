import { type SilksColour, type SilksSpec, silksHex } from "@stable/sim";

/** Helmets by lane: near side, then middle or far side. */
const HELMETS: SilksColour[] = ["red", "yellow", "light blue"];
const HELMET_WORDS = ["red helmet", "yellow helmet", "blue helmet"];

/** What a work rider wears: a dark jacket and a coloured helmet cover. */
function ridingGear(helmet: SilksColour): SilksSpec {
  return {
    body: "plain",
    body_colour: "dark blue",
    body_colour_2: "black",
    sleeves: "plain",
    sleeve_colour: "dark blue",
    cap: "plain",
    cap_colour: helmet,
  };
}

import { useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RaceView, type RaceViewHandle } from "../../components/racing/RaceView";
import { coatFor, runnerVariant } from "../../lib/gallop";
import { replayModel, SURFACE_COLOUR } from "../../lib/replay";
import { usePrefsStore } from "../../state/prefs-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  Pane,
  Screen,
  shadow,
  space,
  type,
} from "../../ui";

/**
 * Watching the gallop (DESIGN.md §6, 5 Dec 2026): the race view dressed as the gallops (no
 * stand, no crowd, no post), the horses in our silks with their numbers, then the work
 * rider's verdict. The picture is not kept; the report is in the inbox.
 */
export default function WatchGallopScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const gallop = useWorldStore((s) => s.gallop);
  const showSprites = usePrefsStore((s) => s.showSprites);
  const view = useRef<RaceViewHandle>(null);
  const [done, setDone] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);

  const data = useMemo(() => {
    if (!world || !gallop) return null;
    // Riding-out gear (5 Dec 2026): dark jackets, a different helmet colour in each lane.
    const horses = gallop.log.runners.map((id) => world.horses.find((h) => h.id === id));
    return {
      model: replayModel(gallop.log),
      names: horses.map((h, i) => h?.name ?? `No ${i + 1}`),
      runners: horses.map((h, i) => ({
        number: i + 1,
        name: h?.name ?? "",
        colour: silksHex(HELMETS[i] ?? "white"),
        silks: ridingGear(HELMETS[i] ?? "white"),
        coat: coatFor(h?.id ?? `No ${i + 1}`),
        variant: runnerVariant(
          h?.id ?? `No ${i + 1}`,
          h?.perceived_attributes.constitution.mean ?? 50,
        ),
        ours: false,
        plainCloth: true,
      })),
    };
  }, [world, gallop]);

  if (!gallop || !data) return null;
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/yard"));
  const [headline, ...rest] = gallop.report.split("\n\n");

  return (
    <Screen
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {done ? (
            <Button label="Back to the gallops" flex height={48} onPress={close} />
          ) : (
            <>
              <Button
                label={speed === 1 ? "2×" : "1×"}
                variant="secondary"
                height={48}
                onPress={() => setSpeed(speed === 1 ? 2 : 1)}
              />
              <Button
                label="Skip to the top"
                variant="secondary"
                flex
                height={48}
                onPress={() => view.current?.skip()}
              />
            </>
          )}
        </View>
      }
    >
      <View style={styles.title}>
        <DisplayText
          size={13}
          weight={700}
          uppercase
          tracking={0.12}
          color={colors.accent}
          style={shadow.text}
        >
          On the gallops
        </DisplayText>
        <DisplayText size={type.headline} weight={800} style={shadow.text}>
          {headline}
        </DisplayText>
      </View>

      <Pane paddingVertical={8} paddingHorizontal={8}>
        <RaceView
          ref={view}
          model={data.model}
          runners={data.runners}
          surfaceColour={SURFACE_COLOUR.turf}
          prestige={1}
          scene={{
            seed: `gallops/${world?.player?.region ?? "x"}`,
            prestige: 1,
            crowd: 0,
            gallops: true,
          }}
          playing
          speed={speed}
          showSprites={showSprites}
          straightOff
          // Twice the size (7 Dec 2026): who's cruising, who's being pushed along.
          zoom={2}
          onLine={() => setDone(true)}
        />
        <View style={styles.legend}>
          {data.names.map((n, i) => (
            <Caption key={n}>
              {gallop.lanes[i] ?? ""} · {HELMET_WORDS[i] ?? ""} · {n}
            </Caption>
          ))}
        </View>
      </Pane>

      {done ? (
        <Animated.View entering={FadeInDown.duration(320)}>
          <Pane
            paddingHorizontal={14}
            paddingVertical={12}
            leftBorder={colors.accent}
            contentStyle={styles.gap}
          >
            <Label>The work rider</Label>
            {rest.map((line) => (
              <BodyText
                key={line}
                size={type.row}
                color={line.startsWith("—") ? colors.muted : colors.text}
              >
                {line}
              </BodyText>
            ))}
            <Caption>The report is in the inbox.</Caption>
          </Pane>
        </Animated.View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { gap: 2, paddingTop: 4 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 6, paddingTop: 6 },
  gap: { gap: 8 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
