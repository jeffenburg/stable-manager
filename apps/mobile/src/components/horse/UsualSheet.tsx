import {
  type Effort,
  type Horse,
  type MoreInstructions,
  type Orders,
  PLAIN_ORDERS,
  type RunningInstruction,
} from "@stable/sim";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Caption, DisplayText, Label, OptionPill, Pane, space, type } from "../../ui";
import { MoreOrders } from "../racing/MoreOrders";

const TACTICS: ReadonlyArray<readonly [RunningInstruction | null, string]> = [
  [null, "Own style"],
  ["make_all", "Make all"],
  ["front_run", "Lead"],
  ["prominent", "Prominent"],
  ["mid_division", "Midfield"],
  ["hold_up", "Hold up"],
];
const EFFORTS: ReadonlyArray<readonly [Effort, string]> = [
  ["look_after", "Look after"],
  ["normal", "Normal"],
  ["all_out", "All out"],
];

/**
 * A horse's usual instructions (DESIGN.md §7 "More instructions"; 5 Dec 2026): applied at
 * declaration whenever a race has none of its own, and changed race by race on the pre-race
 * screen.
 */
export function UsualSheet({
  horse,
  visible,
  onSave,
  onClose,
}: {
  horse: Horse;
  visible: boolean;
  onSave: (orders: Orders | null) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const usual = horse.state.usual;
  const [instructions, setInstructions] = useState<RunningInstruction | null>(
    usual?.instructions ?? null,
  );
  const [effort, setEffort] = useState<Effort>(usual?.effort ?? "normal");
  const [more, setMore] = useState<MoreInstructions>(usual?.more ?? PLAIN_ORDERS);
  useEffect(() => {
    if (!visible) return;
    setInstructions(usual?.instructions ?? null);
    setEffort(usual?.effort ?? "normal");
    setMore(usual?.more ?? PLAIN_ORDERS);
  }, [visible, usual]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>Usual instructions</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {horse.name}
            </DisplayText>
            <Caption>Used at declaration when a race has none of its own.</Caption>
          </View>
          <Label>Tactics</Label>
          <View style={styles.pills}>
            {TACTICS.map(([k, l]) => (
              <OptionPill
                key={l}
                label={l}
                selected={instructions === k}
                onPress={() => setInstructions(k)}
              />
            ))}
          </View>
          <Label>Effort</Label>
          <View style={styles.pills}>
            {EFFORTS.map(([k, l]) => (
              <OptionPill key={k} label={l} selected={effort === k} onPress={() => setEffort(k)} />
            ))}
          </View>
          <MoreOrders value={more} onChange={setMore} startOpen />
          <View style={styles.buttons}>
            <Button
              label={usual ? "Clear them" : "Cancel"}
              variant="secondary"
              flex
              height={44}
              onPress={() => {
                if (usual) onSave(null);
                onClose();
              }}
            />
            <Button
              label="Save"
              flex
              height={44}
              onPress={() => {
                onSave({ instructions, effort, position: null, more });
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
