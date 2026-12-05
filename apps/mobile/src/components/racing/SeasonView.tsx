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
import {
  bigMeetings,
  bigRaces,
  type MeetingRow,
  monthLabel,
  type SeasonMarker,
  seasonMarkers,
} from "../../lib/season";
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
import { FilterSheet } from "./FilterSheet";
import { PatternBadge } from "./PatternBadge";

const BIG_RACES_SHOWN = 120;

const MARKER_ICON: Record<SeasonMarker["kind"], keyof typeof Ionicons.glyphMap> = {
  turf_start: "flag-outline",
  sale: "pricetag-outline",
  review: "trophy-outline",
  year_end: "calendar-outline",
};

/**
 * The season (DESIGN.md §14 "Season"; reworked 4 Dec 2026): Big meetings, the named meetings
 * still to come as one light row each under its month, opening out to its days and its pattern
 * races; and Big races, every race still to come by prize, with the finder's filters. Our
 * entries live in My entries, not here.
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
  const [mode, setMode] = useState<"meetings" | "big">("meetings");
  const [open, setOpen] = useState<string | null>(null);
  const [filters, setFilters] = useState<RaceFilters>(DEFAULT_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);
  const meetings = useMemo(() => (world ? bigMeetings(world) : []), [world]);
  const markers = useMemo(() => (world ? seasonMarkers(world) : []), [world]);
  // The year's other dates (the turf's start, the sale, the review, the year end) among the
  // meetings of their month, in date order (DESIGN.md §14; 5 Dec 2026).
  const byMonth = useMemo(() => {
    type Item = { date: string; meeting?: MeetingRow; marker?: SeasonMarker };
    const items: Item[] = [
      ...meetings.map((m) => ({ date: m.first, meeting: m })),
      ...markers.map((k) => ({ date: k.date, marker: k })),
    ].sort((a, b) => a.date.localeCompare(b.date));
    const out: { month: string; rows: Item[] }[] = [];
    for (const item of items) {
      const month = item.date.slice(0, 7);
      const last = out[out.length - 1];
      if (last && last.month === month) last.rows.push(item);
      else out.push({ month, rows: [item] });
    }
    return out;
  }, [meetings, markers]);
  const all = useMemo(() => (world ? bigRaces(world, horses) : []), [world, horses]);
  const tracks = useMemo(() => tracksIn(all), [all]);
  const distances = useMemo(() => distancesIn(all), [all]);
  const filtered = useMemo(
    () => filterRaces(all, filters).slice(0, BIG_RACES_SHOWN),
    [all, filters],
  );
  const active = activeFilterCount(filters);
  if (!world) return null;
  const today = world.current_date;

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {header}
      <View style={styles.modeRow}>
        <OptionPill
          label="Big meetings"
          selected={mode === "meetings"}
          onPress={() => setMode("meetings")}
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

      {mode === "meetings" ? (
        byMonth.length === 0 ? (
          <Pane paddingVertical={10} paddingHorizontal={14}>
            <Caption>Nothing more in the calendar yet.</Caption>
          </Pane>
        ) : (
          byMonth.map(({ month, rows }) => (
            <View key={month} style={styles.monthBlock}>
              <SectionHeader title={monthLabel(month)} />
              <Pane paddingVertical={2} paddingHorizontal={12}>
                {rows.map((item, i) => {
                  if (item.marker) {
                    const k = item.marker;
                    return (
                      <Pressable
                        key={k.key}
                        accessibilityRole={k.href ? "button" : "text"}
                        disabled={!k.href}
                        onPress={() => (k.href ? router.push(k.href) : undefined)}
                        style={({ pressed }) => [
                          styles.meeting,
                          styles.meetingHead,
                          i === rows.length - 1 && styles.last,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.dates}>
                          <DisplayText size={type.numberSm} weight={800} color={colors.label}>
                            {dateSpan(k.date, k.last)}
                          </DisplayText>
                        </View>
                        <Ionicons name={MARKER_ICON[k.kind]} size={18} color={colors.accent} />
                        <View style={styles.flex}>
                          <DisplayText size={type.numberMd} weight={800} numberOfLines={1}>
                            {k.title}
                          </DisplayText>
                          <Caption numberOfLines={1}>{k.subtitle}</Caption>
                        </View>
                        {k.href ? (
                          <Ionicons name="chevron-forward" size={16} color={colors.faint} />
                        ) : null}
                      </Pressable>
                    );
                  }
                  const m = item.meeting as MeetingRow;
                  const isOpen = open === m.key;
                  const now = m.first <= today && m.last >= today;
                  return (
                    <View
                      key={m.key}
                      style={[styles.meeting, i === rows.length - 1 && styles.last]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: isOpen }}
                        accessibilityLabel={`${m.name}, ${shortTrackName(m.track.name)}`}
                        onPress={() => setOpen(isOpen ? null : m.key)}
                        style={({ pressed }) => [styles.meetingHead, pressed && styles.pressed]}
                      >
                        <View style={styles.dates}>
                          <DisplayText
                            size={type.numberSm}
                            weight={800}
                            color={now ? colors.accent : colors.label}
                          >
                            {dateSpan(m.first, m.last)}
                          </DisplayText>
                          {now ? <Label color={colors.accent}>On now</Label> : null}
                        </View>
                        <View style={styles.flex}>
                          <DisplayText size={type.numberMd} weight={800} numberOfLines={1}>
                            {m.name}
                          </DisplayText>
                          <Caption numberOfLines={1}>
                            {shortTrackName(m.track.name)} ·{" "}
                            {m.days.length === 1 ? "one day" : `${m.days.length} days`} · top race{" "}
                            {formatMoneyCompact(m.topPrize)}
                          </Caption>
                        </View>
                        {m.ours > 0 || m.aimed > 0 ? (
                          <Caption color={colors.accent}>
                            {[
                              m.ours > 0 ? `${m.ours} entered` : null,
                              m.aimed > 0 ? `${m.aimed} aimed` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </Caption>
                        ) : null}
                        <Ionicons
                          name={isOpen ? "chevron-up" : "chevron-down"}
                          size={16}
                          color={colors.faint}
                        />
                      </Pressable>
                      {isOpen ? (
                        <View style={styles.detail}>
                          {m.character ? (
                            <BodyText size={12} color={colors.textSoft} italic>
                              {m.character}
                            </BodyText>
                          ) : null}
                          {m.big.length > 0 ? (
                            <View style={styles.group}>
                              <Label>The big races</Label>
                              {m.big.map((b) => (
                                <Pressable
                                  key={b.race.id}
                                  accessibilityRole="button"
                                  onPress={() =>
                                    router.push({
                                      pathname: "/race/[id]",
                                      params: { id: b.race.id },
                                    })
                                  }
                                  style={({ pressed }) => [
                                    styles.lineRow,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <PatternBadge level={b.race.pattern_level} style={styles.badge} />
                                  <BodyText
                                    size={type.row}
                                    weight={600}
                                    numberOfLines={1}
                                    style={styles.flex}
                                  >
                                    {raceTitle(b.race)}
                                  </BodyText>
                                  <Caption>{formatShortDate(b.date)}</Caption>
                                  <Caption color={colors.good}>
                                    {formatMoneyCompact(b.race.prize_fund)}
                                  </Caption>
                                </Pressable>
                              ))}
                            </View>
                          ) : null}
                          <View style={styles.group}>
                            <Label>The cards</Label>
                            {m.days.map((d) => (
                              <Pressable
                                key={d.fixture.id}
                                accessibilityRole="button"
                                accessibilityLabel={`${m.name}, day ${d.day}, ${formatShortDate(d.fixture.date)}`}
                                onPress={() => onOpenFixture(d.fixture.id)}
                                style={({ pressed }) => [styles.lineRow, pressed && styles.pressed]}
                              >
                                <BodyText size={type.row} style={styles.flex}>
                                  {m.days.length > 1 ? `Day ${d.day} · ` : ""}
                                  {formatShortDate(d.fixture.date)}
                                </BodyText>
                                <Caption>{d.races} races</Caption>
                                <Ionicons name="chevron-forward" size={14} color={colors.faint} />
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </Pane>
            </View>
          ))
        )
      ) : null}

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

/** "16–20 Jun", "2 Jul", "30 Jul–2 Aug". */
function dateSpan(first: string, last: string): string {
  const fmt = (iso: string, withMonth: boolean) => {
    const d = new Date(`${iso}T00:00:00Z`);
    return d.toLocaleDateString("en-GB", {
      day: "numeric",
      ...(withMonth ? { month: "short" } : {}),
      timeZone: "UTC",
    });
  };
  if (first === last) return fmt(first, true);
  if (first.slice(0, 7) === last.slice(0, 7)) return `${fmt(first, false)}–${fmt(last, true)}`;
  return `${fmt(first, true)}–${fmt(last, true)}`;
}

const styles = StyleSheet.create({
  scroll: { gap: space[3], paddingBottom: space[4] },
  modeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  flex: { flex: 1, minWidth: 0 },
  monthBlock: { gap: space[2] },
  meeting: { borderBottomWidth: 1, borderBottomColor: lines.row },
  meetingHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 54,
    paddingVertical: 6,
  },
  dates: { width: 78 },
  detail: { gap: 10, paddingBottom: 10 },
  group: { gap: 2 },
  lineRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  badge: { alignSelf: "center" },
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
