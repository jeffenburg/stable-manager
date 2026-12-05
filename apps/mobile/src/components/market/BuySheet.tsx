import type { Horse } from "@stable/sim";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { ageSex, flatMark, typeCode } from "../../lib/horse";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import { BodyText, Button, Caption, colors, DisplayText, Label, Pane, space, type } from "../../ui";

interface BuySheetProps {
  horse: Horse;
  yardName: string;
  visible: boolean;
  onClose: () => void;
}

/**
 * Buying from the private sales (DESIGN.md §12): the price, the balance after it, the box
 * it takes, and that the horse becomes the player's own. The sim does the checks.
 */
export function BuySheet({ horse, yardName, visible, onClose }: BuySheetProps) {
  const insets = useSafeAreaInsets();
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  const currentDate = useWorldStore((s) => s.world?.current_date ?? "");
  const buy = useWorldStore((s) => s.buyHorse);
  const [message, setMessage] = useState<string | null>(null);
  const price = horse.value;
  const balance = stable?.balance ?? 0;
  const inYard = horses.filter((h) => h.status !== "retired").length;
  const boxes = stable?.box_count ?? 0;
  const onConfirm = () => {
    const r = buy(horse.id);
    if (r.ok) {
      showToast(`Bought · ${horse.name}`, `${formatMoney(price)} to ${yardName}`);
      onClose();
    } else setMessage(`${r.reason}.`);
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>Buy privately</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {horse.name}
            </DisplayText>
            <Caption>
              {ageSex(horse, currentDate)} · {typeCode(horse)} · OR {flatMark(horse) ?? "—"} · from{" "}
              {yardName}
            </Caption>
          </View>
          <View style={styles.rows}>
            <Row label="Price" value={formatMoney(price)} tone={colors.accent} />
            <Row
              label="Balance after"
              value={formatMoney(balance - price)}
              tone={balance - price < 0 ? colors.warn : undefined}
            />
            <Row
              label="Boxes"
              value={`${inYard + 1} of ${boxes} after`}
              tone={inYard >= boxes ? colors.bad : undefined}
            />
            <Row label="Owner" value="You: you pay the keep and keep every pound it wins" />
          </View>
          {message ? (
            <BodyText size={type.row} color={colors.warn}>
              {message}
            </BodyText>
          ) : null}
          <View style={styles.buttons}>
            <Button label="Not now" variant="secondary" flex height={44} onPress={onClose} />
            <Button label={`Buy for ${formatMoney(price)}`} flex height={44} onPress={onConfirm} />
          </View>
        </Pane>
      </View>
    </Modal>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={styles.row}>
      <Label>{label}</Label>
      <BodyText size={type.row} weight={600} color={tone} style={styles.value}>
        {value}
      </BodyText>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: 12 },
  rows: { gap: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  value: { flex: 1, textAlign: "right" },
  buttons: { flexDirection: "row", gap: 8 },
});
