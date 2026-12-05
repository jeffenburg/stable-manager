import { type Horse, horseNameProblem, suggestHorseNames, tidyHorseName } from "@stable/sim";
import { useEffect, useMemo, useState } from "react";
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
  OptionPill,
  Pane,
  space,
  TextField,
  type,
} from "../../ui";

/**
 * Name one of ours (DESIGN.md §11 "Naming", 4 Dec 2026): a text field with the registry's
 * rules checked as you type, five suggestions (the first from the sire's and dam's names) and
 * More for a fresh five. A horse is named once.
 */
export function NameSheet({
  horse,
  visible,
  onClose,
}: {
  horse: Horse;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const nameHorse = useWorldStore((s) => s.nameHorse);
  const [text, setText] = useState("");
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (visible) {
      setText("");
      setRound(0);
    }
  }, [visible]);
  const suggestions = useMemo(
    () => (world ? suggestHorseNames(world, horse, round) : []),
    [world, horse, round],
  );
  if (!world) return null;
  const tidy = tidyHorseName(text);
  const problem = text.trim().length === 0 ? null : horseNameProblem(world, tidy, horse.id);
  const word = horse.sex === "filly" || horse.sex === "mare" ? "filly" : "colt";
  const him = word === "filly" ? "her" : "him";
  const submit = () => {
    const r = nameHorse(horse.id, tidy);
    if (r.ok) {
      showToast(`Named · ${tidy}`, `The ${horse.name}`);
      onClose();
    }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>Name the {word}</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={2}>
              {horse.name}
            </DisplayText>
            <Caption>
              By {horse.sire_text} out of {horse.dam_text}
            </Caption>
          </View>
          <TextField
            label="Name"
            value={text}
            onChangeText={setText}
            placeholder="Up to 18 letters and spaces"
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={24}
            returnKeyType="done"
          />
          <View style={styles.counter}>
            <Caption color={problem ? colors.warn : colors.muted}>
              {problem ?? (tidy.length > 0 ? "Free to use" : "Letters and spaces, no repeats")}
            </Caption>
            <Caption color={tidy.length > 18 ? colors.warn : colors.muted}>
              {tidy.length}/18
            </Caption>
          </View>
          <View>
            <Label>Suggestions</Label>
            <View style={styles.suggestions}>
              {suggestions.map((s) => (
                <OptionPill key={s} label={s} selected={tidy === s} onPress={() => setText(s)} />
              ))}
              <OptionPill label="More ›" selected={false} onPress={() => setRound((r) => r + 1)} />
            </View>
          </View>
          <BodyText size={12} color={colors.textSoft}>
            A name is for good: once registered it stays with {him} and no other horse can have it.
          </BodyText>
          <View style={styles.buttons}>
            <Button label="Not now" variant="secondary" flex height={44} onPress={onClose} />
            <Button
              label={tidy.length > 0 ? `Name ${him} ${tidy}` : `Name ${him}`}
              flex
              height={44}
              disabled={tidy.length === 0 || problem !== null}
              onPress={submit}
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
  content: { gap: 12 },
  counter: { flexDirection: "row", justifyContent: "space-between", marginTop: -6 },
  suggestions: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 6 },
  buttons: { flexDirection: "row", gap: 8 },
});
