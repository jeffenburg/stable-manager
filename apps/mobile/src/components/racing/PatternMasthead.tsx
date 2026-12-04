import { Ionicons } from "@expo/vector-icons";
import type { PatternLevel, Race } from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { formatMoney } from "../../lib/format";
import { raceTitle } from "../../lib/races";
import { BodyText, DisplayText, shadow } from "../../ui";

/**
 * A pattern race opens on its own masthead (DESIGN.md §14, 4 Dec 2026): the level spelled
 * out between rules, the name large, the day and the course, a line on what the grade
 * means, and the money in the grade's metal. Gold for a Group 1 with the trophy as a
 * watermark, silver for a Group 2, bronze for a Group 3, dark black type for Listed. The
 * ordinary race keeps its plain title; this is what makes a Group 1 feel like one.
 */

const LOOK: Record<
  PatternLevel,
  {
    word: string;
    colors: readonly [string, string, ...string[]];
    locations: readonly [number, number, ...number[]];
    border: string;
    text: string;
    strong: string;
    money: string;
    character: string;
    trophy: boolean;
  }
> = {
  group1: {
    word: "Group One",
    colors: ["#4a360a", "#9a7a1c", "#d4af37", "#7a5c12", "#3b2a06"],
    locations: [0, 0.3, 0.52, 0.8, 1],
    border: "#f0d36a",
    text: "#fff1c2",
    strong: "#ffffff",
    money: "#ffe79a",
    character:
      "The championship grade. The best of the season meet here, and the record keeps their names.",
    trophy: true,
  },
  group2: {
    word: "Group Two",
    colors: ["#2b2e35", "#7a808c", "#c3c6ce", "#6a7079", "#262930"],
    locations: [0, 0.3, 0.52, 0.8, 1],
    border: "#e3e6ec",
    text: "#f2f3f6",
    strong: "#ffffff",
    money: "#ffffff",
    character: "A step below the championship races, and more often than not the step up to them.",
    trophy: false,
  },
  group3: {
    word: "Group Three",
    colors: ["#2e1a0c", "#7e4b22", "#b86f38", "#64391a", "#2a170b"],
    locations: [0, 0.3, 0.52, 0.8, 1],
    border: "#e0a46c",
    text: "#f9e8d8",
    strong: "#ffffff",
    money: "#ffd9b5",
    character: "Black type at the top table. A win here follows a horse, and its family, for life.",
    trophy: false,
  },
  listed: {
    word: "Listed Race",
    colors: ["#1b211d", "#2d3a33", "#1b211d"],
    locations: [0, 0.5, 1],
    border: "rgba(255,255,255,0.28)",
    text: "#e9e2d2",
    strong: "#ffffff",
    money: "#f1e6c8",
    character: "Black type: the first rung of the pattern, and the first a horse has to earn.",
    trophy: false,
  },
};

export function PatternMasthead({
  race,
  level,
  when,
  where,
  line,
  winnerPrize,
}: {
  race: Race;
  level: PatternLevel;
  /** "Sat 6 Jun · 3:35". */
  when: string;
  /** "Epsom Downs". */
  where: string;
  /** The screen's own facts line: runners and going, or conditions and status. */
  line: string;
  winnerPrize: number;
}) {
  const look = LOOK[level];
  return (
    <View style={[styles.wrap, { borderColor: look.border }]}>
      <LinearGradient
        colors={look.colors}
        locations={look.locations}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.sheen} pointerEvents="none" />
      {look.trophy ? (
        <Ionicons
          name="trophy"
          size={132}
          color="rgba(255,255,255,0.10)"
          style={styles.watermark}
        />
      ) : null}
      <View style={styles.rules}>
        <View style={[styles.rule, { backgroundColor: look.border }]} />
        <DisplayText size={12} weight={800} uppercase tracking={0.32} color={look.text}>
          {look.word}
        </DisplayText>
        <View style={[styles.rule, { backgroundColor: look.border }]} />
      </View>
      <DisplayText
        size={level === "group1" ? 38 : 32}
        weight={800}
        uppercase
        tracking={0.01}
        align="center"
        color={look.strong}
        style={[shadow.text, styles.name]}
      >
        {raceTitle(race)}
      </DisplayText>
      <DisplayText size={13} weight={700} uppercase tracking={0.1} align="center" color={look.text}>
        {when} · {where}
      </DisplayText>
      <BodyText size={13} italic align="center" color={look.text} style={styles.character}>
        {look.character}
      </BodyText>
      <View style={styles.moneyRow}>
        <DisplayText size={30} weight={800} tracking={0} color={look.money} style={shadow.text}>
          {formatMoney(race.prize_fund)}
        </DisplayText>
        <DisplayText size={11} weight={700} uppercase tracking={0.1} color={look.text}>
          {formatMoney(winnerPrize)} to the winner
        </DisplayText>
      </View>
      <BodyText size={12} align="center" color={look.text} style={styles.line}>
        {line}
      </BodyText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    overflow: "hidden",
    gap: 6,
    alignItems: "center",
  },
  sheen: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: "45%",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  watermark: { position: "absolute", right: -18, bottom: -22, transform: [{ rotate: "-12deg" }] },
  rules: { flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "stretch" },
  rule: { flex: 1, height: 1, opacity: 0.7 },
  name: { marginTop: 2 },
  character: { marginTop: 2, maxWidth: 320 },
  moneyRow: { alignItems: "center", gap: 0, marginTop: 4 },
  line: { marginTop: 2, opacity: 0.9 },
});
