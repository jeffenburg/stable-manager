import { generateWorld, silksKey, silksProblems, startPlayerStable } from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  applyChange,
  DEFAULT_SILKS,
  makeMine,
  ownerOf,
  randomSilks,
  readableSeed,
  suggestStableName,
  takenSilks,
} from "./silks-picker";

describe("silks picker", () => {
  it("lets the cap and sleeves have a pattern colour of their own, never their base's", () => {
    const spotted = applyChange(DEFAULT_SILKS, { cap: "spots", cap_colour: "white" });
    // Spots in the body's second colour (white) on a white cap would vanish: the base moves.
    expect(silksProblems(spotted)).toEqual([]);
    const red = applyChange(spotted, { cap_colour_2: "red" });
    expect(red.cap_colour_2).toBe("red");
    expect(silksProblems(red)).toEqual([]);
    // The pattern set to the base: the base moves. The base set to the pattern: the pattern moves.
    const clash = applyChange(red, { cap_colour_2: red.cap_colour });
    expect(clash.cap_colour_2).toBe(red.cap_colour);
    expect(silksProblems(clash)).toEqual([]);
    const clash2 = applyChange(red, { cap_colour: "red" });
    expect(clash2.cap_colour).toBe("red");
    expect(silksProblems(clash2)).toEqual([]);
    const sleeves = applyChange(DEFAULT_SILKS, { sleeves: "hooped", sleeve_colour_2: "yellow" });
    expect(silksProblems(sleeves)).toEqual([]);
  });

  it("Surprise me draws sound silks nobody has, the same for the same seed", () => {
    const taken = new Map<string, string>();
    for (let i = 0; i < 50; i++) {
      const s = randomSilks(`t${i}`, taken);
      expect(silksProblems(s)).toEqual([]);
      expect(taken.has(silksKey(s))).toBe(false);
      taken.set(silksKey(s), "someone");
    }
    expect(randomSilks("x", null)).toEqual(randomSilks("x", null));
  });

  it("keeps a spec sound through any change", () => {
    const sameAsBody = applyChange(DEFAULT_SILKS, { body_colour_2: "royal blue" });
    expect(sameAsBody.body_colour_2).toBe("royal blue");
    expect(sameAsBody.body_colour).not.toBe("royal blue");
    const bodyToWhite = applyChange(DEFAULT_SILKS, { body_colour: "white" });
    expect(bodyToWhite.body_colour).toBe("white");
    expect(bodyToWhite.body_colour_2).toBe("royal blue");
    const cap = applyChange(DEFAULT_SILKS, { cap: "star" }); // cap white, pattern white
    expect(cap.cap_colour).toBe("royal blue");
    const sleeves = applyChange(
      { ...DEFAULT_SILKS, sleeve_colour: "white" },
      { sleeves: "hooped" },
    );
    expect(sleeves.sleeve_colour).toBe("royal blue");
    for (const spec of [sameAsBody, bodyToWhite, cap, sleeves]) {
      expect(silksProblems(spec)).toEqual([]);
    }
  });

  it("finds the owner of a combination and nudges the cap to make it free", () => {
    const world = startPlayerStable(generateWorld("42"));
    const taken = takenSilks(world);
    const owner = world.people.find((p) => p.role === "owner");
    if (owner?.role !== "owner") throw new Error("no owner");
    expect(ownerOf(owner.silks, taken)).toBe(`${owner.first_name.charAt(0)}. ${owner.last_name}`);
    const mine = makeMine(owner.silks, taken);
    expect(ownerOf(mine, taken)).toBeNull();
    expect(mine.body).toBe(owner.silks.body);
    expect(mine.body_colour).toBe(owner.silks.body_colour);
    expect(mine.sleeves).toBe(owner.silks.sleeves);
    expect(mine.cap).not.toBe(owner.silks.cap);
    expect(silksProblems(mine)).toEqual([]);
    expect(silksKey(makeMine(DEFAULT_SILKS, new Map()))).not.toBe(silksKey(DEFAULT_SILKS));
    expect(ownerOf(DEFAULT_SILKS, new Map())).toBeNull();
  });

  it("suggests a stable name from the surname and makes readable seeds", () => {
    expect(suggestStableName("Mark Knight")).toMatch(/^Knight (House|Lodge|Stables)$/);
    expect(suggestStableName("Mark Knight")).toBe(suggestStableName("mark knight"));
    expect(suggestStableName("")).toBe("");
    expect(readableSeed(0.5, 0)).toMatch(/^[0-9a-f]{4}-kestrel$/);
    expect(readableSeed(0.999999, 0.999999)).toMatch(/^[0-9a-f]{4}-[a-z]+$/);
  });
});
