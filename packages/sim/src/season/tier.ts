import { nextMessageId } from "../racing/messages";
import type { IsoDate, Message, PatternLevel, Tier, TierStanding, World } from "../schema";

/**
 * Licence tiers, simplified (DESIGN.md §9 "Reputation and licence tiers"; brief 6.4 step 7,
 * 5 Dec 2026): performance alone, ranked against the other yards. At each turf review every
 * yard's record points over three seasons are added up and ranked; the player's rank sets the
 * tier, and the tier sets the overdraft limit. Pure.
 */
export const TIER = {
  /** The weight of each season: this year, last year, the year before. */
  seasons: [1, 0.6, 0.3],
  /** A win by class, when not a pattern race. */
  winByClass: { 1: 5, 2: 4, 3: 3, 4: 2, 5: 1.5, 6: 1, 7: 1 } as Record<number, number>,
  winPattern: { listed: 8, group3: 10, group2: 14, group1: 20 } as Record<PatternLevel, number>,
  /** Second or third in a pattern race: this share of the win. */
  patternPlace: 1 / 3,
  /** The tier by rank: the top three Champion, the top fifth Leading, the top half Established. */
  championTop: 3,
  leadingShare: 0.2,
  establishedShare: 0.5,
  /** The bank's overdraft limit by tier. */
  overdraft: {
    licensed: 10_000,
    established: 25_000,
    leading: 50_000,
    champion: 100_000,
  } as Record<Tier, number>,
} as const;

export const TIER_ORDER: readonly Tier[] = ["licensed", "established", "leading", "champion"];

export const TIER_NAME: Record<Tier, string> = {
  licensed: "Licensed",
  established: "Established",
  leading: "Leading",
  champion: "Champion",
};

/** The points one run earns. */
function runPoints(cls: number, level: PatternLevel | null, position: number): number {
  if (position === 1) return level ? TIER.winPattern[level] : (TIER.winByClass[cls] ?? 1);
  if (level && position <= 3) return TIER.winPattern[level] * TIER.patternPlace;
  return 0;
}

/**
 * Every yard's record points over three seasons to `date`, highest first (ties by id), the
 * yards with no runs in the three seasons left out.
 */
export function tierTable(
  world: World,
  date: IsoDate,
): Array<{ stable_id: string; points: number }> {
  const year = Number(date.slice(0, 4));
  const points = new Map<string, number>();
  for (const run of world.runs) {
    if (run.date > date) continue;
    const weight = TIER.seasons[year - Number(run.date.slice(0, 4))];
    if (weight === undefined) continue;
    const p = runPoints(run.class, run.pattern_level, run.position) * weight;
    points.set(run.stable_id, (points.get(run.stable_id) ?? 0) + p);
  }
  if (world.player_stable_id && !points.has(world.player_stable_id))
    points.set(world.player_stable_id, 0);
  return [...points.entries()]
    .map(([stable_id, p]) => ({ stable_id, points: Math.round(p * 10) / 10 }))
    .sort((a, b) => b.points - a.points || (a.stable_id < b.stable_id ? -1 : 1));
}

/** The tier a rank earns among `of` yards; no points, no rise. */
export function tierFor(rank: number, of: number, points: number): Tier {
  if (points <= 0) return "licensed";
  if (rank <= TIER.championTop) return "champion";
  if (rank <= Math.ceil(of * TIER.leadingShare)) return "leading";
  if (rank <= Math.ceil(of * TIER.establishedShare)) return "established";
  return "licensed";
}

/** The rank the next tier up needs, or null at the top. */
export function nextTierRank(tier: Tier, of: number): { tier: Tier; rank: number } | null {
  if (tier === "champion") return null;
  if (tier === "leading") return { tier: "champion", rank: TIER.championTop };
  if (tier === "established") return { tier: "leading", rank: Math.ceil(of * TIER.leadingShare) };
  return { tier: "established", rank: Math.ceil(of * TIER.establishedShare) };
}

/** The player's standing today: points, rank, and the tier they earn. */
export function tierStanding(world: World, date: IsoDate): TierStanding | null {
  const playerId = world.player_stable_id;
  if (!playerId || !world.player) return null;
  const table = tierTable(world, date);
  const i = table.findIndex((r) => r.stable_id === playerId);
  const rank = i + 1;
  const points = table[i]?.points ?? 0;
  const before = world.player.tier ?? "licensed";
  return { tier: tierFor(rank, table.length, points), before, points, rank, of: table.length };
}

/**
 * The turf review sets the tier (DESIGN.md §9): the player's new tier, the overdraft limit
 * that goes with it, and on a change a message from the office.
 */
export function applyTier(world: World, standing: TierStanding, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId || !world.player) return world;
  let w: World = {
    ...world,
    player: { ...world.player, tier: standing.tier },
    stables: world.stables.map((s) =>
      s.id === playerId ? { ...s, overdraft_limit: TIER.overdraft[standing.tier] } : s,
    ),
  };
  if (standing.tier === standing.before) return w;
  const up = TIER_ORDER.indexOf(standing.tier) > TIER_ORDER.indexOf(standing.before);
  const name = TIER_NAME[standing.tier];
  const limit = `£${TIER.overdraft[standing.tier].toLocaleString("en-GB")}`;
  const body = [
    up
      ? `Congratulations. On three seasons' results the yard is now ${name}: ${ordinalWords(standing.rank)} of ${standing.of} yards on the record.`
      : `On three seasons' results the yard drops to ${name}: ${ordinalWords(standing.rank)} of ${standing.of} yards on the record.`,
    up
      ? `The bank has raised the overdraft limit to ${limit}.`
      : `The bank has brought the overdraft limit down to ${limit}; it applies from today.`,
    up ? "People will notice." : "A good season puts it right.",
  ];
  const message: Message = {
    id: nextMessageId(w),
    stable_id: playerId,
    date,
    kind: "season_review",
    from_person: null,
    subject: up ? `The yard is now ${name}` : `The yard drops to ${name}`,
    body: body.join("\n\n"),
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
  w = { ...w, messages: [...w.messages, message] };
  return w;
}

function ordinalWords(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}
