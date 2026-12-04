import type { Horse } from "@stable/sim";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  type Cell,
  COLUMNS,
  type Column,
  nextSort,
  type SortState,
  type YardContext,
  type YardView,
} from "../../lib/yard-views";
import {
  BodyText,
  bandColor,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  Pane,
  Pill,
  type,
} from "../../ui";

interface YardListProps {
  horses: readonly Horse[];
  view: YardView;
  sort: SortState;
  onSort: (next: SortState) => void;
  ctx: YardContext;
}

/**
 * The Yard table: the view's column headers (tap to sort), then one 40px row per horse. The
 * table scrolls sideways when a view's columns outgrow the screen (3 Dec 2026: the Form view
 * crushed the names to a dot), with the name column never narrower than it needs.
 */
export function YardList({ horses, view, sort, onSort, ctx }: YardListProps) {
  const router = useRouter();
  const columns = COLUMNS[view];
  return (
    <Pane>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        bounces={false}
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.table}>
          <View style={styles.header}>
            <Header
              label="Horse"
              align="left"
              grow
              active={sort.key === "name" ? sort.dir : null}
              onPress={() => onSort(nextSort(sort, "name"))}
            />
            {columns.map((c) => (
              <Header
                key={c.key}
                label={c.label}
                align={c.align}
                width={c.width}
                active={sort.key === c.key ? sort.dir : null}
                onPress={() => onSort(nextSort(sort, c))}
              />
            ))}
          </View>
          {horses.map((horse, i) => (
            <YardRow
              key={horse.id}
              horse={horse}
              columns={columns}
              ctx={ctx}
              last={i === horses.length - 1}
              onPress={() => router.push({ pathname: "/horse/[id]", params: { id: horse.id } })}
              onOpenTab={(tab) =>
                router.push({ pathname: "/horse/[id]", params: { id: horse.id, tab } })
              }
            />
          ))}
          {horses.length === 0 ? (
            <View style={styles.empty}>
              <BodyText color={colors.muted}>No horses in the yard.</BodyText>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </Pane>
  );
}

function Header({
  label,
  align,
  width,
  grow = false,
  active,
  onPress,
}: {
  label: string;
  align: Column["align"];
  width?: number;
  grow?: boolean;
  active: "asc" | "desc" | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Sort by ${label}${active ? `, ${active === "asc" ? "ascending" : "descending"}` : ""}`}
      onPress={onPress}
      hitSlop={6}
      style={[grow ? styles.grow : { width }, styles.headerCell]}
    >
      <Label align={align} color={active ? colors.text : colors.muted} numberOfLines={1}>
        {label}
        {active ? (active === "asc" ? " ▲" : " ▾") : ""}
      </Label>
    </Pressable>
  );
}

function YardRow({
  horse,
  columns,
  ctx,
  last,
  onPress,
  onOpenTab,
}: {
  horse: Horse;
  columns: readonly Column[];
  ctx: YardContext;
  last: boolean;
  onPress: () => void;
  onOpenTab: (tab: string) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={horse.name}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      <BodyText weight={600} numberOfLines={1} style={styles.grow}>
        {horse.name}
      </BodyText>
      {columns.map((c) =>
        c.opensTab ? (
          <Pressable
            key={c.key}
            accessibilityRole="button"
            accessibilityLabel={`${horse.name}, ${c.label}`}
            hitSlop={6}
            onPress={() => onOpenTab(c.opensTab ?? "profile")}
          >
            <CellView cell={c.cell(horse, ctx)} column={c} />
          </Pressable>
        ) : (
          <CellView key={c.key} cell={c.cell(horse, ctx)} column={c} />
        ),
      )}
    </Pressable>
  );
}

function CellView({ cell, column }: { cell: Cell; column: Column }) {
  const tone =
    cell.tone === "accent"
      ? colors.accent
      : cell.tone === "good"
        ? colors.good
        : cell.tone === "warn"
          ? colors.warn
          : cell.tone === "bad"
            ? colors.bad
            : cell.tone === "muted"
              ? colors.muted
              : undefined;
  if (cell.pill) {
    return (
      <View
        style={[
          { width: column.width },
          column.align === "center" ? styles.pillCellCentre : styles.pillCell,
        ]}
      >
        {cell.color ? (
          <Pill label={cell.text} color={cell.color} />
        ) : (
          <Pill label={cell.text} variant={cell.tone === "good" ? "accent" : "dark"} />
        )}
      </View>
    );
  }
  const numeric = cell.banded !== undefined || /^[\d£—?]/.test(cell.text);
  const delta = cell.delta ?? 0;
  if (numeric) {
    return (
      <View style={[{ width: column.width }, styles.numberCell]}>
        <DisplayText
          size={type.numberMd}
          weight={700}
          color={cell.banded !== undefined ? bandColor(cell.banded) : (tone ?? colors.text)}
          tracking={0}
          numberOfLines={1}
        >
          {cell.text}
        </DisplayText>
        {delta !== 0 ? (
          <Caption
            color={delta > 0 !== Boolean(cell.lowerIsBetter) ? colors.good : colors.bad}
            style={styles.delta}
          >
            {delta > 0 ? "▲" : "▼"}
          </Caption>
        ) : null}
      </View>
    );
  }
  return (
    <Caption
      style={{ width: column.width }}
      align={column.align}
      color={tone ?? colors.label}
      numberOfLines={1}
    >
      {cell.text}
    </Caption>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 26,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.strip,
  },
  headerCell: { justifyContent: "center", minHeight: 26 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  grow: { flex: 1, minWidth: 128 },
  scroll: { minWidth: "100%" },
  table: { flex: 1 },
  numberCell: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center" },
  delta: { fontSize: 9, marginLeft: 1 },
  pillCell: { alignItems: "flex-end" },
  pillCellCentre: { alignItems: "center" },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
  empty: { padding: 14 },
});
