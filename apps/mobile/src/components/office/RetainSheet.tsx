import {
  type Call,
  type Jockey,
  monthsLeft,
  retainerBand,
  retainerOptions,
  retainersOf,
  standingOf,
} from "@stable/sim";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  OptionPill,
  Pane,
  space,
  type,
} from "../../ui";

const STANDING: Record<ReturnType<typeof standingOf>, string> = {
  elite: "Elite: a championship rider",
  good: "Good: a reliable top-flight rider",
  journeyman: "Journeyman",
  apprentice: "Apprentice",
};

/**
 * Retain a jockey (DESIGN.md §7 "Booking a jockey", retainers; 5 Dec 2026): first or second
 * call to 31 December, the fee within the agent's band, one round: yes, a counter, or no.
 */
export function RetainSheet({
  jockey,
  visible,
  onClose,
}: {
  jockey: Jockey;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const offer = useWorldStore((s) => s.offerRetainer);
  const takeCounter = useWorldStore((s) => s.acceptRetainerCounter);
  const { calls, why } = world ? retainerOptions(world, jockey.id) : { calls: [], why: null };
  const firstCall: Call = calls[0] ?? "second";
  const [call, setCall] = useState<Call>(firstCall);
  const band = retainerBand(jockey, call);
  const [fee, setFee] = useState<number>(band[1]);
  const [answer, setAnswer] = useState<
    { kind: "counter"; fee: number; reason: string } | { kind: "declined"; reason: string } | null
  >(null);
  useEffect(() => {
    if (!visible) return;
    setCall(firstCall);
    setFee(retainerBand(jockey, firstCall)[1]);
    setAnswer(null);
  }, [visible, jockey, firstCall]);
  if (!world) return null;
  const months = monthsLeft(world.current_date);
  const held = retainersOf(jockey, world.current_date).map((r) => {
    const yard = world.stables.find((s) => s.id === r.stable_id)?.name ?? "a yard";
    return `${r.call === "first" ? "First" : "Second"} call: ${yard}`;
  });
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>Retain a jockey</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {jockey.first_name} {jockey.last_name}
            </DisplayText>
            <Caption>{STANDING[standingOf(jockey)]}</Caption>
            {held.length > 0 ? <Caption>{held.join(" · ")}</Caption> : null}
          </View>
          {calls.length === 0 ? (
            <BodyText color={colors.textSoft}>{why}</BodyText>
          ) : (
            <>
              <Label>Call</Label>
              <View style={styles.pills}>
                {calls.map((c) => (
                  <OptionPill
                    key={c}
                    label={c === "first" ? "First call" : "Second call"}
                    selected={call === c}
                    onPress={() => {
                      setCall(c);
                      setFee(retainerBand(jockey, c)[1]);
                      setAnswer(null);
                    }}
                  />
                ))}
              </View>
              <Caption>
                {call === "first"
                  ? "Rides every runner of ours they can do the weight for."
                  : "Rides for us when their first-call yard doesn't need them."}
                {why ? ` ${why}` : ""}
              </Caption>
              <Label>Fee for the season</Label>
              <View style={styles.pills}>
                {[band[0], Math.round((band[0] + band[1]) / 200) * 100, band[1], band[2]].map(
                  (f) => (
                    <OptionPill
                      key={f}
                      label={formatMoney(f)}
                      selected={fee === f}
                      onPress={() => {
                        setFee(f);
                        setAnswer(null);
                      }}
                    />
                  ),
                )}
              </View>
              <Caption>
                {formatMoney(Math.round(fee / 12 / 100) * 100)} a month ·{" "}
                {formatMoney(Math.round(((fee / 12) * months) / 100) * 100)} to the end of December
              </Caption>
              {answer ? (
                <Pane
                  paddingVertical={8}
                  paddingHorizontal={12}
                  leftBorder={colors.accent}
                  contentStyle={styles.gap}
                >
                  <BodyText size={13} italic>
                    "{answer.reason}"
                  </BodyText>
                  {answer.kind === "counter" ? (
                    <Button
                      label={`Accept ${formatMoney(answer.fee)}`}
                      height={40}
                      onPress={() => {
                        takeCounter(jockey.id, call);
                        showToast("Retainer signed", `${jockey.last_name} · ${call} call`);
                        onClose();
                      }}
                    />
                  ) : null}
                </Pane>
              ) : null}
            </>
          )}
          <View style={styles.buttons}>
            <Button
              label={answer ? "Walk away" : "Close"}
              variant="secondary"
              flex
              height={44}
              onPress={onClose}
            />
            {calls.length > 0 && !answer ? (
              <Button
                label={`Offer ${formatMoney(fee)}`}
                flex
                height={44}
                onPress={() => {
                  const r = offer(jockey.id, call, fee);
                  if (r.kind === "accepted") {
                    showToast("Retainer signed", `${jockey.last_name} · ${call} call`);
                    onClose();
                  } else setAnswer(r);
                }}
              />
            ) : null}
          </View>
        </Pane>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: 10 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  buttons: { flexDirection: "row", gap: 8 },
  gap: { gap: 8 },
});
