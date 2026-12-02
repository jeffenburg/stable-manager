import { Ionicons } from "@expo/vector-icons";
import type { IsoDate, World } from "@stable/sim";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  calendarData,
  entriesOn,
  MONTH_NAMES,
  type Month,
  monthGrid,
  monthOf,
  shiftMonth,
} from "../../lib/calendar";
import { formatShortDate } from "../../lib/format";
import {
  BodyText,
  Caption,
  colors,
  DisplayText,
  GroupHeader,
  lines,
  Pane,
  space,
  type,
} from "../../ui";
import { RunnerRow } from "./RunnerRow";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/**
 * My entries (DESIGN.md §14): a month of days with the count of our runners on
 * each, a dot where there is racing, and the chosen day's runners underneath.
 */
export function EntriesCalendar({
  world,
  onOpenDay,
}: {
  world: World;
  onOpenDay: (day: IsoDate) => void;
}) {
  const today = world.current_date;
  const [month, setMonth] = useState<Month>(() => monthOf(today));
  const [selected, setSelected] = useState<IsoDate>(today);
  const data = useMemo(() => calendarData(world), [world]);
  const weeks = useMemo(() => monthGrid(month), [month]);
  const dayRunners = data.byDay.get(selected) ?? [];
  const total = [...data.byDay.entries()]
    .filter(([d]) => d.slice(0, 7) === `${month.year}-${String(month.month).padStart(2, "0")}`)
    .reduce((n, [, rs]) => n + rs.length, 0);

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Pane paddingVertical={10} paddingHorizontal={10}>
        <View style={styles.monthRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => setMonth((m) => shiftMonth(m, -1))}
            style={styles.arrow}
          >
            <Ionicons name="chevron-back" size={22} color={colors.label} />
          </Pressable>
          <View style={styles.monthTitle}>
            <DisplayText size={type.headline} weight={800} uppercase tracking={0.03}>
              {MONTH_NAMES[month.month - 1]} {month.year}
            </DisplayText>
            <Caption>
              {total === 0
                ? "No entries this month"
                : `${total} ${total === 1 ? "entry" : "entries"} this month`}
            </Caption>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={() => setMonth((m) => shiftMonth(m, 1))}
            style={styles.arrow}
          >
            <Ionicons name="chevron-forward" size={22} color={colors.label} />
          </Pressable>
        </View>
        <View style={styles.week}>
          {WEEKDAYS.map((w) => (
            <Caption key={w} align="center" style={styles.cell} color={colors.faint}>
              {w.charAt(0)}
            </Caption>
          ))}
        </View>
        {weeks.map((week) => (
          <View key={week.find((d) => d) ?? "pad"} style={styles.week}>
            {week
              .map((day, i) => ({ day, slot: WEEKDAYS[i] ?? "x" }))
              .map(({ day, slot }) =>
                day === null ? (
                  <View key={`blank-${slot}`} style={styles.cell} />
                ) : (
                  <DayCell
                    key={day}
                    day={day}
                    count={entriesOn(data, day)}
                    racing={data.racingDays.has(day)}
                    today={day === today}
                    past={day < today}
                    selected={day === selected}
                    onPress={() => setSelected(day)}
                  />
                ),
              )}
          </View>
        ))}
      </Pane>

      <GroupHeader
        title={formatShortDate(selected)}
        subtitle={
          selected === today ? "Today" : data.racingDays.has(selected) ? "Racing" : "No racing"
        }
        right={
          data.racingDays.has(selected) ? (
            <Pressable accessibilityRole="button" onPress={() => onOpenDay(selected)} hitSlop={8}>
              <Caption color={colors.accent}>Races that day ›</Caption>
            </Pressable>
          ) : undefined
        }
      />
      <Pane>
        {dayRunners.length === 0 ? (
          <View style={styles.empty}>
            <BodyText color={colors.muted}>None of ours entered.</BodyText>
          </View>
        ) : null}
        {dayRunners.map((r, i) => (
          <RunnerRow
            key={r.entry.id}
            runner={r}
            last={i === dayRunners.length - 1}
            showDate={false}
          />
        ))}
      </Pane>
      <View style={{ height: space[6] }} />
    </ScrollView>
  );
}

function DayCell({
  day,
  count,
  racing,
  today,
  past,
  selected,
  onPress,
}: {
  day: IsoDate;
  count: number;
  racing: boolean;
  today: boolean;
  past: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const n = Number(day.slice(8, 10));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${formatShortDate(day)}${count > 0 ? `, ${count} entered` : ""}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.cell, styles.day, selected && styles.daySelected, today && styles.dayToday]}
    >
      <DisplayText
        size={type.numberSm}
        weight={700}
        color={past && !today ? colors.faint : colors.text}
        tracking={0}
      >
        {String(n)}
      </DisplayText>
      {count > 0 ? (
        <View style={styles.badge}>
          <DisplayText size={10} weight={800} color={colors.onAccent} tracking={0}>
            {String(count)}
          </DisplayText>
        </View>
      ) : racing ? (
        <View style={[styles.dot, past && styles.dotPast]} />
      ) : (
        <View style={styles.dotSpace} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[3] },
  monthRow: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  monthTitle: { flex: 1, alignItems: "center", gap: 1 },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  week: { flexDirection: "row" },
  cell: { flex: 1, minHeight: 24, alignItems: "center", justifyContent: "center" },
  day: {
    minHeight: 46,
    borderRadius: 6,
    gap: 2,
    borderWidth: 1,
    borderColor: "transparent",
  },
  daySelected: { backgroundColor: lines.ourTint, borderColor: "rgba(240,138,36,0.5)" },
  dayToday: { borderColor: lines.highlightStrong },
  badge: {
    minWidth: 18,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.label,
    marginTop: 5,
    marginBottom: 6,
  },
  dotPast: { backgroundColor: colors.faint },
  dotSpace: { height: 16 },
  empty: { padding: 14 },
});
