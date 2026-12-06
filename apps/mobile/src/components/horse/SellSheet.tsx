import { type Horse, SELLING, saleWords } from "@stable/sim";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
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

/**
 * List one of ours for sale (DESIGN.md §12 "Selling one of ours"; 5 Dec 2026): a reserve against
 * the horse's value, how soon each is likely to sell, and List. A listed horse cannot run.
 */
export function SellSheet({
  horse,
  visible,
  onList,
  onClose,
}: {
  horse: Horse;
  visible: boolean;
  onList: (reserve: number) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [share, setShare] = useState<number>(1);
  useEffect(() => {
    if (visible) setShare(1);
  }, [visible]);
  const reserve = Math.round((horse.value * share) / 100) * 100;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>List for sale</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {horse.name}
            </DisplayText>
            <Caption>Market value {formatMoney(horse.value)}</Caption>
          </View>
          <Label>Reserve</Label>
          <View style={styles.pills}>
            {SELLING.reserves.map((s) => (
              <OptionPill
                key={s}
                label={formatMoney(Math.round((horse.value * s) / 100) * 100)}
                selected={share === s}
                onPress={() => setShare(s)}
              />
            ))}
          </View>
          <BodyText size={type.row} color={colors.textSoft}>
            {saleWords(horse.value, reserve)}. The first bid at or above {formatMoney(reserve)} buys
            {horse.sex === "filly" || horse.sex === "mare" ? " her" : " him"}.
          </BodyText>
          <Caption>
            While listed {horse.name} can't run, and any entries come out. You can take the listing
            down at any time.
          </Caption>
          <View style={styles.buttons}>
            <Button label="Not now" variant="secondary" flex height={44} onPress={onClose} />
            <Button
              label={`List at ${formatMoney(reserve)}`}
              flex
              height={44}
              onPress={() => {
                onList(reserve);
                onClose();
              }}
            />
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
});
