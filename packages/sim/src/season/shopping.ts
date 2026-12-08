import {
  furlongWords,
  type PedigreeType,
  type Precocity,
  pedigreeWords,
  sireOf,
} from "../generate/pedigree";
import { createRng } from "../rng";
import type { Horse, SaleBrief, Trainer, World } from "../schema";

/**
 * Shopping with a brief (DESIGN.md §11, parts 2 to 4; 5 Dec 2026), for both sales: the
 * player's brief and which lots fit it, on public facts alone; inspections, a few a sale,
 * that give the trainer's own look at a lot and a firm ceiling; and the under-priced mark.
 */
export const SHOPPING = {
  inspections: { start: 3, october: 12 },
  /**
   * The look's ceiling is never more than this times the top of the catalogue's estimate (7 Dec
   * 2026: priced off the read potential, where value doubles every few pounds, a colt estimated
   * £86–135k came out at "I'd go to £2,945,000"). Under-priced still shows the eye's own view.
   */
  ceilingOverEstimate: 2.5,
  /** More visits with an assistant trainer on the staff. */
  assistantBonus: 4,
  /** The look's read of quality: sd = sdBase + sdPerPoint × (100 − eye). */
  sdBase: 1,
  sdPerPoint: 0.03,
  /** The trip read: sd in furlongs = tripSdBase + tripSdPerPoint × (100 − eye). */
  tripSdBase: 0.5,
  tripSdPerPoint: 0.012,
  /** A seen lot is under-priced when its ceiling is this far over the high estimate. */
  underpriced: 1.25,
  /** The vet finds something below this soundness. */
  vetBelow: 45,
  /** The quality words' scale: the generated two-year-olds' potential. */
  centre: 54.4,
  spread: 8,
} as const;

export type SaleKind = keyof typeof SHOPPING.inspections;

/** The public facts a lot is judged on against the brief. */
export interface LotFacts {
  type: PedigreeType | null;
  sex: Horse["sex"];
  precocity: Precocity | null;
  estimateLow: number;
  /** Has it run? */
  raced: boolean;
}

export function lotFacts(world: World, horse: Horse, estimateLow: number): LotFacts {
  const sire = sireOf(world, horse.sire_text);
  return {
    type: pedigreeWords(world, horse)?.type ?? null,
    sex: horse.sex,
    precocity: sire?.precocity ?? null,
    estimateLow,
    raced: (horse.state.handicap_marks[0]?.runs_count ?? 0) > 0,
  };
}

/** Whether a lot fits the brief, and what it misses on. */
export function briefFit(
  brief: SaleBrief | null,
  f: LotFacts,
): { fits: boolean; misses: string[] } {
  if (!brief) return { fits: false, misses: [] };
  const misses: string[] = [];
  if (brief.trip !== "any" && f.type !== brief.trip) misses.push("trip");
  const filly = f.sex === "filly" || f.sex === "mare";
  if (brief.sex === "colt" && filly) misses.push("sex");
  if (brief.sex === "filly" && !filly) misses.push("sex");
  if (brief.maturity !== "any" && f.precocity !== null && f.precocity !== "normal") {
    if (f.precocity !== brief.maturity) misses.push("maturity");
  }
  if (brief.max_price !== null && f.estimateLow > brief.max_price) misses.push("price");
  if (brief.experience === "unraced" && f.raced) misses.push("experience");
  if (brief.experience === "raced" && !f.raced) misses.push("experience");
  return { fits: misses.length === 0, misses };
}

/** Set the player's brief (null clears it). */
export function setSaleBrief(world: World, brief: SaleBrief | null): World {
  if (!world.player) return world;
  return { ...world, player: { ...world.player, sale_brief: brief } };
}

/** Visits allowed at this sale: more with an assistant trainer on the staff. */
export function inspectionsAllowed(world: World, kind: SaleKind): number {
  const assistant = world.people.some(
    (p) =>
      p.role === "staff" &&
      p.stable_id === world.player_stable_id &&
      p.attributes.staff_role === "assistant_trainer",
  );
  return SHOPPING.inspections[kind] + (assistant ? SHOPPING.assistantBonus : 0);
}

/** Visits used among this sale's lots. */
export function inspectionsUsed(world: World, lotIds: readonly string[]): number {
  const seen = new Set(world.player?.sale_inspected ?? []);
  return lotIds.filter((id) => seen.has(id)).length;
}

export function isInspected(world: World, horseId: string): boolean {
  return (world.player?.sale_inspected ?? []).includes(horseId);
}

/** Go and see a lot: one visit, while there are visits left. */
export function inspectLot(
  world: World,
  horseId: string,
  lotIds: readonly string[],
  kind: SaleKind,
): { world: World } | { problem: string } {
  if (!world.player) return { problem: "no yard" };
  if (!lotIds.includes(horseId)) return { problem: "not in this sale" };
  if (isInspected(world, horseId)) return { world };
  if (inspectionsUsed(world, lotIds) >= inspectionsAllowed(world, kind))
    return { problem: "no visits left at this sale" };
  return {
    world: {
      ...world,
      player: { ...world.player, sale_inspected: [...world.player.sale_inspected, horseId] },
    },
  };
}

export interface InspectionReport {
  /** "The best I've seen today." */
  quality: string;
  ceiling: number;
  /** "I'd go to £24,000 and not a penny more." */
  words: string;
  /** "1m2f, maybe further" */
  trip: string;
  /** "Forward: should run by June"; null for a horse that has raced. */
  forward: string | null;
  /** The vet's note, or null when clean. */
  vet: string | null;
  underpriced: boolean;
}

function trainerEye(world: World): number {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const trainer = world.people.find(
    (p): p is Trainer => p.role === "trainer" && p.id === stable?.trainer_person,
  );
  return trainer?.attributes.eye_for_a_horse ?? 50;
}

const QUALITY: ReadonlyArray<readonly [number, string]> = [
  [1.6, "The best I've seen all day. Don't let this one go cheap."],
  [0.9, "A proper horse, I think: a lot to like."],
  [0.3, "Nice. Better than most here."],
  [-0.3, "Fair enough. Nothing wrong, nothing special."],
  [-1.0, "Moderate, to my eye."],
  [Number.NEGATIVE_INFINITY, "I'd leave it. There's not much there."],
];

const VET_NOTES = [
  "a splint on the near fore",
  "a knee to keep an eye on",
  "a wind query",
  "slightly upright pasterns",
] as const;

/**
 * The trainer's look at a lot (DESIGN.md §11, part 3): quality, a ceiling, the trip, how
 * forward, the vet. `basis` is what the look reads: a yearling's potential, or the ability
 * of a horse that can run now; `price` turns the read into money.
 */
export function inspectionReport(
  world: World,
  horse: Horse,
  opts: {
    basis: "potential" | "ability";
    price: (read: number) => number;
    estimateHigh: number;
    format?: (n: number) => string;
  },
): InspectionReport {
  const eye = trainerEye(world);
  const rng = createRng(`${world.seed}/inspect:${horse.id}`);
  const t = horse.true_attributes;
  const truth =
    opts.basis === "potential"
      ? t.potential
      : (t.speed + t.stamina + t.acceleration + t.cruising) / 4;
  const read =
    truth + rng.fork("quality").normal(0, SHOPPING.sdBase + SHOPPING.sdPerPoint * (100 - eye));
  const priced = opts.price(read);
  const ceiling = Math.min(priced, floorBid(opts.estimateHigh * SHOPPING.ceilingOverEstimate));
  const z = (t.potential + (read - truth) - SHOPPING.centre) / SHOPPING.spread;
  const quality = (QUALITY.find(([at]) => z >= at) ?? QUALITY[QUALITY.length - 1])?.[1] ?? "";
  const format = opts.format ?? ((n: number) => `£${Math.round(n).toLocaleString("en-GB")}`);
  const trip =
    t.optimal_trip +
    rng.fork("trip").normal(0, SHOPPING.tripSdBase + SHOPPING.tripSdPerPoint * (100 - eye));
  const tripWords = `${furlongWords(trip)}${trip >= 11 ? ", maybe further" : trip <= 6 ? ", maybe sharper" : ""}`;
  // How forward: a good eye reads the curve; a poor one sometimes calls it a step out.
  const curves = ["early", "normal", "late"] as const;
  const at = curves.indexOf(t.development_curve);
  const misread = rng.fork("forward").next() < (100 - eye) / 160;
  const step = rng.fork("forward-step").next() < 0.5 ? -1 : 1;
  const seen = curves[Math.min(2, Math.max(0, misread ? at + step : at))] ?? "normal";
  const raced = (horse.state.handicap_marks[0]?.runs_count ?? 0) > 0;
  const forward = raced
    ? null
    : seen === "early"
      ? "Forward: should run by June."
      : seen === "late"
        ? "Backward: an autumn type, or one for next year."
        : "A midsummer type: July or August.";
  const vet =
    t.soundness < SHOPPING.vetBelow
      ? `The vet found ${VET_NOTES[Math.floor(rng.fork("vet").next() * VET_NOTES.length)]}.`
      : null;
  return {
    quality,
    ceiling,
    words: ceilingWords(world, ceiling, format),
    trip: tripWords,
    forward,
    vet,
    underpriced: priced >= opts.estimateHigh * SHOPPING.underpriced,
  };
}

/** A sum rounded down to a bid step, never more than there is. */
function floorBid(n: number): number {
  const step = n >= 20_000 ? 1_000 : 500;
  return Math.floor(n / step) * step;
}

/**
 * The ceiling in the trainer's words, and what the yard can stretch to when it is more than
 * that (7 Dec 2026, the user: "we only have 300k in the bank"): the balance and the overdraft.
 */
export function ceilingWords(
  world: World,
  ceiling: number,
  format: (n: number) => string = (n) => `£${Math.round(n).toLocaleString("en-GB")}`,
): string {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const room = stable ? Math.max(0, stable.balance + stable.overdraft_limit) : ceiling;
  if (ceiling <= room) return `I'd go to ${format(ceiling)} and not a penny more.`;
  return room > 0
    ? `I'd go to ${format(ceiling)}, if we had it. As things stand, ${format(floorBid(room))} is all we can stretch to.`
    : `I'd go to ${format(ceiling)}, if we had it. As things stand we can't stretch to anything.`;
}
