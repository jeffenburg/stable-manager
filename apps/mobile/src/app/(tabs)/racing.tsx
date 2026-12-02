import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { EntriesCalendar } from "../../components/racing/EntriesCalendar";
import { FilterSheet } from "../../components/racing/FilterSheet";
import { RaceList } from "../../components/racing/RaceList";
import {
  activeFilterCount,
  DEFAULT_FILTERS,
  distancesIn,
  filterRaces,
  groupByDate,
  type RaceFilters,
  tracksIn,
  upcomingRaces,
} from "../../lib/races";
import { usePlayerHorses } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  Button,
  Caption,
  colors,
  DisplayText,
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const [view, setView] = useState<"races" | "entries">("races");
  const { fixture } = useLocalSearchParams<{ fixture?: string }>();

  // Home's "Local this week" opens one meeting: the finder narrowed to that fixture.
  useEffect(() => {
    if (!fixture) return;
    setFilters({ ...DEFAULT_FILTERS, fixtureId: fixture });
    setView("races");
  }, [fixture]);

  const all = useMemo(
    () => (world ? upcomingRaces(world, world.current_date, horses) : []),
    [world, horses],
  );
  const tracks = useMemo(() => tracksIn(all), [all]);
  const distances = useMemo(() => distancesIn(all), [all]);
  const filtered = useMemo(() => filterRaces(all, filters), [all, filters]);
  const groups = useMemo(() => groupByDate(filtered, world ?? undefined), [filtered, world]);

  if (!world) return null;
  const active = activeFilterCount(filters);
  const goingTerms = world.jurisdictions[0]?.going_terms ?? { turf: [], aw: [] };

  const views = [
    { key: "races", label: "Races" },
    { key: "entries", label: "My entries" },
  ] as const;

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
        <View style={styles.right}>
          {view === "races" ? (
            <Button
              label={active > 0 ? `Filter · ${active}` : "Filter"}
              variant={active > 0 ? "primary" : "secondary"}
              height={40}
              icon={
                <Ionicons
                  name="options-outline"
                  size={18}
                  color={active > 0 ? colors.onAccent : colors.text}
                />
              }
              onPress={() => setSheetOpen(true)}
            />
          ) : null}
        </View>
      </View>
      <TabStrip items={views} value={view} onChange={setView} align="left" />
      {filters.fixtureId ? (
        <Caption style={shadow.text}>
          One meeting · {filtered.length} races · clear it from Filter
        </Caption>
      ) : null}
    </View>
  );

  return (
    <Screen header={<PlayerHeader />} topInset={false} scroll={false}>
      {view === "races" ? (
        <RaceList groups={groups} header={header} goingTerms={goingTerms} />
      ) : (
        <View style={styles.calendar}>
          {header}
          <EntriesCalendar world={world} onOpenDay={() => setView("races")} />
        </View>
      )}
      <FilterSheet
        visible={sheetOpen}
        filters={filters}
        tracks={tracks}
        distances={distances}
        onChange={setFilters}
        onClose={() => setSheetOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingBottom: space[3], gap: space[3] },
  calendar: { flex: 1, gap: space[3] },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  right: { alignItems: "flex-end", gap: 6 },
});
