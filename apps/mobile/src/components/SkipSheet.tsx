import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useWorldStore } from "../state/world-store";
import { BodyText, Button, Label, Pane, space, type } from "../ui";

/**
 * Skip ahead (DESIGN.md §14 "Continue"; 4 Dec 2026): a long press on Continue offers a week
 * or a month. The days run one at a time behind the day overlay, and the skip stops early on a
 * day one of ours runs (the pre-race screen is the way in) or when the vet needs a decision.
 */
export const SKIP_WEEK = 7;
export const SKIP_MONTH = 30;

export function SkipSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const skipDays = useWorldStore((s) => s.skipDays);
  const go = (days: number) => {
    onClose();
    skipDays(days);
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <Label>Skip ahead</Label>
          <BodyText size={type.row}>
            The yard carries on without you. The skip stops early on any day one of ours runs, or
            when the vet needs a decision.
          </BodyText>
          <View style={styles.buttons}>
            <Button label="A week" flex height={44} onPress={() => go(SKIP_WEEK)} />
            <Button label="A month" flex height={44} onPress={() => go(SKIP_MONTH)} />
          </View>
          <Button label="Not now" variant="secondary" height={44} onPress={onClose} />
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
  buttons: { flexDirection: "row", gap: 8 },
});
