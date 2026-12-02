import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { FilterSheet } from "../../components/racing/FilterSheet";
import { RaceList } from "../../components/racing/RaceList";
import {
  activeFilterCount,
  DEFAULT_FILTERS,
  filterRaces,
  groupByDate,
  type RaceFilters,
  tracksIn,
  upcomingRaces,
} from "../../lib/races";
import { usePlayerHorses } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import { Button, colors, DisplayText, NumberText, Screen, shadow, space, type } from "../../ui";

/** Racing: the race finder. Four weeks ahead would be the real window; for now the whole season. */
export default function RacingScreen() {
  const world = useWorldStore((s) => s.world);
  const horses = usePlayerHorses();
  const [filters, setFilters] = useState<RaceFilters>(DEFAULT_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);

  const all = useMemo(
    () => (world ? upcomingRaces(world, world.current_date, horses) : []),
    [world, horses],
  );
  const tracks = useMemo(() => tracksIn(all), [all]);
  const filtered = useMemo(() => filterRaces(all, filters), [all, filters]);
  const groups = useMemo(() => groupByDate(filtered, world ?? undefined), [filtered, world]);

  if (!world) return null;
  if (__DEV__) console.log(`[render] racing ${filtered.length} races`);
  const active = activeFilterCount(filters);
  const goingTerms = world.jurisdictions[0]?.going_terms ?? { turf: [], aw: [] };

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
          <View style={styles.count}>
            <NumberText value={filtered.length} size={type.headline} style={shadow.text} />
            <DisplayText size={type.sectionTab} color={colors.label} style={shadow.text}>
              {" races"}
            </DisplayText>
          </View>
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
        </View>
      </View>
    </View>
  );

  return (
    <Screen header={<PlayerHeader />} topInset={false} scroll={false}>
      <RaceList groups={groups} header={header} goingTerms={goingTerms} />
      <FilterSheet
        visible={sheetOpen}
        filters={filters}
        tracks={tracks}
        onChange={setFilters}
        onClose={() => setSheetOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingBottom: space[1] },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  right: { alignItems: "flex-end", gap: 6 },
  count: { flexDirection: "row", alignItems: "baseline" },
});
