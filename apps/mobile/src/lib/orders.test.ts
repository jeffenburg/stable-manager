import { PLAIN_ORDERS } from "@stable/sim";
import { describe, expect, it } from "vitest";
import { moreCount, quirkWords, usualWords } from "./orders";

describe("orders and quirks in words (5 Dec 2026)", () => {
  it("reads quirks, the more instructions set, and usual instructions", () => {
    expect(quirkWords([])).toBe("None known");
    expect(quirkWords(["keen", "idles"])).toBe("Keen, idles in front");
    expect(moreCount(PLAIN_ORDERS)).toBe(0);
    expect(moreCount({ ...PLAIN_ORDERS, cover: "get", hold_front: true })).toBe(2);
    expect(usualWords({ state: {} })).toMatch(/^None set/);
    expect(
      usualWords({
        state: {
          usual: {
            instructions: "hold_up",
            effort: "normal",
            more: { ...PLAIN_ORDERS, cover: "get" },
          },
        },
      }),
    ).toBe("Hold up · get cover");
  });
});
