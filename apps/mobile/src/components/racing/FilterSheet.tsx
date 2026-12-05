import { formatDistance, type Track } from "@stable/sim";
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AGE_OPTIONS,
  CLASS_BANDS,
  DEFAULT_FILTERS,
  DISTANCE_BANDS,
  RACE_TYPE_GROUPS,
  type RaceFilters,
  shortTrackName,
} from "../../lib/races";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  Pane,
  Pill,
  space,
  TabStrip,
  type,
} from "../../ui";

interface FilterSheetProps {
  visible: boolean;
  filters: RaceFilters;
  tracks: readonly Track[];
  /** Every distance in the list, in furlongs. */
  distances: readonly number[];
  onChange: (f: RaceFilters) => void;
  onClose: () => void;
}

/** The one filter control for the race finder: every filter in a sheet, applied live. */
export function FilterSheet({
  visible,
  filters,
  tracks,
  distances,
  onChange,
  onClose,
}: FilterSheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View style={styles.titleRow}>
            <DisplayText size={type.headline} weight={800} uppercase>
              Filter races
            </DisplayText>
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange(DEFAULT_FILTERS)}
              hitSlop={8}
            >
              <Caption color={colors.accent}>Reset</Caption>
            </Pressable>
          </View>

          <Label>Distance</Label>
          <TabStrip
            items={DISTANCE_BANDS}
            value={filters.distance}
            onChange={(distance) => onChange({ ...filters, distance, exactDistance: null })}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <Chip
              label="Any"
              selected={filters.exactDistance === null}
              onPress={() => onChange({ ...filters, exactDistance: null })}
            />
            {distances.map((d) => (
              <Chip
                key={d}
                label={formatDistance(d)}
                selected={filters.exactDistance === d}
                onPress={() =>
                  onChange({
                    ...filters,
                    distance: "all",
                    exactDistance: filters.exactDistance === d ? null : d,
                  })
                }
              />
            ))}
          </ScrollView>

          <Label>Race type</Label>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {RACE_TYPE_GROUPS.map((g) => (
              <Chip
                key={g.key}
                label={g.label}
                selected={filters.raceType === g.key}
                onPress={() => onChange({ ...filters, raceType: g.key })}
              />
            ))}
          </ScrollView>

          <Label>Age</Label>
          <View style={styles.chips}>
            {AGE_OPTIONS.map((a) => (
              <Chip
                key={a.key}
                label={a.label}
                selected={filters.age === a.key}
                onPress={() => onChange({ ...filters, age: a.key })}
              />
            ))}
          </View>

          <Label>Class</Label>
          <TabStrip
            items={CLASS_BANDS}
            value={filters.classBand}
            onChange={(classBand) => onChange({ ...filters, classBand })}
          />

          <Label>Track</Label>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <Chip
              label="All tracks"
              selected={filters.trackId === null}
              onPress={() => onChange({ ...filters, trackId: null })}
            />
            {tracks.map((t) => (
              <Chip
                key={t.id}
                label={shortTrackName(t.name)}
                selected={filters.trackId === t.id}
                onPress={() =>
                  onChange({ ...filters, trackId: filters.trackId === t.id ? null : t.id })
                }
              />
            ))}
          </ScrollView>

          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <BodyText weight={600}>Open for entries only</BodyText>
              <Caption>Hide races whose entries have closed.</Caption>
            </View>
            <Switch
              value={filters.openOnly}
              onValueChange={(openOnly) => onChange({ ...filters, openOnly })}
              trackColor={{ true: colors.accent, false: "rgba(255,255,255,0.2)" }}
              thumbColor={colors.text}
            />
          </View>

          <Button label="Done" height={44} onPress={onClose} />
        </Pane>
      </View>
    </Modal>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.chip}
    >
      <Pill label={label} variant={selected ? "accent" : "glass"} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: space[2] },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  chips: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  chip: { minHeight: 32, justifyContent: "center" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
  flex: { flex: 1 },
});
