import { formatLengths, type SilksSpec } from "@stable/sim";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { formatMoney } from "../../lib/format";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  Pane,
  space,
  type,
} from "../../ui";
import { Silks } from "../Silks";

/**
 * The result, flashed in over the live race once the field has eased down (DESIGN.md
 * §14 "Live race", 3 Dec 2026): the winner large with its silks, jockey, margin and time,
 * then every runner in finishing order, scrollable, with silks, jockey, the margin to the
 * horse in front and the prize. A tap outside or Close dismisses it and leaves the result
 * panel underneath.
 */
export function ResultFlash({
  visible,
  onClose,
  onShown,
  title,
  order,
  lengths,
  names,
  silks,
  jockeys,
  ours,
  time,
  prizes,
}: {
  visible: boolean;
  onClose: () => void;
  /** The card is on screen (the live view can fold now). */
  onShown?: () => void;
  title: string;
  order: readonly number[];
  lengths: readonly number[];
  names: readonly string[];
  silks: readonly (SilksSpec | null)[];
  jockeys: readonly string[];
  ours: ReadonlySet<number>;
  time: number;
  prizes: readonly number[];
}) {
  const winner = order[0];
  const second = order[1];
  if (winner === undefined) return null;
  const margin = lengths[1] ?? 0;
  const marginWords =
    margin < 0.05
      ? "a dead heat"
      : margin < 1
        ? formatLengths(margin)
        : `${formatLengths(margin)} length${margin < 1.4 ? "" : "s"}`;
  const winnerSilks = silks[winner] ?? null;
  const ourWin = ours.has(winner);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={onShown}
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss the result">
        <Animated.View entering={ZoomIn.duration(320)} style={styles.centre}>
          <Pressable onPress={() => undefined}>
            <Pane padding={16} contentStyle={styles.content}>
              <View>
                <Label color={ourWin ? colors.accent : undefined}>
                  {ourWin ? "We won it" : "Result"}
                </Label>
                <Caption numberOfLines={2}>{title}</Caption>
              </View>

              <Animated.View entering={FadeIn.delay(120).duration(300)} style={styles.winner}>
                {winnerSilks ? <Silks spec={winnerSilks} size={64} /> : null}
                <View style={styles.winnerText}>
                  <DisplayText
                    size={26}
                    weight={800}
                    uppercase
                    tracking={0.02}
                    color={ourWin ? colors.accent : colors.text}
                    numberOfLines={2}
                  >
                    {winner + 1}. {names[winner]}
                  </DisplayText>
                  {jockeys[winner] ? <Caption>{jockeys[winner]}</Caption> : null}
                  <BodyText size={type.row} color={colors.textSoft}>
                    {second === undefined
                      ? `Won in ${formatClock(time)}`
                      : `Won by ${marginWords} from ${names[second]} · ${formatClock(time)}`}
                  </BodyText>
                  {(prizes[0] ?? 0) > 0 ? (
                    <Caption color={colors.good}>{formatMoney(prizes[0] ?? 0)}</Caption>
                  ) : null}
                </View>
              </Animated.View>

              {/* Our runners that did not win: the placing large, under the winner. */}
              {order
                .map((runner, place) => ({ runner, place }))
                .filter(({ runner, place }) => place > 0 && ours.has(runner))
                .map(({ runner, place }) => {
                  const spec = silks[runner] ?? null;
                  const behind = lengths[place] ?? 0;
                  const behindWords =
                    behind < 1
                      ? formatLengths(behind)
                      : `${formatLengths(behind)} length${behind < 1.4 ? "" : "s"}`;
                  return (
                    <Animated.View
                      key={runner}
                      entering={FadeIn.delay(220).duration(300)}
                      style={styles.oursBlock}
                    >
                      <DisplayText
                        size={34}
                        weight={800}
                        uppercase
                        color={place < 3 ? colors.good : colors.accent}
                      >
                        {ordinalLabel(place + 1)}
                      </DisplayText>
                      {spec ? <Silks spec={spec} size={40} framed={false} /> : null}
                      <View style={styles.flex}>
                        <DisplayText
                          size={type.numberMd}
                          weight={800}
                          color={colors.accent}
                          numberOfLines={1}
                        >
                          {runner + 1}. {names[runner]}
                        </DisplayText>
                        <Caption numberOfLines={1}>
                          Ours · of {order.length} · {behindWords} behind
                          {jockeys[runner] ? ` · ${jockeys[runner]}` : ""}
                        </Caption>
                        {(prizes[place] ?? 0) > 0 ? (
                          <Caption color={colors.good}>{formatMoney(prizes[place] ?? 0)}</Caption>
                        ) : null}
                      </View>
                    </Animated.View>
                  );
                })}

              <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                {order.map((runner, place) => {
                  if (place === 0) return null;
                  const mine = ours.has(runner);
                  const gap = (lengths[place] ?? 0) - (lengths[place - 1] ?? 0);
                  const spec = silks[runner] ?? null;
                  return (
                    <View
                      key={runner}
                      style={[
                        styles.row,
                        mine && styles.ourRow,
                        place === order.length - 1 && styles.last,
                      ]}
                    >
                      <DisplayText
                        size={type.numberMd}
                        weight={800}
                        color={place < 3 ? colors.text : colors.muted}
                        style={styles.place}
                      >
                        {String(place + 1)}
                      </DisplayText>
                      {spec ? (
                        <Silks spec={spec} size={26} framed={false} />
                      ) : (
                        <View style={styles.noSilks} />
                      )}
                      <View style={styles.flex}>
                        <DisplayText
                          size={type.numberMd}
                          weight={700}
                          color={mine ? colors.accent : colors.text}
                          numberOfLines={1}
                        >
                          {runner + 1}. {names[runner]}
                        </DisplayText>
                        {jockeys[runner] ? (
                          <Caption numberOfLines={1}>{jockeys[runner]}</Caption>
                        ) : null}
                      </View>
                      <View style={styles.right}>
                        <DisplayText
                          size={type.numberSm}
                          weight={700}
                          color={colors.label}
                          align="right"
                        >
                          {formatLengths(gap)}
                        </DisplayText>
                        {(prizes[place] ?? 0) > 0 ? (
                          <Caption color={mine ? colors.accent : colors.good} align="right">
                            {formatMoney(prizes[place] ?? 0)}
                          </Caption>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </ScrollView>

              <Button label="Close" variant="secondary" height={40} onPress={onClose} />
            </Pane>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

function ordinalLabel(position: number): string {
  const v = position % 100;
  const suffix =
    v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][position % 10 > 3 ? 0 : position % 10];
  return `${position}${suffix}`;
}

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(5,8,6,0.78)",
    justifyContent: "center",
    paddingHorizontal: space[4],
  },
  centre: { width: "100%" },
  content: { gap: space[3] },
  winner: { flexDirection: "row", gap: 14, alignItems: "center" },
  oursBlock: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: lines.ourTint,
  },
  winnerText: { flex: 1, gap: 2, minWidth: 0 },
  list: { maxHeight: 300 },
  listContent: { paddingVertical: 2 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  ourRow: { backgroundColor: lines.ourTint },
  last: { borderBottomWidth: 0 },
  place: { width: 20 },
  noSilks: { width: 26, height: 26 },
  flex: { flex: 1, minWidth: 0 },
  right: { alignItems: "flex-end", minWidth: 56, gap: 1 },
});
