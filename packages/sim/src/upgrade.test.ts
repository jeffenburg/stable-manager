import { describe, expect, it } from "vitest";
import { overallAbility, ratingFromAbility } from "./generate/ability";
import { legacyValueFromAbility } from "./generate/horse";
import { generateWorld } from "./generate/world";
import type { World } from "./schema";
import { racingAge } from "./time/date";
import { RATING_SCALE, rescaleMark, upgradeWorld } from "./upgrade";

const world = generateWorld("42", { horses: 600, stables: 20 });

/** The same world as an older save would hold it: old marks, old values, no scale. */
function asOldSave(w: World): World {
  const { rating_scale: _scale, ...rest } = w;
  return {
    ...rest,
    horses: w.horses.map((h) => {
      const a = overallAbility(h.true_attributes);
      return {
        ...h,
        value: Math.round(legacyValueFromAbility(a, racingAge(h.dob, w.current_date)) / 100) * 100,
        state: {
          ...h.state,
          handicap_marks: h.state.handicap_marks.map((m) => ({
            ...m,
            mark: m.mark === null ? null : Math.round(0.9 * a + 25),
          })),
        },
      };
    }),
  };
}

describe("upgrading an older save", () => {
  it("leaves marks of 70 and below alone and stretches the top", () => {
    expect(rescaleMark(55)).toBe(55);
    expect(rescaleMark(70)).toBe(70);
    expect(rescaleMark(88)).toBeGreaterThan(90);
    expect(rescaleMark(97)).toBeGreaterThan(115);
    for (let m = 40; m <= 100; m++)
      expect(rescaleMark(m + 1)).toBeGreaterThanOrEqual(rescaleMark(m));
  });

  it("puts an old save's marks and values on the current scale, once", () => {
    const old = asOldSave(world);
    expect(old.rating_scale).toBeUndefined();
    const up = upgradeWorld(old);
    expect(up.rating_scale).toBe(RATING_SCALE);
    for (const [i, h] of up.horses.entries()) {
      const before = old.horses[i];
      if (!before) continue;
      const a = overallAbility(h.true_attributes);
      const mark = h.state.handicap_marks[0]?.mark ?? null;
      // Old marks were rounded; at the steep top a rounding is worth up to two pounds.
      if (mark !== null) expect(Math.abs(mark - ratingFromAbility(a))).toBeLessThanOrEqual(2.5);
      expect(h.value).toBeGreaterThanOrEqual(before.value);
    }
    // Idempotent, and a world already on the scale is returned as it is.
    expect(upgradeWorld(up)).toBe(up);
    expect(upgradeWorld(world)).toBe(world);
  });
});
