import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import type { PatternLevel, Run, World } from "../schema";
import { registerPlayer } from "../start/player";
import { applyTier, nextTierRank, TIER, tierFor, tierStanding, tierTable } from "./tier";

const base = registerPlayer(startPlayerStable(generateWorld("42")), {
  name: "Mark Knight",
  stable_name: "Knight Lodge",
  region: "newmarket",
  silks: {
    body: "sash",
    body_colour: "royal blue",
    body_colour_2: "white",
    sleeves: "plain",
    sleeve_colour: "royal blue",
    cap: "plain",
    cap_colour: "white",
  },
});
const playerId = base.player_stable_id as string;
const year = Number(base.current_date.slice(0, 4));
const others = base.stables.filter((s) => s.id !== playerId).map((s) => s.id);

let n = 0;
function run(
  stable: string,
  date: string,
  position: number,
  cls = 4,
  level: PatternLevel | null = null,
): Run {
  n++;
  return {
    id: `run_t${String(n).padStart(5, "0")}`,
    race_id: base.races[0]?.id ?? "race_x",
    horse_id: base.horses[0]?.id ?? "horse_x",
    stable_id: stable,
    jockey_person: "person_000001",
    date,
    track_id: base.tracks[0]?.id ?? "track_x",
    course_id: base.races[0]?.course_id ?? "course_x",
    distance_f: 8,
    going: 4,
    surface: "turf",
    class: cls,
    race_type: level ? "conditions" : "handicap",
    pattern_level: level,
    position,
    runners: 10,
    lengths_behind: position === 1 ? 0 : 2,
    weight_lb: 126,
    phrase: "",
    fatigue_added: 20,
    fitness_change: 0,
    staff_note: null,
    stewards_flag: false,
  };
}

const withRuns = (runs: Run[]): World => ({ ...base, runs: [...base.runs, ...runs] });

describe("licence tiers, simplified (DESIGN.md §9, 5 Dec 2026)", () => {
  it("ranks by rank alone: the top three, the top fifth, the top half", () => {
    expect(tierFor(1, 60, 5)).toBe("champion");
    expect(tierFor(3, 60, 5)).toBe("champion");
    expect(tierFor(4, 60, 5)).toBe("leading");
    expect(tierFor(12, 60, 5)).toBe("leading");
    expect(tierFor(13, 60, 5)).toBe("established");
    expect(tierFor(30, 60, 5)).toBe("established");
    expect(tierFor(31, 60, 5)).toBe("licensed");
    expect(tierFor(1, 60, 0)).toBe("licensed");
    expect(nextTierRank("licensed", 60)).toEqual({ tier: "established", rank: 30 });
    expect(nextTierRank("champion", 60)).toBeNull();
  });

  it("adds three seasons' points, weighted, a Group 1 worth twenty", () => {
    const date = `${year}-11-10`;
    const w = withRuns([
      run(playerId, `${year}-07-01`, 1, 1, "group1"),
      run(playerId, `${year - 1}-07-01`, 1, 4),
      run(playerId, `${year - 2}-07-01`, 2, 1, "group2"),
      run(playerId, `${year - 3}-07-01`, 1, 1, "group1"),
      run(playerId, `${year}-12-01`, 1, 1, "group1"),
    ]);
    const row = tierTable(w, date).find((r) => r.stable_id === playerId);
    // 20 + 2 × 0.6 + 14 / 3 × 0.3 = 22.6; four years back and after the day count nothing.
    expect(row?.points).toBe(22.6);
  });

  it("the review's standing sets the tier and the overdraft, with a message on a change", () => {
    // Forty yards with a win each; ours with two, so we rank first of forty-one.
    const runs = others.slice(0, 40).map((id) => run(id, `${year}-06-01`, 1, 5));
    const w = withRuns([
      ...runs,
      run(playerId, `${year}-06-02`, 1, 3),
      run(playerId, `${year}-06-03`, 1, 3),
    ]);
    const date = `${year}-11-10`;
    const standing = tierStanding(w, date);
    expect(standing).toMatchObject({ tier: "champion", before: "licensed", rank: 1, of: 41 });
    if (!standing) throw new Error("no standing");
    const after = applyTier(w, standing, date);
    expect(after.player?.tier).toBe("champion");
    expect(after.stables.find((s) => s.id === playerId)?.overdraft_limit).toBe(
      TIER.overdraft.champion,
    );
    expect(after.messages.at(-1)?.subject).toBe("The yard is now Champion");
    // No change, no message.
    const again = applyTier(after, { ...standing, before: "champion" }, date);
    expect(again.messages).toHaveLength(after.messages.length);
    // Nothing won: Licensed, however few yards.
    expect(tierStanding(base, date)?.tier).toBe("licensed");
  });
});
