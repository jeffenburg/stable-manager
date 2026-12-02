import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { RaceList } from "../../components/racing/RaceList";
import {
  CLASS_BANDS,
  DEFAULT_FILTERS,
  DISTANCE_BANDS,
  filterRaces,
  groupByDate,
  type RaceFilters,
  shortTrackName,
  tracksIn,
  upcomingRaces,
} from "../../lib/races";
import { usePlayerHorses } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  colors,
  DisplayText,
  NumberText,
  Pill,
  Screen,
  shadow,
  space,
  TabStrip,
  type,
} from "../../ui";

/** Racing: the race finder. Four weeks ahead would be the real window; for now the whole season. */
export default function RacingScreen() {
  const world = useWorldStore((s) => s.world);
  const horses = usePlayerHorses();
  const [filters, setFilters] = useState<RaceFilters>(DEFAULT_FILTERS);

  const all = useMemo(
    () => (world ? upcomingRaces(world, world.current_date, horses) : []),
    [world, horses],
  );
  const tracks = useMemo(() => tracksIn(all), [all]);
  const filtered = useMemo(() => filterRaces(all, filters), [all, filters]);
  const groups = useMemo(() => groupByDate(filtered), [filtered]);

  if (!world) return null;

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <DisplayText
          size={type.screenTitle}
          weight={800}
          uppercase
          tracking={0.01}
          style={shadow.text}
        >
          Racing
        </DisplayText>
        <View style={styles.count}>
          <NumberText value={filtered.length} size={type.headline} style={shadow.text} />
          <DisplayText size={type.sectionTab} color={colors.label} style={shadow.text}>
            {" races"}
          </DisplayText>
        </View>
      </View>
      <TabStrip
        items={DISTANCE_BANDS}
        value={filters.distance}
        onChange={(distance) => setFilters((f) => ({ ...f, distance }))}
      />
      <TabStrip
        items={CLASS_BANDS}
        value={filters.classBand}
        onChange={(classBand) => setFilters((f) => ({ ...f, classBand }))}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip
          label="All tracks"
          selected={filters.trackId === null}
          onPress={() => setFilters((f) => ({ ...f, trackId: null }))}
        />
        {tracks.map((t) => (
          <Chip
            key={t.id}
            label={shortTrackName(t.name)}
            selected={filters.trackId === t.id}
            onPress={() => setFilters((f) => ({ ...f, trackId: f.trackId === t.id ? null : t.id }))}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <Screen header={<PlayerHeader />} topInset={false} scroll={false}>
      <RaceList groups={groups} header={header} />
    </Screen>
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
  header: { gap: space[3], paddingBottom: space[1] },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  count: { flexDirection: "row", alignItems: "baseline" },
  chips: { gap: 6, paddingVertical: 2 },
  chip: { minHeight: 32, justifyContent: "center" },
});
