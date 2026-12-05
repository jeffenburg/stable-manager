import type { Horse } from "@stable/sim";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  Pane,
  space,
  TextField,
  type,
} from "../../ui";

/**
 * Follow a horse, with the player's own note (DESIGN.md §12 "Following", brief 6.3b §4;
 * built 4 Dec 2026). Opened from a horse's page, a result row's star, the result's offer
 * ("Follow Steel Arrow · beat us by 8L at Kempton") or the column's tip; the reason is
 * pre-filled as the note when there is one. For a horse already followed it edits the note
 * or unfollows.
 */
export function FollowSheet({
  horse,
  reason,
  visible,
  onClose,
}: {
  horse: Horse;
  /** Why it was offered, pre-filled as the note; null when the player chose it. */
  reason?: string | null;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const existing = useWorldStore((s) =>
    s.world?.player?.following.find((f) => f.horse_id === horse.id),
  );
  const followHorse = useWorldStore((s) => s.follow);
  const unfollowHorse = useWorldStore((s) => s.unfollow);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (visible) setNote(existing?.note ?? reason ?? "");
  }, [visible, existing?.note, reason]);
  const save = () => {
    followHorse(horse.id, note.trim(), reason ?? null);
    showToast(existing ? `Note saved · ${horse.name}` : `Following · ${horse.name}`);
    onClose();
  };
  const remove = () => {
    unfollowHorse(horse.id);
    showToast(`Unfollowed · ${horse.name}`);
    onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>{existing ? "Following" : "Follow"}</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {horse.name}
            </DisplayText>
            {existing?.reason || reason ? (
              <Caption>{existing?.reason ?? reason}</Caption>
            ) : (
              <Caption>The office will write when it is declared and when it runs.</Caption>
            )}
          </View>
          <TextField
            label="Your note"
            value={note}
            onChangeText={setNote}
            placeholder="beat us 8L at Kempton, looked a machine"
            maxLength={90}
            autoCapitalize="sentences"
          />
          {existing ? (
            <BodyText size={12} color={colors.muted}>
              Following since {existing.since}.
            </BodyText>
          ) : null}
          <View style={styles.buttons}>
            {existing ? (
              <Button label="Unfollow" variant="secondary" flex height={44} onPress={remove} />
            ) : (
              <Button label="Not now" variant="secondary" flex height={44} onPress={onClose} />
            )}
            <Button label={existing ? "Save note" : "Follow"} flex height={44} onPress={save} />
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
  content: { gap: 12 },
  buttons: { flexDirection: "row", gap: 8 },
});
