import { z } from "zod";

/**
 * Racing silks as a spec, not an image (DESIGN.md §9 "Silks"): a body design
 * in two colours, a sleeve design and a cap design from registered sets, in
 * the 18 registered colours. The client renders the spec as one SVG; the same
 * spec produces the racecard text ("Royal blue, white sash, white cap").
 * The game's accent (#f08a24) is deliberately absent from the palette.
 */

export const SILKS_COLOURS = [
  { name: "beige", hex: "#d8c3a8" },
  { name: "black", hex: "#17181a" },
  { name: "brown", hex: "#6b4a2b" },
  { name: "dark blue", hex: "#14213d" },
  { name: "dark green", hex: "#1b4d3e" },
  { name: "emerald green", hex: "#0f7a3d" },
  { name: "grey", hex: "#8f949a" },
  { name: "light blue", hex: "#7fb3e0" },
  { name: "light green", hex: "#8fce7a" },
  { name: "maroon", hex: "#7a1f2b" },
  { name: "mauve", hex: "#b07aa0" },
  /** Burnt, well away from the interface accent. */
  { name: "orange", hex: "#c9521a" },
  { name: "pink", hex: "#e58ab3" },
  { name: "purple", hex: "#5b2a86" },
  { name: "red", hex: "#c8242b" },
  { name: "royal blue", hex: "#1e40af" },
  { name: "white", hex: "#f4f1ea" },
  { name: "yellow", hex: "#f2cc3c" },
] as const;

export type SilksColour = (typeof SILKS_COLOURS)[number]["name"];
const colourNames = SILKS_COLOURS.map((c) => c.name) as [SilksColour, ...SilksColour[]];
export const SilksColourSchema = z.enum(colourNames);

export const SILKS_HEX: Record<SilksColour, string> = Object.fromEntries(
  SILKS_COLOURS.map((c) => [c.name, c.hex]),
) as Record<SilksColour, string>;

export const BODY_DESIGNS = [
  "plain",
  "hoops",
  "stripes",
  "sash",
  "check",
  "quarters",
  "star",
  "chevron",
  "diamond",
  "cross_belts",
  "halved",
  "spots",
  "epaulets",
] as const;
export const BodyDesignSchema = z.enum(BODY_DESIGNS);
export type BodyDesign = z.infer<typeof BodyDesignSchema>;

export const SLEEVE_DESIGNS = [
  "plain",
  "hooped",
  "armlets",
  "striped",
  "halved",
  "chevrons",
  "spots",
] as const;
export const SleeveDesignSchema = z.enum(SLEEVE_DESIGNS);
export type SleeveDesign = z.infer<typeof SleeveDesignSchema>;

export const CAP_DESIGNS = [
  "plain",
  "quartered",
  "star",
  "hooped",
  "striped",
  "spots",
  "check",
] as const;
export const CapDesignSchema = z.enum(CAP_DESIGNS);
export type CapDesign = z.infer<typeof CapDesignSchema>;

/**
 * The second colour (`body_colour_2`) is the pattern colour everywhere: on the
 * body design, on a patterned sleeve over `sleeve_colour`, and on a patterned
 * cap over `cap_colour`; unless the sleeves or cap carry a pattern colour of
 * their own (`sleeve_colour_2`, `cap_colour_2`, 5 Dec 2026; optional, so older
 * silks read as before). `silksProblems` says when a pattern would vanish.
 */
export const SilksSpecSchema = z.strictObject({
  body: BodyDesignSchema,
  body_colour: SilksColourSchema,
  body_colour_2: SilksColourSchema,
  sleeves: SleeveDesignSchema,
  sleeve_colour: SilksColourSchema,
  cap: CapDesignSchema,
  cap_colour: SilksColourSchema,
  sleeve_colour_2: SilksColourSchema.optional(),
  cap_colour_2: SilksColourSchema.optional(),
});
export type SilksSpec = z.infer<typeof SilksSpecSchema>;

/** The colour of a patterned sleeve's pattern: its own, else the body's second colour. */
export function sleevePatternColour(spec: SilksSpec): SilksColour {
  return spec.sleeve_colour_2 ?? spec.body_colour_2;
}

/** The colour of a patterned cap's pattern: its own, else the body's second colour. */
export function capPatternColour(spec: SilksSpec): SilksColour {
  return spec.cap_colour_2 ?? spec.body_colour_2;
}

/** Human-readable problems with a spec, empty when it is sound. */
export function silksProblems(spec: SilksSpec): string[] {
  const out: string[] = [];
  if (spec.body !== "plain" && spec.body_colour === spec.body_colour_2)
    out.push("the body design is in the same colour as the body");
  if (spec.sleeves !== "plain" && spec.sleeve_colour === sleevePatternColour(spec))
    out.push("the sleeve design is in the same colour as the sleeves");
  if (spec.cap !== "plain" && spec.cap_colour === capPatternColour(spec))
    out.push("the cap design is in the same colour as the cap");
  return out;
}

/** A stable key for uniqueness checks. */
export function silksKey(spec: SilksSpec): string {
  return [
    spec.body,
    spec.body_colour,
    spec.body_colour_2,
    spec.sleeves,
    spec.sleeve_colour,
    spec.cap,
    spec.cap_colour,
    // Resolved, so a spec with its own pattern colours keys apart and an older one keys as before.
    sleevePatternColour(spec),
    capPatternColour(spec),
  ].join("|");
}

/** Hex for a registered colour. */
export function silksHex(colour: SilksColour): string {
  return SILKS_HEX[colour];
}

// ---------------------------------------------------------------------------
// Racecard text

/** Body designs described as "<c1> and <c2> <word>": two colours share the body. */
const TWO_COLOUR_BODY: Partial<Record<BodyDesign, string>> = {
  quarters: "quarters",
  halved: "halved",
};

const BODY_WORD: Record<Exclude<BodyDesign, "plain">, string> = {
  hoops: "hoops",
  stripes: "stripes",
  sash: "sash",
  check: "check",
  quarters: "quarters",
  star: "star",
  chevron: "chevron",
  diamond: "diamond",
  cross_belts: "cross belts",
  halved: "halved",
  spots: "spots",
  epaulets: "epaulets",
};

const SLEEVE_WORD: Record<Exclude<SleeveDesign, "plain">, string> = {
  hooped: "hooped",
  armlets: "armlet",
  striped: "striped",
  halved: "halved",
  chevrons: "chevron",
  spots: "spotted",
};

const CAP_WORD: Record<Exclude<CapDesign, "plain">, string> = {
  quartered: "quartered",
  star: "star",
  hooped: "hooped",
  striped: "striped",
  spots: "spotted",
  check: "check",
};

/**
 * "Royal blue, white sash, white cap". Sleeves are left out when plain and in
 * the body colour, as on a real racecard. Capitalised once at the start.
 */
export function describeSilks(spec: SilksSpec): string {
  const parts: string[] = [];
  const c1 = spec.body_colour;
  const c2 = spec.body_colour_2;
  if (spec.body === "plain") parts.push(c1);
  else if (TWO_COLOUR_BODY[spec.body]) parts.push(`${c1} and ${c2} ${BODY_WORD[spec.body]}`);
  else parts.push(c1, `${c2} ${BODY_WORD[spec.body]}`);

  if (spec.sleeves === "plain") {
    if (spec.sleeve_colour !== c1) parts.push(`${spec.sleeve_colour} sleeves`);
  } else {
    parts.push(
      `${spec.sleeve_colour} and ${sleevePatternColour(spec)} ${SLEEVE_WORD[spec.sleeves]} sleeves`,
    );
  }

  if (spec.cap === "plain") parts.push(`${spec.cap_colour} cap`);
  else parts.push(`${spec.cap_colour} and ${capPatternColour(spec)} ${CAP_WORD[spec.cap]} cap`);

  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function matchColour(text: string): [SilksColour, string] | null {
  let best: SilksColour | null = null;
  for (const c of SILKS_COLOURS) {
    if (text.startsWith(c.name) && (!best || c.name.length > best.length)) best = c.name;
  }
  return best ? [best, text.slice(best.length).trim()] : null;
}

function keyByWord<K extends string>(words: Record<K, string>, word: string): K | null {
  for (const k of Object.keys(words) as K[]) if (words[k] === word) return k;
  return null;
}

/**
 * The inverse of `describeSilks`, for text written by it. Returns null for
 * anything else. Where the text does not mention the second colour (a plain
 * body, sleeves and cap) it comes back as the cap colour.
 */
export function parseSilks(text: string): SilksSpec | null {
  const parts = text.toLowerCase().split(", ");
  const first = parts.shift();
  if (!first) return null;

  const body = matchColour(first);
  if (!body) return null;
  const [body_colour, bodyRest] = body;
  let bodyDesign: BodyDesign = "plain";
  let c2: SilksColour | null = null;
  if (bodyRest.startsWith("and ")) {
    const second = matchColour(bodyRest.slice(4));
    if (!second) return null;
    const design = keyByWord(TWO_COLOUR_BODY as Record<BodyDesign, string>, second[1]);
    if (!design) return null;
    [c2, bodyDesign] = [second[0], design];
  } else if (bodyRest.length > 0) return null;

  // Optional "<c2> <design>" segment for a one-colour body design.
  let next = parts.shift();
  if (next && !next.endsWith(" sleeves") && !next.endsWith(" cap")) {
    const m = matchColour(next);
    const design = m ? keyByWord(BODY_WORD, m[1]) : null;
    if (!m || !design || TWO_COLOUR_BODY[design]) return null;
    [c2, bodyDesign] = [m[0], design];
    next = parts.shift();
  }

  let sleeves: SleeveDesign = "plain";
  let sleeve_colour: SilksColour = body_colour;
  let sleevePattern: SilksColour | null = null;
  let capPattern: SilksColour | null = null;
  if (next?.endsWith(" sleeves")) {
    const m = matchColour(next.slice(0, -" sleeves".length));
    if (!m) return null;
    sleeve_colour = m[0];
    if (m[1].startsWith("and ")) {
      const second = matchColour(m[1].slice(4));
      const design = second ? keyByWord(SLEEVE_WORD, second[1]) : null;
      if (!second || !design) return null;
      if (c2 === null) c2 = second[0];
      else if (c2 !== second[0]) sleevePattern = second[0];
      sleeves = design;
    } else if (m[1].length > 0) return null;
    next = parts.shift();
  }

  if (!next?.endsWith(" cap") || parts.length > 0) return null;
  const capMatch = matchColour(next.slice(0, -" cap".length));
  if (!capMatch) return null;
  const cap_colour = capMatch[0];
  let cap: CapDesign = "plain";
  if (capMatch[1].startsWith("and ")) {
    const second = matchColour(capMatch[1].slice(4));
    const design = second ? keyByWord(CAP_WORD, second[1]) : null;
    if (!second || !design) return null;
    if (c2 === null) c2 = second[0];
    else if (c2 !== second[0]) capPattern = second[0];
    cap = design;
  } else if (capMatch[1].length > 0) return null;

  return {
    body: bodyDesign,
    body_colour,
    body_colour_2: c2 ?? cap_colour,
    sleeves,
    sleeve_colour,
    cap,
    cap_colour,
    ...(sleevePattern ? { sleeve_colour_2: sleevePattern } : {}),
    ...(capPattern ? { cap_colour_2: capPattern } : {}),
  };
}
