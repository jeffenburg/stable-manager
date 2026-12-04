import { Ionicons } from "@expo/vector-icons";
import { formatLengths, silksFor } from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../../../components/PlayerHeader";
import { MomentBanner, momentShows } from "../../../components/racing/MomentBanner";
import { Silks } from "../../../components/Silks";
import { formatMoney, formatShortDate } from "../../../lib/format";
import { raceContext } from "../../../lib/racecard";
import { distanceLabel, raceTitle, shortTrackName } from "../../../lib/races";
import { placingLabel, unsaddlingFor } from "../../../lib/unsaddling";
import { useWorldStore } from "../../../state/world-store";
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
} from "../../../ui";

/**
 * The unsaddling (DESIGN.md §14 "Live race", decided 3 Dec 2026): where the result leads
 * when one of ours has run, instead of the yard. Our horse's silks large and its placing
 * larger still, the margin and who to, the money and what reaches the yard, the
 * assistant's debrief in his voice, the owner's line, and the horse afterwards in plain
 * words. One block per runner of ours.
 */
export default function UnsaddlingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const data = useMemo(() => {
    if (!world || !id) return null;
    const ctx = raceContext(world, id);
    if (!ctx) return null;
    return { ctx, rows: unsaddlingFor(world, id) };
  }, [world, id]);

  if (!world || !data) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Nothing to unsaddle here.</BodyText>
        </Pane>
      </Screen>
    );
  }
  const { ctx, rows } = data;
  const { race, track, fixture } = ctx;
  const first = rows[0];
  const anyWin = rows.some((r) => r.run.position === 1);

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {first ? (
            <Button
              label={first.horse.name}
              variant="secondary"
              flex
              onPress={() =>
                router.push({ pathname: "/horse/[id]", params: { id: first.horse.id } })
              }
            />
          ) : null}
          <Button label="Back to the yard" flex onPress={() => router.replace("/(tabs)")} />
        </View>
      }
    >
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to the result"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleText}>
          <DisplayText
            size={15}
            weight={700}
            uppercase
            tracking={0.06}
            color={colors.textSoft}
            style={shadow.text}
            numberOfLines={2}
          >
            {shortTrackName(track.name)} · {distanceLabel(race)} · {raceTitle(race)}
          </DisplayText>
          <DisplayText size={type.screenTitleLong} weight={800} uppercase style={shadow.text}>
            {anyWin ? "Winner's enclosure" : "Unsaddling"}
          </DisplayText>
          <Caption>{formatShortDate(fixture.date)}</Caption>
        </View>
      </View>

      {rows.length === 0 ? (
        <Pane padding={14}>
          <BodyText>None of ours ran in this race.</BodyText>
        </Pane>
      ) : null}

      {rows.map((row, i) => {
        const won = row.run.position === 1;
        const placed = row.run.position <= 3;
        const tone = won ? colors.accent : placed ? colors.good : colors.textSoft;
        const silks = silksFor(world, row.horse);
        const marginWords =
          row.margin < 0.05
            ? "a dead heat"
            : row.margin < 1
              ? formatLengths(row.margin)
              : `${formatLengths(row.margin)} length${row.margin < 1.4 ? "" : "s"}`;
        const against = row.against
          ? won
            ? `by ${marginWords} from ${row.against}`
            : `${marginWords} behind ${row.against}`
          : "";
        const money =
          row.prizeGross === 0
            ? "No prize money"
            : row.own
              ? `${formatMoney(row.prizeToYard)} to us, after the jockey's share`
              : `${formatMoney(row.prizeGross)} to ${row.ownerName ?? "the owner"} · ${formatMoney(row.prizeToYard)} to the yard`;
        return (
          <Animated.View
            key={row.horse.id}
            entering={FadeInDown.delay(120 + i * 160).duration(420)}
            style={styles.block}
          >
            {row.moment && momentShows(row.moment) ? <MomentBanner moment={row.moment} /> : null}
            <Pane padding={16} contentStyle={styles.hero}>
              <View style={styles.heroRow}>
                {silks ? <Silks spec={silks} size={72} /> : null}
                <View style={styles.heroText}>
                  <DisplayText size={48} weight={800} uppercase tracking={0.01} color={tone}>
                    {placingLabel(row.run.position)}
                  </DisplayText>
                  <Caption>
                    {won ? "" : `of ${row.run.runners} · `}
                    {against}
                  </Caption>
                </View>
              </View>
              <View>
                <DisplayText size={22} weight={800} uppercase tracking={0.02} numberOfLines={2}>
                  {row.horse.name}
                </DisplayText>
                <Caption>
                  {row.jockey ? `${row.jockey} · ` : ""}
                  {row.run.phrase}
                </Caption>
              </View>
              <BodyText size={type.row} color={row.prizeGross > 0 ? colors.good : colors.muted}>
                {money}
              </BodyText>
            </Pane>

            {row.debrief ? (
              <Pane paddingVertical={10} paddingHorizontal={12} leftBorder={colors.accent}>
                <Label>{row.assistantName ?? "The yard"}</Label>
                <BodyText size={type.row} italic>
                  {row.debrief}
                </BodyText>
              </Pane>
            ) : null}

            {row.ownerLine && row.ownerName ? (
              <Pane paddingVertical={10} paddingHorizontal={12} leftBorder={colors.muted}>
                <Label>{row.ownerName}</Label>
                <BodyText size={type.row} italic>
                  "{row.ownerLine}"
                </BodyText>
              </Pane>
            ) : null}

            <Pane paddingVertical={10} paddingHorizontal={12}>
              <Label>Afterwards</Label>
              <BodyText size={type.row}>
                {row.condition}
                {row.sharpened
                  ? ` The run will have sharpened ${row.horse.sex === "filly" || row.horse.sex === "mare" ? "her" : "him"} up.`
                  : ""}
                {row.run.staff_note ? ` ${row.run.staff_note}` : ""}
              </BodyText>
            </Pane>
          </Animated.View>
        );
      })}

      <Button
        label="Race card"
        variant="secondary"
        height={40}
        onPress={() => router.replace({ pathname: "/race/[id]", params: { id: race.id } })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 4, paddingVertical: 6 },
  back: { paddingVertical: 4, paddingRight: 4 },
  titleText: { flex: 1, gap: 2 },
  block: { gap: space[2], marginBottom: space[2] },
  hero: { gap: space[3] },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  heroText: { flex: 1, minWidth: 0 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
