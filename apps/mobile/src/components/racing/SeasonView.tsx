import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { formatMoneyCompact, formatShortDate } from "../../lib/format";
import {
  activeFilterCount,
  DEFAULT_FILTERS,
  distancesIn,
  filterRaces,
  type RaceFilters,
  raceTitle,
  shortTrackName,
  tracksIn,
} from "../../lib/races";
import { bigRaces, seasonMonths } from "../../lib/season";
import { usePlayerHorses } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  OptionPill,
  Pane,
  SectionHeader,
  shadow,
  space,
  type,
} from "../../ui";
import { AimRow } from "./AimRow";
import { FilterSheet } from "./FilterSheet";
import { PatternBadge } from "./PatternBadge";
import { RunnerRow } from "./RunnerRow";

const BIG_RACES_SHOWN = 120;

/**
 * The season (DESIGN.md §14 "Season"; brief 6.3b §2; built 4 Dec 2026): a calendar of the
 * months with the named meetings as bands and our entries and targets marked, and the
 * season's races still to come ranked by prize, filterable like the finder, so a horse
 * with a big target in it can be pointed at the big days.
 */
export function SeasonView({
  header,
  onOpenFixture,
}: {
  header: React.ReactNode;
  /** Open the finder narrowed to one day's card. */
  onOpenFixture: (fixtureId: string) => void;
}) {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const horses = usePlayerHorses();
  const [mode, setMode] = useState<"calendar" | "big">("calendar");
  const [filters, setFilters] = useState<RaceFilters>(DEFAULT_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);
  const months = useMemo(() => (world ? seasonMonths(world) : []), [world]);
  const all = useMemo(() => (world ? bigRaces(world, horses) : []), [world, horses]);
  const tracks = useMemo(() => tracksIn(all), [all]);
  const distances = useMemo(() => distancesIn(all), [all]);
  const filtered = useMemo(
    () => filterRaces(all, filters).slice(0, BIG_RACES_SHOWN),
    [all, filters],
  );
  const active = activeFilterCount(filters);
  if (!world) return null;

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {header}
      <View style={styles.modeRow}>
        <OptionPill
          label="Calendar"
          selected={mode === "calendar"}
          onPress={() => setMode("calendar")}
        />
        <OptionPill label="Big races" selected={mode === "big"} onPress={() => setMode("big")} />
        <View style={styles.flex} />
        {mode === "big" ? (
          <Button
            label={active > 0 ? `Filter · ${active}` : "Filter"}
            variant={active > 0 ? "primary" : "secondary"}
            height={36}
            icon={
              <Ionicons
                name="options-outline"
                size={16}
                color={active > 0 ? colors.onAccent : colors.text}
              />
            }
            onPress={() => setSheetOpen(true)}
          />
        ) : null}
      </View>

      {mode === "calendar"
        ? months.map((m) => (
            <View key={m.key}>
              <SectionHeader
                title={m.label}
                right={m.current ? <Caption color={colors.accent}>this month</Caption> : undefined}
              />
              {m.meetings.length === 0 && m.runners.length === 0 && m.aims.length === 0 ? (
                <Pane paddingVertical={10} paddingHorizontal={14}>
                  <Caption>Ordinary racing all month.</Caption>
                </Pane>
              ) : null}
              {m.meetings.map((band) => (
                <Pane
                  key={band.name}
                  paddingVertical={10}
                  paddingHorizontal={14}
                  leftBorder={colors.accentBright}
                >
                  <View style={styles.bandHead}>
                    <View style={styles.flex}>
                      <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
                        {band.name}
                      </DisplayText>
                      <Caption>
                        {shortTrackName(band.track.name)} ·{" "}
                        {band.days.length === 1 ? "one day" : `${band.days.length} days`} · richest
                        race {formatMoneyCompact(band.topPrize)}
                      </Caption>
                    </View>
                  </View>
                  {band.character ? (
                    <BodyText size={12} color={colors.textSoft} italic style={styles.character}>
                      {band.character}
                    </BodyText>
                  ) : null}
                  <View style={styles.days}>
                    {band.days.map((d) => (
                      <Pressable
                        key={d.fixture.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${band.name}, day ${d.day}, ${formatShortDate(d.fixture.date)}`}
                        onPress={() => onOpenFixture(d.fixture.id)}
                        style={({ pressed }) => [styles.dayRow, pressed && styles.pressed]}
                      >
                        <DisplayText
                          size={type.numberSm}
                          weight={700}
                          color={colors.label}
                          style={styles.dayDate}
                        >
                          {formatShortDate(d.fixture.date)}
                        </DisplayText>
                        <Caption style={styles.flex}>
                          {band.days.length > 1 ? `Day ${d.day} · ` : ""}
                          {d.races} races
                        </Caption>
                        <Ionicons name="chevron-forward" size={14} color={colors.faint} />
                      </Pressable>
                    ))}
                  </View>
                </Pane>
              ))}
              {m.runners.length > 0 || m.aims.length > 0 ? (
                <Pane>
                  {m.runners.map((r, i) => (
                    <RunnerRow
                      key={r.entry.id}
                      runner={r}
                      last={m.aims.length === 0 && i === m.runners.length - 1}
                    />
                  ))}
                  {m.aims.map((a, i) => (
                    <AimRow
                      key={`${a.horse.id}/${a.race.id}`}
                      aim={a}
                      last={i === m.aims.length - 1}
                    />
                  ))}
                </Pane>
              ) : null}
            </View>
          ))
        : null}

      {mode === "big" ? (
        <>
          <SectionHeader
            title="Still to come"
            right={
              <Caption>
                {filtered.length}
                {all.length > BIG_RACES_SHOWN && filtered.length === BIG_RACES_SHOWN ? "+" : ""}{" "}
                races · by prize
              </Caption>
            }
          />
          <Pane paddingVertical={2} paddingHorizontal={12}>
            {filtered.length === 0 ? (
              <Caption style={styles.empty}>
                Nothing left this season matches those filters.
              </Caption>
            ) : null}
            {filtered.map((item, i) => (
              <Pressable
                key={item.race.id}
                accessibilityRole="button"
                accessibilityLabel={`${raceTitle(item.race)} at ${item.track.name}, ${formatMoneyCompact(item.race.prize_fund)}`}
                onPress={() =>
                  router.push({ pathname: "/race/[id]", params: { id: item.race.id } })
                }
                style={({ pressed }) => [
                  styles.bigRow,
                  pressed && styles.pressed,
                  i === filtered.length - 1 && styles.last,
                ]}
              >
                <View style={styles.flex}>
                  <View style={styles.bigTitle}>
                    <PatternBadge level={item.race.pattern_level} />
                    <DisplayText
                      size={type.numberMd}
                      weight={700}
                      numberOfLines={1}
                      color={item.race.pattern_level ? colors.accentBright : colors.text}
                      style={styles.flex}
                    >
                      {raceTitle(item.race)}
                    </DisplayText>
                  </View>
                  <Caption numberOfLines={1}>
                    {formatShortDate(item.date)} · {shortTrackName(item.track.name)} ·{" "}
                    {item.eligible > 0
                      ? `${item.eligible} of ours eligible`
                      : item.race.pattern_level
                        ? ""
                        : `Cl ${item.race.class}`}
                    {item.ours > 0 ? ` · ${item.ours} entered` : ""}
                  </Caption>
                </View>
                <View style={styles.bigRight}>
                  <Label>Fund</Label>
                  <DisplayText size={type.numberMd} weight={800} align="right">
                    {formatMoneyCompact(item.race.prize_fund)}
                  </DisplayText>
                </View>
              </Pressable>
            ))}
          </Pane>
          <Caption style={[styles.note, shadow.text]}>
            The season's races from today, richest first. Aim a horse from any race's card.
          </Caption>
          <FilterSheet
            visible={sheetOpen}
            filters={filters}
            tracks={tracks}
            distances={distances}
            onChange={setFilters}
            onClose={() => setSheetOpen(false)}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: space[3], paddingBottom: space[4] },
  modeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  flex: { flex: 1, minWidth: 0 },
  bandHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  character: { marginTop: 4 },
  days: { marginTop: 8, gap: 2 },
  dayRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 32,
    paddingHorizontal: 4,
    borderRadius: 6,
  },
  dayDate: { width: 92 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  empty: { paddingVertical: 10 },
  bigRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  bigTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  bigRight: { alignItems: "flex-end" },
  last: { borderBottomWidth: 0 },
  note: { paddingHorizontal: 4 },
});
