/**
 * Design tokens, transcribed from docs/design/DESIGN-NOTES.md and the mockup
 * source. One accent, warm off-white text, dark glass panels over the
 * racecourse photo. Change values here, never inline in a screen.
 */

export const colors = {
  bg: "#0d110e",
  text: "#f3ede6",
  textSoft: "#e4ddd3",
  /** `.lab` in the mockups: attribute labels and table text. */
  label: "#d8d2c8",
  muted: "#b8b0a6",
  faint: "#8d857b",
  accent: "#f08a24",
  accentBright: "#ffa54a",
  /** The accent ghosted: the far end of a band of stars (5 Dec 2026). */
  accentGhost: "rgba(240,138,36,0.38)",
  /** Text on the accent gradient. */
  onAccent: "#12100e",
  good: "#4fc98a",
  warn: "#e0a33b",
  bad: "#e05a4f",
  /** Mrs Hartley's silks only; owners' silks never reuse the accent. */
  silksBlue: "#1e40af",
  crestGreen: "#1b4d3e",
} as const;

/** Hairlines and glass edges, by opacity. */
export const lines = {
  row: "rgba(255,255,255,0.06)",
  divider: "rgba(255,255,255,0.08)",
  strip: "rgba(255,255,255,0.10)",
  pane: "rgba(255,255,255,0.13)",
  header: "rgba(255,255,255,0.14)",
  highlight: "rgba(255,255,255,0.18)",
  highlightStrong: "rgba(255,255,255,0.35)",
  track: "rgba(255,255,255,0.10)",
  ourTint: "rgba(240,138,36,0.10)",
} as const;

type Stops = readonly [string, string, ...string[]];
interface Gradient {
  colors: Stops;
  locations: readonly [number, number, ...number[]];
}

export const gradients = {
  accent: {
    colors: ["#ffc98a", "#ffa94c", "#f08a24", "#d26a0e"],
    locations: [0, 0.22, 0.55, 1],
  },
  pane: {
    colors: ["rgba(48,56,50,0.95)", "rgba(22,27,23,0.95)", "rgba(11,14,12,0.96)"],
    locations: [0, 0.35, 1],
  },
  /** The pane gradient without the glass: sheets and confirmations sit on a dim backdrop and must not show it through. */
  sheet: {
    colors: ["#30382f", "#161b17", "#0b0e0c"],
    locations: [0, 0.35, 1],
  },
  header: {
    colors: ["rgba(44,51,46,0.98)", "rgba(20,24,21,0.98)", "rgba(9,12,10,0.98)"],
    locations: [0, 0.55, 1],
  },
  tabStrip: {
    colors: ["rgba(54,62,56,0.97)", "rgba(26,31,27,0.97)", "rgba(16,20,17,0.97)"],
    locations: [0, 0.6, 1],
  },
  tabBar: {
    colors: ["rgba(40,47,42,0.98)", "rgba(9,12,10,0.99)"],
    locations: [0, 1],
  },
  glass: {
    colors: ["rgba(255,255,255,0.30)", "rgba(255,255,255,0.13)", "rgba(255,255,255,0.05)"],
    locations: [0, 0.5, 1],
  },
  dark: {
    colors: ["rgba(0,0,0,0.35)", "rgba(0,0,0,0.6)"],
    locations: [0, 1],
  },
  /** Over the photo: lighter at the top, heavier at the bottom. */
  wash: {
    colors: ["rgba(10,16,12,0.30)", "rgba(10,16,12,0.50)", "rgba(9,12,10,0.72)"],
    locations: [0, 0.4, 1],
  },
  /** Welcome's lighter wash (`.bgw`): the course clearly visible behind the title. */
  washLight: {
    colors: ["rgba(10,16,12,0.15)", "rgba(10,16,12,0.35)", "rgba(9,12,10,0.80)"],
    locations: [0, 0.45, 1],
  },
} as const satisfies Record<string, Gradient>;

/** Attribute band colours: the fill of an attribute bar (7 Dec 2026; were the numbers' colours). */
export const bands = [
  { max: 40, color: "#8d7f72" },
  { max: 55, color: "#d8c3a8" },
  { max: 70, color: "#f2b26b" },
  { max: 85, color: "#f27a1a" },
  { max: 100, color: "#ff5a0f" },
] as const;

export function bandColor(value: number): string {
  for (const b of bands) if (value <= b.max) return b.color;
  return bands[bands.length - 1]?.color ?? colors.text;
}

/**
 * Attribute bars (DESIGN-NOTES "Attribute bars", 7 Dec 2026): filled to the yard's best guess
 * in the attribute's band colour (`bands`), from a dimmer start to the full colour at the end.
 */
export const bars = {
  height: 10,
  /** Hex alpha of the band colour where the fill starts. */
  startAlpha: "80",
  /** Make-up bars: a strength in the accent, a weakness in a cool blue (the user wanted colour). */
  strong: "#f08a24",
  weak: "#4f9ee8",
  /** Below this half-width (percent) a make-up bar draws nothing: typical. */
  minHalf: 3,
} as const;

/** 4-pt grid. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const;

export const radius = { badge: 4, crest: 6, button: 10, strip: 10, pane: 12 } as const;

export const fontFamily = {
  display: "BarlowCondensed_700Bold",
  displayHeavy: "BarlowCondensed_800ExtraBold",
  body: "Inter_400Regular",
  bodyMedium: "Inter_500Medium",
  bodySemibold: "Inter_600SemiBold",
  bodyBold: "Inter_700Bold",
} as const;

/** Sizes from the notes. Display sizes get tracking in px (em × size). */
export const type = {
  horseName: 34,
  screenTitle: 34,
  screenTitleLong: 30,
  headline: 22,
  numberLg: 20,
  numberMd: 17,
  numberSm: 15,
  sectionTab: 16,
  button: 17,
  pill: 12,
  body: 14,
  row: 13,
  caption: 11,
  label: 10,
} as const;

/** Touch targets never go below this (DESIGN.md §14). */
export const tapTarget = 44;

/** Drop shadow for panels and buttons: iOS shadow props plus Android elevation. */
export const shadow = {
  pane: {
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  button: {
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  header: {
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  text: {
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
} as const;

/**
 * Type-code pill colours (DESIGN-NOTES "Type codes"): one hue per type, none of
 * them the accent, so a Yard column reads at a glance.
 */
export const typeColors: Record<"SP" | "SM" | "M" | "MD" | "ST" | "AW" | "?", string> = {
  SP: "#b8463d",
  SM: "#b06a2e",
  M: "#8f8a2c",
  MD: "#3f8a62",
  ST: "#3a7aa6",
  AW: "#7d63ad",
  "?": "#5e5852",
};
