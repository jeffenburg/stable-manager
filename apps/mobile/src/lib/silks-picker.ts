import {
  BODY_DESIGNS,
  type BodyDesign,
  CAP_DESIGNS,
  type CapDesign,
  createRng,
  drawSilks,
  SILKS_COLOURS,
  type SilksColour,
  type SilksSpec,
  SLEEVE_DESIGNS,
  type SleeveDesign,
  silksKey,
  silksProblems,
  type World,
} from "@stable/sim";

/**
 * The silks picker (DESIGN.md §14 "Who you are"): keeping a spec sound as the
 * player taps, finding whose colours a combination already is, and nudging
 * the cap design when the player wants them anyway. Pure.
 */

export const DEFAULT_SILKS: SilksSpec = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
};

export const BODY_LABEL: Record<BodyDesign, string> = {
  plain: "Plain",
  hoops: "Hoops",
  stripes: "Stripes",
  sash: "Sash",
  check: "Check",
  quarters: "Quarters",
  star: "Star",
  chevron: "Chevron",
  diamond: "Diamond",
  cross_belts: "Cross belts",
  halved: "Halved",
  spots: "Spots",
  epaulets: "Epaulets",
};

export const SLEEVE_LABEL: Record<SleeveDesign, string> = {
  plain: "Plain",
  hooped: "Hooped",
  armlets: "Armlets",
  striped: "Striped",
  halved: "Halved",
  chevrons: "Chevrons",
  spots: "Spots",
};

export const CAP_LABEL: Record<CapDesign, string> = {
  plain: "Plain",
  quartered: "Quartered",
  star: "Star",
  hooped: "Hooped",
  striped: "Striped",
  spots: "Spots",
  check: "Check",
};

export { BODY_DESIGNS, CAP_DESIGNS, SILKS_COLOURS, SLEEVE_DESIGNS };

/** A colour that is not `avoid`, preferring white, then the first in the list. */
function otherColour(avoid: SilksColour): SilksColour {
  if (avoid !== "white") return "white";
  return SILKS_COLOURS.find((c) => c.name !== avoid)?.name ?? "black";
}

/**
 * The spec after one change, repaired so no pattern vanishes: a second colour
 * that equals the body colour moves away, a patterned sleeve or cap in the
 * pattern colour falls back to the body colour.
 */
export function applyChange(spec: SilksSpec, change: Partial<SilksSpec>): SilksSpec {
  let next: SilksSpec = { ...spec, ...change };
  if (next.body_colour_2 === next.body_colour) {
    // Whichever the player just set wins; the other moves.
    if (change.body_colour !== undefined && change.body_colour_2 === undefined) {
      next = {
        ...next,
        body_colour_2:
          spec.body_colour === next.body_colour ? otherColour(next.body_colour) : spec.body_colour,
      };
    } else {
      next = {
        ...next,
        body_colour:
          spec.body_colour_2 === next.body_colour_2
            ? otherColour(next.body_colour_2)
            : spec.body_colour_2,
      };
    }
  }
  if (next.sleeves !== "plain" && next.sleeve_colour === next.body_colour_2) {
    next = { ...next, sleeve_colour: next.body_colour };
  }
  if (next.cap !== "plain" && next.cap_colour === next.body_colour_2) {
    next = { ...next, cap_colour: next.body_colour };
  }
  return next;
}

/** Every owner's silks in the world, keyed for lookup, with a display name. */
export function takenSilks(world: World): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of world.people) {
    if (p.role === "owner") out.set(silksKey(p.silks), `${p.first_name.charAt(0)}. ${p.last_name}`);
  }
  return out;
}

/** Who already races in these, or null. */
export function ownerOf(spec: SilksSpec, taken: ReadonlyMap<string, string>): string | null {
  return taken.get(silksKey(spec)) ?? null;
}

/**
 * "Make them mine anyway": the nearest free combination by nudging the cap
 * design (then the cap colour) until nobody else has it. The body and sleeves
 * stay as the player chose them.
 */
export function makeMine(spec: SilksSpec, taken: ReadonlyMap<string, string>): SilksSpec {
  const capStart = CAP_DESIGNS.indexOf(spec.cap);
  for (let step = 1; step <= CAP_DESIGNS.length; step++) {
    const cap = CAP_DESIGNS[(capStart + step) % CAP_DESIGNS.length] ?? "plain";
    const candidate = applyChange(spec, { cap });
    if (!taken.has(silksKey(candidate)) && silksProblems(candidate).length === 0) return candidate;
  }
  for (const colour of SILKS_COLOURS) {
    const candidate = applyChange(spec, { cap_colour: colour.name });
    if (!taken.has(silksKey(candidate)) && silksProblems(candidate).length === 0) return candidate;
  }
  return spec;
}

/**
 * Surprise me (5 Dec 2026): a sound set of silks drawn as the generator draws an owner's,
 * from `seed`, that nobody in the world already has.
 */
export function randomSilks(seed: string, taken: ReadonlyMap<string, string> | null): SilksSpec {
  const rng = createRng(`silks:${seed}`);
  let spec = drawSilks(rng);
  for (let i = 0; i < 64 && taken?.has(silksKey(spec)); i++) spec = drawSilks(rng);
  return spec;
}

/** The part of the silks being designed, and the colours it has. */
export type SilksPart = "body" | "sleeves" | "cap";
export type ColourSlot = "body_colour" | "body_colour_2" | "sleeve_colour" | "cap_colour";

export const PART_SLOTS: Record<SilksPart, ReadonlyArray<readonly [ColourSlot, string]>> = {
  body: [
    ["body_colour", "Main"],
    ["body_colour_2", "Pattern"],
  ],
  sleeves: [["sleeve_colour", "Sleeves"]],
  cap: [["cap_colour", "Cap"]],
};

const STABLE_SUFFIXES = ["House", "Lodge", "Stables"] as const;

/** "Mark Knight" → "Knight Lodge": the surname plus House, Lodge or Stables, chosen by the surname. */
export function suggestStableName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  const surname = words[words.length - 1];
  if (!surname) return "";
  const key = surname.toLowerCase();
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const cased = surname.charAt(0).toUpperCase() + surname.slice(1);
  return `${cased} ${STABLE_SUFFIXES[h % STABLE_SUFFIXES.length]}`;
}

/** A readable seed: four hex characters and a word, as in the mockup. */
export function readableSeed(rand1: number, rand2: number): string {
  const WORDS = [
    "kestrel",
    "heron",
    "merlin",
    "falcon",
    "osprey",
    "plover",
    "curlew",
    "swift",
    "linnet",
    "wren",
    "harrier",
    "kite",
  ] as const;
  const hex = Math.floor(Math.min(Math.max(rand1, 0), 0.999999) * 0x10000)
    .toString(16)
    .padStart(4, "0");
  const word =
    WORDS[Math.floor(Math.min(Math.max(rand2, 0), 0.999999) * WORDS.length)] ?? "kestrel";
  return `${hex}-${word}`;
}
