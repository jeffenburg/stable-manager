import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { DisplayText, Label } from "./Text";
import { colors, lines, tapTarget, type } from "./tokens";

interface RacecardRowProps {
  number: number;
  /** The silks, drawn by the caller (the ui layer does not know the sim). */
  leading?: ReactNode;
  name: string;
  /** Jockey, age and sex, last run. Pass nodes to colour a claim. */
  subtitle: ReactNode;
  /** The price as the market writes it, with F/JF/CF for the favourite; omitted when there is no market. */
  odds?: string | null;
  /** Official rating; "—" when the horse has none. */
  or: number | null;
  /** Weight as "9-7"; empty before weights are published. */
  weight: string;
  /** The stall, shown in brackets after the name (4 Dec 2026, in place of a column); null before the draw. */
  draw: number | null;
  /** Our horse: accent name and a 10% orange tint. */
  ours?: boolean;
  onPress?: () => void;
  last?: boolean;
}

/** The racecard row from the notes: 44px, number · runner with a caption · OR · weight · draw. */
export function RacecardRow({
  number,
  leading,
  name,
  subtitle,
  odds,
  or,
  weight,
  draw,
  ours = false,
  onPress,
  last = false,
}: RacecardRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${number}, ${name}`}
      disabled={!onPress}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [
        styles.row,
        ours && styles.ours,
        pressed && styles.pressed,
        last && styles.last,
      ]}
    >
      <DisplayText
        size={type.numberSm}
        weight={700}
        color={colors.muted}
        align="center"
        style={styles.number}
      >
        {String(number)}
      </DisplayText>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.text}>
        <DisplayText
          size={type.numberMd}
          weight={700}
          color={ours ? colors.accent : colors.text}
          numberOfLines={1}
        >
          {name}
          {draw !== null ? (
            <DisplayText size={type.numberMd} weight={700} color={colors.muted}>
              {` (${draw})`}
            </DisplayText>
          ) : null}
        </DisplayText>
        <View style={styles.subtitle}>{subtitle}</View>
      </View>
      {odds !== undefined ? (
        <DisplayText
          size={type.numberSm}
          weight={700}
          align="center"
          color={odds?.endsWith("F") ? colors.accent : colors.textSoft}
          style={styles.odds}
          numberOfLines={1}
        >
          {odds ?? ""}
        </DisplayText>
      ) : null}
      <DisplayText size={type.numberMd} weight={700} align="center" style={styles.or}>
        {or === null ? "—" : String(or)}
      </DisplayText>
      <DisplayText size={type.numberMd} weight={700} align="center" style={styles.weight}>
        {weight}
      </DisplayText>
    </Pressable>
  );
}

export type RacecardHeaderKey = "number" | "mark" | "weight" | "draw";

interface RacecardHeaderProps {
  /** Which column is sorted and which way; the arrow sits on it. */
  sort?: { key: RacecardHeaderKey; dir: "asc" | "desc" } | null;
  onSort?: (key: RacecardHeaderKey) => void;
  /** Leave room for the silks column. */
  hasLeading?: boolean;
  /** The odds column sits before OR. */
  hasOdds?: boolean;
}

/** The column labels above the rows; the numeric ones sort on tap when `onSort` is given. */
export function RacecardHeader({
  sort = null,
  onSort,
  hasLeading = false,
  hasOdds = false,
}: RacecardHeaderProps) {
  const head = (key: RacecardHeaderKey, label: string, style: object) => {
    const active = sort?.key === key ? sort.dir : null;
    return (
      <Pressable
        accessibilityRole={onSort ? "button" : undefined}
        accessibilityLabel={`Sort by ${label}${active ? `, ${active === "asc" ? "ascending" : "descending"}` : ""}`}
        disabled={!onSort}
        onPress={() => onSort?.(key)}
        hitSlop={6}
        style={style}
      >
        <Label align="center" color={active ? colors.text : colors.muted} numberOfLines={1}>
          {label}
          {active ? (active === "asc" ? " ▲" : " ▾") : ""}
        </Label>
      </Pressable>
    );
  };
  return (
    <View style={styles.header}>
      {head("number", "No", styles.number)}
      {hasLeading ? <View style={styles.leading} /> : null}
      <Label style={styles.text}>Runner · jockey</Label>
      {hasOdds ? (
        <Label align="center" color={colors.muted} style={styles.odds}>
          Odds
        </Label>
      ) : null}
      {head("mark", "OR", styles.or)}
      {head("weight", "Wt", styles.weight)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: tapTarget,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 26,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.strip,
  },
  number: { width: 22 },
  leading: { width: 28, alignItems: "center" },
  text: { flex: 1, minWidth: 0 },
  subtitle: { flexDirection: "row", flexWrap: "wrap", marginTop: 1 },
  odds: { width: 46 },
  or: { width: 34 },
  weight: { width: 40 },
  ours: { backgroundColor: lines.ourTint },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
