import {
  eligibilityContext,
  type Horse,
  isEligible,
  previewBuildUp,
  targetOf,
  VERDICT_WORDS,
} from "@stable/sim";
import { useMemo } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatShortDate } from "../../lib/format";
import { ageSex, flatMark, typeCode } from "../../lib/horse";
import type { RaceContext } from "../../lib/racecard";
import { raceTitle, shortTrackName } from "../../lib/races";
import { usePlayerHorses } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  NumberText,
  Pane,
  space,
  type,
} from "../../ui";

interface TargetSheetProps {
  ctx: RaceContext;
  visible: boolean;
  onClose: () => void;
}

/**
 * Aim a horse at this race (DESIGN.md §6 "Aim at"): our eligible horses, a tap aims one,
 * a tap on one already aimed here drops it. No money moves; entering is still the
 * player's, when the time comes.
 */
export function TargetSheet({ ctx, visible, onClose }: TargetSheetProps) {
  const insets = useSafeAreaInsets();
  const horses = usePlayerHorses();
  const currentDate = useWorldStore((s) => s.world?.current_date ?? "");
  const world = useWorldStore((s) => s.world);
  const setTarget = useWorldStore((s) => s.setTarget);
  const rows = useMemo(
    () =>
      !visible
        ? []
        : horses
            .filter((h) => h.status !== "retired")
            .map((horse) => ({
              horse,
              here: targetOf(horse) === ctx.race.id,
              elsewhere: targetOf(horse) !== null && targetOf(horse) !== ctx.race.id,
              result: isEligible(
                horse,
                ctx.race,
                world
                  ? eligibilityContext(world, ctx.fixture.date)
                  : { raceDate: ctx.fixture.date },
              ),
              // Would it be fit in time? (5 Dec 2026: no Aim for one that won't make it.)
              verdict: world
                ? (previewBuildUp(world, horse.id, ctx.race.id)?.verdict ?? null)
                : null,
            }))
            .filter((r) => r.result.eligible || r.here),
    [visible, horses, world, ctx],
  );

  const pick = (horse: Horse, here: boolean) => {
    setTarget(horse.id, here ? null : ctx.race.id);
    showToast(
      here ? `Target dropped · ${horse.name}` : `Aimed · ${horse.name}`,
      `${raceTitle(ctx.race)} · ${shortTrackName(ctx.track.name)} ${formatShortDate(ctx.fixture.date)}`,
    );
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>Aim a horse at</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {raceTitle(ctx.race)}
            </DisplayText>
            <Caption>
              {formatShortDate(ctx.fixture.date)} · {shortTrackName(ctx.track.name)} · the assistant
              builds the horse up to the day; you still enter it.
            </Caption>
          </View>
          <ScrollView style={styles.list} bounces={false}>
            {rows.length === 0 ? (
              <BodyText color={colors.muted} style={styles.empty}>
                None of your horses can run in this race.
              </BodyText>
            ) : null}
            {rows.map(({ horse, here, elsewhere, verdict }, i) => {
              const short = verdict === "short" && !here;
              return (
                <Pressable
                  key={horse.id}
                  accessibilityRole="button"
                  disabled={short}
                  onPress={() => pick(horse, here)}
                  android_ripple={{ color: "rgba(255,255,255,0.08)" }}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.pressed,
                    i === rows.length - 1 && styles.last,
                  ]}
                >
                  <View style={styles.text}>
                    <DisplayText size={type.numberMd} weight={700} numberOfLines={1}>
                      {horse.name}
                    </DisplayText>
                    <Caption numberOfLines={1}>
                      {ageSex(horse, currentDate)} · {typeCode(horse)} · fitness{" "}
                      {Math.round(horse.state.fitness)}
                      {verdict ? ` · ${VERDICT_WORDS[verdict].toLowerCase()}` : ""}
                      {elsewhere && !short ? " · aimed elsewhere; this replaces it" : ""}
                    </Caption>
                  </View>
                  <NumberText value={flatMark(horse)} size={type.numberMd} style={styles.mark} />
                  <DisplayText
                    size={type.numberSm}
                    weight={700}
                    color={here ? colors.accent : short ? colors.bad : colors.good}
                    align="right"
                    style={styles.status}
                  >
                    {here ? "Aimed · drop" : short ? "Won't make it" : "Aim"}
                  </DisplayText>
                </Pressable>
              );
            })}
          </ScrollView>
          <Button label="Close" variant="secondary" height={44} onPress={onClose} />
        </Pane>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: 12 },
  list: { maxHeight: 360 },
  empty: { paddingVertical: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
  text: { flex: 1, minWidth: 0 },
  mark: { width: 36, textAlign: "right" },
  status: { width: 84 },
});
