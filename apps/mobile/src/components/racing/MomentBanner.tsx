import type { MomentRecord } from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { formatMoney } from "../../lib/format";
import { Caption, colors, DisplayText } from "../../ui";

/**
 * The moment's weight on a screen (DESIGN.md §12, §14; 4 Dec 2026): a career day in gold,
 * a big day on the accent, a bad day in a quiet red. Says why in the yard's words, and on a
 * best result yet puts the prize beside the yard's previous best. Nothing for a routine or
 * a pleased day: the banner means something because most results do not get one.
 */

export const GOLD = {
  bg: ["#4a360a", "#a8851d", "#6e5410"] as const,
  border: "#f0d36a",
  text: "#fff1c2",
};

const REASON_WORDS: Record<string, string> = {
  first_winner: "the yard's first winner",
  first_winner_for_owner: "a first winner for the owner",
  first_big_track_winner: "a first winner at a big track",
  biggest_prize: "best result yet",
  biggest_prize_by_far: "by a distance",
  first_pattern_place: "the yard's first black type",
  first_pattern_winner: "the yard's first pattern winner",
  group_one: "a Group 1",
  outran_expectation: "ran above the book",
  far_outran_expectation: "ran far above the book",
  comeback: "back from injury",
  long_break: "first run after a break",
  debut: "won on debut",
  written_off: "the handicapper had given up",
  expected_to_win: "fancied and beaten",
  big_meeting: "on a big day",
  well_beaten: "beaten a long way",
};

export function momentShows(m: MomentRecord | null | undefined): boolean {
  return !!m && (m.tier === "career_day" || m.tier === "big_day" || m.blow >= 3);
}

export function MomentBanner({
  moment,
  horseName,
  compact = false,
}: {
  moment: MomentRecord;
  /** Named when the banner stands apart from the horse (the result card). */
  horseName?: string;
  compact?: boolean;
}) {
  if (!momentShows(moment)) return null;
  const career = moment.tier === "career_day";
  const big = moment.tier === "big_day";
  const title = career ? "A career day for the yard" : big ? "A big day for the yard" : "A bad day";
  const reasons = moment.reasons
    .filter((r) =>
      career || big ? !["expected_to_win", "big_meeting", "well_beaten"].includes(r) : true,
    )
    .map((r) => REASON_WORDS[r] ?? null)
    .filter((w): w is string => w !== null);
  const best =
    (career || big) && moment.reasons.includes("biggest_prize")
      ? moment.previous_best_prize > 0
        ? `${formatMoney(moment.prize)} · previous best ${formatMoney(moment.previous_best_prize)}`
        : `${formatMoney(moment.prize)} · the yard's first prize of any size`
      : null;
  const text = career || big ? GOLD.text : "#f6d8d2";
  return (
    <View
      style={[
        styles.wrap,
        compact && styles.compact,
        {
          borderColor: career ? GOLD.border : big ? colors.accentBright : "rgba(220,90,80,0.6)",
        },
      ]}
    >
      <LinearGradient
        colors={
          career
            ? [...GOLD.bg]
            : big
              ? ["#5a2f0a", "#b8641a", "#6e3b0d"]
              : ["#3a1b18", "#5a2a26", "#3a1b18"]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <DisplayText
        size={compact ? 13 : 16}
        weight={800}
        uppercase
        tracking={0.12}
        color={text}
        align="center"
      >
        {title}
        {horseName ? ` · ${horseName}` : ""}
      </DisplayText>
      {best ? (
        <DisplayText size={compact ? 12 : 14} weight={700} color={text} align="center">
          {best}
        </DisplayText>
      ) : null}
      {reasons.length > 0 ? (
        <Caption color={text} align="center" style={styles.reasons}>
          {reasons.join(" · ")}
        </Caption>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 3,
    overflow: "hidden",
  },
  compact: { paddingVertical: 7, paddingHorizontal: 10 },
  reasons: { opacity: 0.9 },
});
