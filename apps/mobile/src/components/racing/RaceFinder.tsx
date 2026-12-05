import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  activeFilterCount,
  DEFAULT_FILTERS,
  distancesIn,
  filterRaces,
  groupByDate,
  monthsIn,
  type RaceFilters,
  shownMonth,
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
import { PrivateSales } from "../market/PrivateSales";
import { PlayerHeader } from "../PlayerHeader";
import { EntriesList } from "./EntriesList";
import { FilterSheet } from "./FilterSheet";
import { MonthBar } from "./MonthBar";
import { RaceList } from "./RaceList";
import { SeasonView } from "./SeasonView";

/**
 * The race finder (DESIGN.md §14 "Race finder"): the Racing tab's body, and on its own
 * stack screen when opened from a horse's profile, narrowed to the races that horse can
 * run in and with a way back to the horse. Four weeks ahead would be the real window; for
 * now the whole season.
 */
export function RaceFinder({
  fixtureId,
  initialView,
  horseId,
  back,
}: {
  /** Home's "Local this week": the finder narrowed to one meeting. */
  fixtureId?: string;
  /** Open on this view (Home's meeting line opens the Season). */
  initialView?: "races" | "entries" | "season" | "market";
  /** From a horse's profile: only the races this horse could run in. */
  horseId?: string;
  /** Where the back arrow goes when the finder is its own screen. */
  back?: { label: string; onPress: () => void };
}) {
  const world = useWorldStore((s) => s.world);
  const router = useRouter();
  const horses = usePlayerHorses();
  const [filters, setFilters] = useState<RaceFilters>({
    ...DEFAULT_FILTERS,
    horseId: horseId ?? null,
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [view, setView] = useState<"races" | "entries" | "season" | "market">(
    initialView ?? "races",
  );

  useEffect(() => {
    if (!fixtureId) return;
    setFilters({ ...DEFAULT_FILTERS, fixtureId, horseId: horseId ?? null });
    setView("races");
  }, [fixtureId, horseId]);

  const all = useMemo(
    () => (world ? upcomingRaces(world, world.current_date, horses) : []),
    [world, horses],
  );
  const tracks = useMemo(() => tracksIn(all), [all]);
  const distances = useMemo(() => distancesIn(all), [all]);
  const filtered = useMemo(() => filterRaces(all, filters), [all, filters]);
  const groups = useMemo(() => groupByDate(filtered, world ?? undefined), [filtered, world]);
  // One month at a time (4 Dec 2026: scrolling a year of racing to November took ages).
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const months = useMemo(() => monthsIn(groups), [groups]);
  const month = shownMonth(months, chosenMonth);
  const monthGroups = useMemo(
    () => (month ? groups.filter((g) => g.date.startsWith(month)) : groups),
    [groups, month],
  );
  const showMonths = months.length > 1 && !filters.fixtureId;

  if (!world) return null;
  const horse = horseId ? horses.find((h) => h.id === horseId) : undefined;
  // The horse itself is the screen, not a filter to count or clear.
  const active = activeFilterCount({ ...filters, horseId: null });
  const goingTerms = world.jurisdictions[0]?.going_terms ?? { turf: [], aw: [] };

  const views = [
    { key: "races", label: "Races" },
    { key: "entries", label: "My entries" },
    { key: "season", label: "Season" },
    { key: "market", label: "Market" },
  ] as const;

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <View style={styles.titleBlock}>
          {back ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Back to ${back.label}`}
              onPress={back.onPress}
              style={styles.back}
            >
              <Ionicons name="chevron-back" size={18} color={colors.accent} />
              <Caption color={colors.accent}>{back.label}</Caption>
            </Pressable>
          ) : null}
          <DisplayText
            size={type.screenTitle}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            {horse ? "Find a race" : "Racing"}
          </DisplayText>
        </View>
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
      {horse ? (
        <Caption style={shadow.text}>
          {filtered.length} {filtered.length === 1 ? "race" : "races"} {horse.name} could run in
        </Caption>
      ) : (
        <TabStrip items={views} value={view} onChange={setView} align="left" />
      )}
      {(view === "races" || horse) && showMonths && month ? (
        <MonthBar months={months} month={month} onChange={setChosenMonth} />
      ) : null}
      {filters.fixtureId ? (
        <Caption style={shadow.text}>
          One meeting · {filtered.length} races · clear it from Filter
        </Caption>
      ) : null}
    </View>
  );

  return (
    <Screen header={<PlayerHeader />} topInset={false} scroll={false}>
      {view === "races" || horse ? (
        <RaceList
          key={month ?? "all"}
          groups={showMonths ? monthGroups : groups}
          header={header}
          goingTerms={goingTerms}
        />
      ) : view === "market" ? (
        <ScrollView contentContainerStyle={styles.marketScroll}>
          {header}
          <PrivateSales />
        </ScrollView>
      ) : view === "season" ? (
        <SeasonView
          header={header}
          onOpenFixture={(id) =>
            // Its own screen, so Back returns to the Season (4 Dec 2026: switching the view in
            // place sent Back out of the tab, home).
            router.push({ pathname: "/races", params: { fixture: id } })
          }
        />
      ) : (
        <EntriesList header={header} />
      )}
      <FilterSheet
        visible={sheetOpen}
        filters={filters}
        tracks={tracks}
        distances={distances}
        onChange={(f) => setFilters({ ...f, horseId: horseId ?? null })}
        onClose={() => setSheetOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingBottom: space[3], gap: space[3] },
  marketScroll: { gap: space[3], paddingBottom: space[4] },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  titleBlock: { gap: 2 },
  back: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start" },
  right: { alignItems: "flex-end", gap: 6 },
});
