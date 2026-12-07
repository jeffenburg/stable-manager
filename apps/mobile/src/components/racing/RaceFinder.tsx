import { Ionicons } from "@expo/vector-icons";
import { askForRace, entriesOpenAt, type Horse, type Suggestion, targetOf } from "@stable/sim";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { formatDayMonth, formatMoney, formatShortDate } from "../../lib/format";
import { feeToday, raceContext } from "../../lib/racecard";
import {
  acceptsEntries,
  activeFilterCount,
  DEFAULT_FILTERS,
  distancesIn,
  filterRaces,
  groupByDate,
  monthsIn,
  type RaceFilters,
  raceTitle,
  shortTrackName,
  shownMonth,
  tracksIn,
  upcomingRaces,
} from "../../lib/races";
import { adviserName } from "../../lib/sale";
import { usePlayerHorses } from "../../state/selectors";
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
 * run in. Four weeks ahead would be the real window; for now the whole season.
 */
export function RaceFinder({
  fixtureId,
  initialView,
  horseId,
}: {
  /** Home's "Local this week": the finder narrowed to one meeting. */
  fixtureId?: string;
  /** Open on this view (Home's meeting line opens the Season). */
  initialView?: "races" | "entries" | "season" | "market";
  /** From a horse's profile: only the races this horse could run in. */
  horseId?: string;
}) {
  const world = useWorldStore((s) => s.world);
  const router = useRouter();
  const horses = usePlayerHorses();
  const [filters, setFilters] = useState<RaceFilters>({
    ...DEFAULT_FILTERS,
    horseId: horseId ?? null,
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  // Ask the assistant (5 Dec 2026): undefined not asked, null nothing suitable.
  const [asked, setAsked] = useState<Suggestion | null | undefined>(undefined);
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
  const adviser = adviserName(world);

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
      {/* From a horse (6 Dec 2026): its aim, then asking the assistant for a race, under the
          title rather than beside it; no count of the races it could run in. */}
      {horse ? <AimPane horse={horse} /> : null}
      {horse && asked !== undefined ? (
        <AskedPane
          horse={horse}
          suggestion={asked}
          adviser={adviser === "your eye" ? "" : adviser}
          onOpen={(id) => router.push({ pathname: "/race/[id]", params: { id } })}
          onClose={() => setAsked(undefined)}
        />
      ) : horse ? (
        <Button
          label={
            adviser === "your eye" ? "Ask the assistant for a race" : `Ask ${adviser} for a race`
          }
          variant="secondary"
          height={40}
          icon={<Ionicons name="chatbubble-ellipses-outline" size={17} color={colors.text} />}
          onPress={() => setAsked(askForRace(world, horse))}
        />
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

/**
 * The race the horse is aimed at, top of its finder (6 Dec 2026, the user: "I have an aim but
 * am not yet entered in the race. I should see that as an option to enter"): the race, and
 * Enter with the fee while entries are open, or when they open, or that it is entered.
 */
function AimPane({ horse }: { horse: Horse }) {
  const world = useWorldStore((s) => s.world);
  const enterHorse = useWorldStore((s) => s.enterHorse);
  const router = useRouter();
  const raceId = targetOf(horse);
  const ctx = useMemo(() => (world && raceId ? raceContext(world, raceId) : null), [world, raceId]);
  if (!world || !ctx) return null;
  const { race, fixture, track } = ctx;
  if (race.status === "run" || race.status === "abandoned") return null;
  const today = world.current_date;
  const entered = world.entries.some(
    (e) => e.race_id === race.id && e.horse_id === horse.id && e.withdrawn_reason === null,
  );
  const open = acceptsEntries(race, today, fixture.date);
  const opens = entriesOpenAt(race, fixture.date);
  const fee = feeToday(ctx, today);
  const enter = () => {
    const r = enterHorse(horse.id, race.id);
    if (r.ok) {
      showToast(
        `Entered · ${horse.name}`,
        `${raceTitle(race)} · ${shortTrackName(track.name)} ${formatShortDate(fixture.date)} · fee ${formatMoney(fee)}`,
      );
    } else showToast(`Can't enter ${horse.name}`, r.reason);
  };
  return (
    <Pane
      paddingVertical={12}
      paddingHorizontal={14}
      leftBorder={colors.accent}
      contentStyle={styles.aim}
    >
      <Label color={colors.accent}>Aimed at</Label>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: "/race/[id]", params: { id: race.id } })}
      >
        <DisplayText size={type.headline} weight={800}>
          {raceTitle(race)}
        </DisplayText>
        <Caption>
          {formatShortDate(fixture.date)} · {race.off_time} · {shortTrackName(track.name)} ·{" "}
          {entered
            ? "entered"
            : open
              ? `entries close ${formatDayMonth(race.entries_close_at)}`
              : today < opens
                ? `entries open ${formatDayMonth(opens)}`
                : "entries closed"}
        </Caption>
      </Pressable>
      {entered ? null : (
        <View style={styles.aimButton}>
          <Button
            label={
              open
                ? `Enter · ${formatMoney(fee)}`
                : today < opens
                  ? `Entries open ${formatDayMonth(opens)}`
                  : "Entries closed"
            }
            height={44}
            disabled={!open}
            onPress={enter}
          />
        </View>
      )}
    </Pane>
  );
}

/** The assistant's pick for the horse: the race, when and where, and why; or nothing yet. */
function AskedPane({
  horse,
  suggestion,
  adviser,
  onOpen,
  onClose,
}: {
  horse: Horse;
  suggestion: Suggestion | null;
  adviser: string;
  onOpen: (raceId: string) => void;
  onClose: () => void;
}) {
  const she = horse.sex === "filly" || horse.sex === "mare";
  const sign = adviser ? ` — ${adviser}` : "";
  if (!suggestion) {
    const words =
      horse.status !== "in_training"
        ? `${horse.name} isn't fit to run just now.`
        : `Nothing in the next six weeks I'd want to run ${she ? "her" : "him"} in. Give it a week or two.`;
    return (
      <Pane
        paddingVertical={10}
        paddingHorizontal={14}
        leftBorder={colors.accent}
        contentStyle={styles.asked}
      >
        <BodyText size={13} italic>
          "{words}"
          <BodyText size={13} color={colors.muted}>
            {sign}
          </BodyText>
        </BodyText>
        <Button label="Thanks" variant="secondary" height={38} onPress={onClose} />
      </Pane>
    );
  }
  const why = suggestion.why.charAt(0).toUpperCase() + suggestion.why.slice(1);
  return (
    <Pane
      paddingVertical={12}
      paddingHorizontal={14}
      leftBorder={colors.accent}
      contentStyle={styles.asked}
    >
      <Label color={colors.accent}>{adviser ? `${adviser}'s pick` : "The pick"}</Label>
      <DisplayText size={type.headline} weight={800}>
        {suggestion.race.name}
      </DisplayText>
      <Caption>
        {formatShortDate(suggestion.date)} · {suggestion.track.replace(/ (.*)$/, "")}
      </Caption>
      <BodyText size={13} italic>
        "{why}."
        <BodyText size={13} color={colors.muted}>
          {sign}
        </BodyText>
      </BodyText>
      <View style={styles.askedButtons}>
        <Button label="Not that one" variant="secondary" flex height={40} onPress={onClose} />
        <Button label="Open the race" flex height={40} onPress={() => onOpen(suggestion.race.id)} />
      </View>
    </Pane>
  );
}

const styles = StyleSheet.create({
  asked: { gap: 6 },
  aim: { gap: 8 },
  aimButton: { marginTop: 8, marginBottom: 4 },
  askedButtons: { flexDirection: "row", gap: 8, marginTop: 4 },
  header: { paddingBottom: space[3], gap: space[3] },
  marketScroll: { gap: space[3], paddingBottom: space[4] },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  titleBlock: { gap: 2 },
  right: { alignItems: "flex-end", gap: 6 },
});
