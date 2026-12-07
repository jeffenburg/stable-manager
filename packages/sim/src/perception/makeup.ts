import type { PerceivedAttributes } from "../schema";

/**
 * A horse's make-up as the player sees it (7 Dec 2026, the user: the stat bars all looked alike
 * and "I can't tell any differences between them"). Class is the official rating; the bars show
 * shape. The four running attributes are read against the horse's own level (what it is best
 * at, what it lacks), the rest against a typical racehorse. Each comes out between −1 and 1, or
 * null when the read is too vague to say. Reads perceived (or press) attributes only.
 */

export const MAKEUP = {
  /** A read wider than this (sd) is unknown. */
  knownSd: 10,
  /** Points from the horse's own level for a full bar on a running attribute. */
  runningScale: 10,
  /** The typical racehorse, and the points from it for a full bar, on everything else. */
  typical: 50,
  otherScale: 22,
  /** How far along a bar a strength or weakness must be to earn a word. */
  wordFrom: 0.4,
} as const;

type Key =
  | "speed"
  | "acceleration"
  | "cruising"
  | "stamina"
  | "gate"
  | "courage"
  | "temperament"
  | "balance"
  | "soundness"
  | "constitution";

const RUNNING = ["speed", "acceleration", "cruising", "stamina"] as const;
const CHARACTER = [
  "gate",
  "courage",
  "temperament",
  "balance",
  "soundness",
  "constitution",
] as const;

export const MAKEUP_LABEL: Record<Key, string> = {
  speed: "Speed",
  acceleration: "Acceleration",
  cruising: "Cruising",
  stamina: "Stamina",
  gate: "Stalls",
  courage: "Courage",
  temperament: "Temperament",
  balance: "Balance",
  soundness: "Soundness",
  constitution: "Constitution",
};

/** Words for a clear strength (first) and a clear weakness (second). */
const WORDS: Record<Key, [string, string]> = {
  speed: ["quick", "lacks a gear"],
  acceleration: ["a turn of foot", "one-paced"],
  cruising: ["travels strongly", "can't go the early pace"],
  stamina: ["stays well", "doesn't stay"],
  gate: ["sharp from the stalls", "slow from the stalls"],
  courage: ["genuine", "finds little"],
  temperament: ["level-headed", "headstrong"],
  balance: ["handles any track", "needs a galloping track"],
  soundness: ["sound", "fragile"],
  constitution: ["tough", "needs time between runs"],
};

export interface MakeUpRow {
  key: Key;
  label: string;
  /** −1 (a clear weakness) to 1 (a clear strength), 0 typical; null when unknown. */
  value: number | null;
}

export interface MakeUp {
  running: MakeUpRow[];
  character: MakeUpRow[];
}

const clamp1 = (x: number) => Math.max(-1, Math.min(1, x));

/** Each attribute's reading in bar lengths, unclamped (null when unknown). */
function scores(p: PerceivedAttributes): Map<Key, number | null> {
  const known = (k: Key) => p[k].sd < MAKEUP.knownSd;
  const knownRunning = RUNNING.filter(known);
  // The horse's own level: the mean of the running reads the yard (or paper) can make.
  const level =
    knownRunning.length >= 2
      ? knownRunning.reduce((s, k) => s + p[k].mean, 0) / knownRunning.length
      : null;
  const out = new Map<Key, number | null>();
  for (const key of RUNNING) {
    out.set(key, level !== null && known(key) ? (p[key].mean - level) / MAKEUP.runningScale : null);
  }
  for (const key of CHARACTER) {
    out.set(key, known(key) ? (p[key].mean - MAKEUP.typical) / MAKEUP.otherScale : null);
  }
  return out;
}

export function makeUp(p: PerceivedAttributes): MakeUp {
  const s = scores(p);
  const row = (key: Key): MakeUpRow => {
    const v = s.get(key) ?? null;
    return { key, label: MAKEUP_LABEL[key], value: v === null ? null : round2(clamp1(v)) };
  };
  return { running: RUNNING.map(row), character: CHARACTER.map(row) };
}

/**
 * The make-up in a line: the two clearest strengths, then the clearest weakness ("Quick,
 * travels strongly; doesn't stay"). "Little known yet" when nothing can be read.
 */
export function makeUpLine(p: PerceivedAttributes): string {
  // Ranked on the unclamped readings, so two full bars still have an order.
  const known = [...scores(p)].flatMap(([key, value]) => (value === null ? [] : [{ key, value }]));
  if (known.length === 0) return "Little known yet";
  const strengths = known
    .filter((r) => r.value >= MAKEUP.wordFrom)
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key))
    .slice(0, 2)
    .map((r) => WORDS[r.key][0]);
  const weakness = known
    .filter((r) => r.value <= -MAKEUP.wordFrom)
    .sort((a, b) => a.value - b.value || a.key.localeCompare(b.key))[0];
  const parts = [strengths.join(", "), weakness ? WORDS[weakness.key][1] : ""].filter(Boolean);
  if (parts.length === 0) return "No clear strengths or weaknesses";
  const line = parts.join("; ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
