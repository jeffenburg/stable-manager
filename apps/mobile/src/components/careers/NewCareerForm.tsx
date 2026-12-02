import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { randomSeed } from "../../lib/saves";
import { useWorldStore } from "../../state/world-store";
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
  TextField,
  type,
} from "../../ui";

/**
 * New career (DESIGN.md §14 "Careers screen"): name the stable, take the
 * random seed or type one under Advanced, and start on the generated world.
 */
export function NewCareerForm({ onBack }: { onBack: () => void }) {
  const newCareer = useWorldStore((s) => s.newCareer);
  const [name, setName] = useState("");
  const [seed, setSeed] = useState(() => randomSeed(Math.random()));
  const [advanced, setAdvanced] = useState(false);
  const canStart = seed.trim().length > 0;

  return (
    <Screen>
      <View style={styles.header}>
        <DisplayText size={13} weight={700} uppercase tracking={0.12} color={colors.accent}>
          New career
        </DisplayText>
        <DisplayText
          size={type.screenTitleLong}
          weight={800}
          uppercase
          tracking={0.01}
          style={shadow.text}
        >
          Your stable
        </DisplayText>
      </View>
      <Pane padding={14} contentStyle={styles.body}>
        <TextField
          label="Stable name"
          value={name}
          onChangeText={setName}
          placeholder="Leave blank to keep the yard's name"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={40}
          returnKeyType="done"
        />
        <BodyText size={13} color={colors.textSoft}>
          You take over the smallest yard in the generated world: two horses in twelve boxes, a
          season of racing ahead.
        </BodyText>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: advanced }}
          onPress={() => setAdvanced((a) => !a)}
          style={styles.advancedRow}
        >
          <Label>Advanced</Label>
          <Caption color={colors.faint}>Seed {seed}</Caption>
          <Ionicons
            name={advanced ? "chevron-up" : "chevron-down"}
            size={16}
            color={colors.faint}
          />
        </Pressable>
        {advanced ? (
          <View style={styles.seedRow}>
            <View style={styles.seedField}>
              <TextField
                label="Seed"
                value={seed}
                onChangeText={setSeed}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={32}
              />
            </View>
            <View style={styles.seedButton}>
              <Button
                label="Random"
                variant="secondary"
                height={44}
                onPress={() => setSeed(randomSeed(Math.random()))}
              />
            </View>
            <Caption style={styles.seedNote}>
              The same seed always makes the same world. 42 is the test world.
            </Caption>
          </View>
        ) : null}
      </Pane>

      <View style={styles.buttons}>
        <Button label="Back" variant="secondary" flex onPress={onBack} />
        <Button
          label="Start"
          flex
          disabled={!canStart}
          onPress={() => void newCareer({ name, seed })}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 4 },
  body: { gap: 12 },
  advancedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 32,
    justifyContent: "flex-end",
  },
  seedRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 8 },
  seedField: { flex: 1, minWidth: 140 },
  seedButton: { paddingBottom: 0 },
  seedNote: { width: "100%" },
  buttons: { flexDirection: "row", gap: 8 },
});
