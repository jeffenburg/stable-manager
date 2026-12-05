import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import {
  BODY_DESIGNS,
  CAP_DESIGNS,
  describeSilks,
  parseSilks,
  SILKS_COLOURS,
  type SilksSpec,
  SilksSpecSchema,
  SLEEVE_DESIGNS,
  silksProblems,
} from "./silks";

const hartley: SilksSpec = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
};

describe("silks text", () => {
  it("writes the racecard text from the mockup", () => {
    expect(describeSilks(hartley)).toBe("Royal blue, white sash, white cap");
  });

  it("names sleeves only when they differ, and two-colour bodies as a pair", () => {
    expect(describeSilks({ ...hartley, sleeve_colour: "white" })).toBe(
      "Royal blue, white sash, white sleeves, white cap",
    );
    expect(describeSilks({ ...hartley, body: "quarters" })).toBe(
      "Royal blue and white quarters, white cap",
    );
    expect(
      describeSilks({
        ...hartley,
        body: "plain",
        sleeves: "hooped",
        sleeve_colour: "royal blue",
        cap: "quartered",
        cap_colour: "royal blue",
      }),
    ).toBe("Royal blue, royal blue and white hooped sleeves, royal blue and white quartered cap");
  });

  it("round-trips through the description for every design and many random specs", () => {
    const rng = createRng("silks-text");
    const colours = SILKS_COLOURS.map((c) => c.name);
    const specs: SilksSpec[] = [];
    for (const body of BODY_DESIGNS)
      for (const sleeves of SLEEVE_DESIGNS)
        for (const cap of CAP_DESIGNS)
          specs.push({
            ...hartley,
            body,
            sleeves,
            cap,
            cap_colour: cap === "plain" ? "white" : "royal blue",
          });
    for (let i = 0; i < 2000; i++) {
      const c1 = rng.pick(colours);
      let c2 = rng.pick(colours);
      while (c2 === c1) c2 = rng.pick(colours);
      let sc = rng.pick(colours);
      let cc = rng.pick(colours);
      const sleeves = rng.pick(SLEEVE_DESIGNS);
      const cap = rng.pick(CAP_DESIGNS);
      if (sleeves !== "plain" && sc === c2) sc = c1;
      if (cap !== "plain" && cc === c2) cc = c1;
      specs.push({
        body: rng.pick(BODY_DESIGNS),
        body_colour: c1,
        body_colour_2: c2,
        sleeves,
        sleeve_colour: sc,
        cap,
        cap_colour: cc,
      });
    }
    for (const spec of specs) {
      expect(silksProblems(spec)).toEqual([]);
      const text = describeSilks(spec);
      const parsed = parseSilks(text);
      expect(parsed, text).not.toBeNull();
      if (!parsed) continue;
      expect(SilksSpecSchema.safeParse(parsed).success).toBe(true);
      expect(describeSilks(parsed)).toBe(text);
      const secondColourShown =
        spec.body !== "plain" || spec.sleeves !== "plain" || spec.cap !== "plain";
      if (secondColourShown) expect(parsed).toEqual(spec);
    }
  });

  it("gives the sleeves and cap pattern colours of their own, read and parsed back (5 Dec 2026)", () => {
    const own: SilksSpec = {
      body: "hoops",
      body_colour: "royal blue",
      body_colour_2: "yellow",
      sleeves: "plain",
      sleeve_colour: "royal blue",
      cap: "spots",
      cap_colour: "white",
      cap_colour_2: "red",
    };
    expect(silksProblems(own)).toEqual([]);
    const text = describeSilks(own);
    expect(text).toBe("Royal blue, yellow hoops, white and red spotted cap");
    expect(parseSilks(text)).toEqual(own);
    expect(silksProblems({ ...own, cap_colour: "red" })).toHaveLength(1);
    // Without its own, the cap's pattern is the body's second colour, as before.
    const { cap_colour_2: _, ...shared } = own;
    expect(describeSilks(shared)).toBe("Royal blue, yellow hoops, white and yellow spotted cap");
  });

  it("rejects text it did not write", () => {
    expect(parseSilks("Tartan, with bells on")).toBeNull();
    expect(parseSilks("Royal blue, white sash")).toBeNull();
    expect(parseSilks("Royal blue, white sash, white cap, extra")).toBeNull();
  });

  it("flags a pattern that would vanish", () => {
    expect(silksProblems({ ...hartley, body_colour_2: "royal blue" })).toHaveLength(1);
    expect(silksProblems({ ...hartley, cap: "star", cap_colour: "white" })).toHaveLength(1);
  });
});
