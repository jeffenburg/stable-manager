import { describe, expect, it } from "vitest";
import { deltaWords, ordinal, reputationWords } from "./review";

const n = { runs: 40, wins: 8, places: 12, strike_rate: 20, prize: 84_300 };

describe("the season review's words", () => {
  it("sets this year against last", () => {
    expect(deltaWords("wins", n, null)).toBe("first season");
    expect(deltaWords("wins", n, { ...n, wins: 5 })).toBe("+3 on last year");
    expect(deltaWords("wins", n, n)).toBe("same as last year");
    expect(deltaWords("prize", n, { ...n, prize: 100_000 })).toBe("−£16k on last year");
    expect(deltaWords("strike_rate", n, { ...n, strike_rate: 14 })).toBe("+6 points");
  });

  it("says places and the reputation's move", () => {
    expect([1, 2, 3, 4, 11, 12, 21, 22].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "21st",
      "22nd",
    ]);
    const base = {
      reputation: 47,
      reputation_before: 41,
    } as Parameters<typeof reputationWords>[0];
    expect(reputationWords(base)).toBe("Reputation 47, up 6 on last season");
    expect(reputationWords({ ...base, reputation_before: null })).toBe("Reputation 47");
  });
});
