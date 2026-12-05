import { REGIMES, type Regime, type RegimeKind, type WorkGallop } from "@stable/sim";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  Pane,
  Pill,
  space,
  type,
} from "../../ui";

const ORDER: RegimeKind[] = [
  "box_rest",
  "easy",
  "routine",
  "work",
  "strong_work",
  "swimming",
  "away_day",
  "turned_out",
];
const GALLOPS: ReadonlyArray<{ key: WorkGallop; label: string; hint: string }> = [
  { key: "sprint", label: "Sprint", hint: "Sharp work over five; speed." },
  { key: "sustained", label: "Sustained", hint: "A steady seven furlongs; stamina and cruising." },
  { key: "uphill", label: "Uphill", hint: "Up the hill; stamina, easier on legs." },
];

interface RegimeSheetProps {
  visible: boolean;
  horseName: string;
  current: Regime;
  injured: boolean;
  onChange: (regime: Regime) => void;
  onClose: () => void;
}

/** The regime sheet: each regime with its one-line effect, the current one marked, gallop type for work. */
export function RegimeSheet({
  visible,
  horseName,
  current,
  injured,
  onChange,
  onClose,
}: RegimeSheetProps) {
  const insets = useSafeAreaInsets();
  const isWork = current.kind === "work" || current.kind === "strong_work";
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>Regime</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {horseName}
            </DisplayText>
            {injured ? <Caption color={colors.warn}>Injured: box rest until sound.</Caption> : null}
          </View>
          <View>
            {ORDER.map((kind, i) => {
              const spec = REGIMES[kind];
              const selected = current.kind === kind;
              const disabled = injured && kind !== "box_rest";
              return (
                <Pressable
                  key={kind}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => onChange({ kind, gallop: current.gallop })}
                  android_ripple={{ color: "rgba(255,255,255,0.08)" }}
                  style={({ pressed }) => [
                    styles.row,
                    selected && styles.selected,
                    pressed && styles.pressed,
                    i === ORDER.length - 1 && styles.last,
                  ]}
                >
                  <View style={styles.code}>
                    <Pill label={spec.code} variant={selected ? "accent" : "dark"} />
                  </View>
                  <View style={styles.text}>
                    <BodyText weight={600} color={disabled ? colors.faint : colors.text}>
                      {spec.label}
                    </BodyText>
                    <Caption numberOfLines={2}>{spec.effect}</Caption>
                  </View>
                  {selected ? (
                    <DisplayText size={type.numberSm} weight={700} color={colors.accent}>
                      Now
                    </DisplayText>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {isWork ? (
            <View style={styles.gallops}>
              <Label>Gallop</Label>
              <View style={styles.chips}>
                {GALLOPS.map((g) => (
                  <Pressable
                    key={g.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: current.gallop === g.key }}
                    onPress={() => onChange({ kind: current.kind, gallop: g.key })}
                    style={styles.chip}
                  >
                    <Pill label={g.label} variant={current.gallop === g.key ? "accent" : "glass"} />
                  </Pressable>
                ))}
              </View>
              <Caption>{GALLOPS.find((g) => g.key === current.gallop)?.hint ?? ""}</Caption>
            </View>
          ) : null}
          <Button label="Done" height={44} onPress={onClose} />
        </Pane>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: space[3] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  selected: { backgroundColor: lines.ourTint },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
  code: { width: 40 },
  text: { flex: 1, minWidth: 0 },
  gallops: { gap: 6 },
  chips: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  chip: { minHeight: 32, justifyContent: "center" },
});
