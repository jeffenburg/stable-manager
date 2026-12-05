import {
  nextTierRank,
  type SeasonReview,
  TIER_NAME,
  type Tier,
  type TierStanding,
  type YearNumbers,
} from "@stable/sim";

/**
 * The season review's words (DESIGN.md §14 "Brief 6.4 screens"; 5 Dec 2026): the numbers
 * against last year, the place in the table, the reputation's move. Pure.
 */

export function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** "+3 on last year", "same as last year", "first season". */
export function deltaWords(
  key: keyof YearNumbers,
  now: YearNumbers,
  last: YearNumbers | null,
): string {
  if (!last) return "first season";
  const d = now[key] - last[key];
  if (d === 0) return "same as last year";
  if (key === "prize") {
    const k = Math.round(Math.abs(d) / 1000);
    return `${d > 0 ? "+" : "−"}£${k}k on last year`;
  }
  if (key === "strike_rate") return `${d > 0 ? "+" : "−"}${Math.abs(d)} points`;
  return `${d > 0 ? "+" : "−"}${Math.abs(d)} on last year`;
}

/** "Reputation 47, up 6 on last season" */
export function reputationWords(r: SeasonReview): string {
  if (r.reputation_before === null) return `Reputation ${r.reputation}`;
  const d = r.reputation - r.reputation_before;
  if (d === 0) return `Reputation ${r.reputation}, unchanged`;
  return `Reputation ${r.reputation}, ${d > 0 ? "up" : "down"} ${Math.abs(d)} on last season`;
}

export const TIER_WORDS: Record<NonNullable<SeasonReview["best_day"]>["tier"], string> = {
  career_day: "Career day",
  big_day: "Big day",
  pleased: "A good day",
  routine: "The best of it",
};

/** "£84,300" without pence. */
export function pounds(n: number): string {
  return `£${Math.round(n).toLocaleString("en-GB")}`;
}

/** "Ranked 14th of 60 on three seasons' record · 22.6 points" */
export function standingWords(s: TierStanding): string {
  return `Ranked ${ordinal(s.rank)} of ${s.of} on three seasons' record · ${s.points} ${s.points === 1 ? "point" : "points"}`;
}

/** "Top 12 for Leading", or the top of the tree. */
export function nextTierWords(tier: Tier, of: number): string {
  const next = nextTierRank(tier, of);
  return next ? `Top ${next.rank} for ${TIER_NAME[next.tier]}` : "The top of the tree.";
}

/** "Licensed → Established", or the tier alone when it held. */
export function tierChangeWords(s: TierStanding): string {
  return s.tier === s.before ? TIER_NAME[s.tier] : `${TIER_NAME[s.before]} → ${TIER_NAME[s.tier]}`;
}
