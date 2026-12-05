import { names as defaultNames } from "@stable/content";
import { markFromAbility, overallAbility } from "../generate/ability";
import { generateHorse, valueFromAbility } from "../generate/horse";
import { unnamedTitle } from "../generate/names";
import {
  applyPedigree,
  damProfile,
  meanBookGrade,
  type PedigreeWords,
  pedigreeTrip,
  pedigreeWords,
  pickPedigreeArchetype,
  pickSire,
  type Stallion,
  stallionRoster,
} from "../generate/pedigree";
import type { Rng } from "../rng";
import type { Horse, Id, Owner, SilksColour, Trainer, World } from "../schema";
import { sortById } from "../schema/ordering";
import { racingAge } from "../time/date";
import { ID_PAD } from "./ids";

/**
 * The starting sale (DESIGN.md §14 "New career flow", a cut-down §11 auction).
 * Ten lots generated for the purpose, never lifted from the world, within
 * reach of the buying fund; one sealed round per lot against AI bidders whose
 * valuations come from their own perceived estimate plus the public estimate,
 * the agent a shade sharper than the rest. The full sales reuse this.
 */

export const START = {
  /** The buying fund on top of the cash in the bank; what is not spent stays. */
  salesBudget: 30_000,
  lots: 10,
  /** Boxes the player can fill at the sale. */
  maxBought: 3,
  bidStep: 500,
  /** What one horse of the player's own costs the yard a month: feed, bedding, a share of wages. */
  keepPerMonth: 1_100,
  /**
   * The lot generator keeps values inside this band so every lot is a plausible buy for the
   * budget (4 Dec 2026, on real prices: horses rated about 55 to 72; the old band on the old
   * cheap values bought horses rated 71 to 85, too good for a new yard's money).
   */
  lotValueMin: 4_000,
  lotValueMax: 20_000,
  /** In-training lots carry a mark no higher than this, so the band's prices stay honest. */
  lotMaxMark: 70,
  /** Public estimate noise (log sd): unraced is anyone's guess, form is public. */
  estimateSdUnraced: 0.3,
  estimateSdRaced: 0.12,
  /** Estimate band and reserve, as fractions of the estimate mid. */
  estimateLow: 0.85,
  estimateHigh: 1.2,
  reserveOfLow: 0.85,
  /** Bidders' private estimate sd on the ability scale: 10 − eye × 0.1 (agent 88 → 1.2, an owner 45 → 5.5). */
  bidderSdBase: 10,
  bidderSdPerEye: 0.1,
  agentEye: 88,
  ownerEye: 45,
  /** Weight of a bidder's own estimate against the public estimate. */
  ownWeight: 0.6,
  /** How much a bidder wants a horse today: a uniform factor on the valuation. */
  wantLow: 0.85,
  wantHigh: 1.1,
  agentWantLow: 0.92,
  agentWantHigh: 1.06,
  /** The player's own eye when the staff line says what the horse is worth. */
  viewSdBase: 10,
} as const;

export type BidderKind = "agent" | "trainer" | "owner";

export interface Bidder {
  id: string;
  /** "Fairbanks, a Newmarket agent", "R. Hannon (trainer)". */
  name: string;
  short: string;
  kind: BidderKind;
  /** Eye for a horse, 1–100: sets how sharp their private estimate is. */
  eye: number;
}

export type LotStatus = "to_come" | "in_the_ring" | "bought" | "outbid" | "passed" | "unsold";

export interface SaleLot {
  number: number;
  horse: Horse;
  vendor: { name: string; colour: SilksColour };
  estimate_low: number;
  estimate_high: number;
  reserve: number;
  /** Who is in for this one, in the order the room knows them. */
  bidders: Bidder[];
  status: LotStatus;
  /** The pedigree as the catalogue prints it (DESIGN.md §11 "Shopping with a brief"). */
  pedigree: PedigreeWords | null;
  /** Hammer price once the round has run and somebody bought. */
  price: number | null;
  /** "player" or a bidder id. */
  buyer: string | null;
}

export interface SaleCatalogue {
  /** "Newmarket · April sale" */
  title: string;
  budget: number;
  lots: SaleLot[];
}

const VENDOR_SUFFIX = ["Stud", "Farm", "Bloodstock", "House Stud", "Park Stud", "Stables"] as const;
const VENDOR_COLOURS: readonly SilksColour[] = [
  "dark green",
  "maroon",
  "royal blue",
  "brown",
  "purple",
  "dark blue",
  "red",
  "emerald green",
  "grey",
  "orange",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function roundToStep(x: number, step = START.bidStep): number {
  return Math.round(x / step) * step;
}

function pad(n: number): string {
  return String(n).padStart(ID_PAD, "0");
}

/** The sale's title: the Newmarket track when there is one, else the first. */
function saleTitle(world: World): string {
  const track = world.tracks.find((t) => /newmarket/i.test(t.name)) ?? world.tracks[0];
  const place = track ? track.name.replace(/\s*\(.*\)$/, "").split(" ")[0] : "Sale";
  const month = MONTHS[Number(world.current_date.slice(5, 7)) - 1] ?? "";
  return `${place} · ${month} sale`;
}

/** The world's pedigree for the sale: the roster, its centre, and the dams to draw from. */
interface LotPedigree {
  seed: string;
  roster: Stallion[];
  meanGrade: number;
  dams: string[];
}

/**
 * A horse for a lot: unraced two-year-olds mostly, a few in training with a
 * mark, redrawn until its value sits in the band. Ids continue the world's.
 * Its pedigree comes first (DESIGN.md §11 "Shopping with a brief", 5 Dec 2026): a sire from
 * the roster and a dam with a record, its type drawn towards their trip; an unraced lot's
 * quality moves with them too (a raced one's is in its form already).
 */
function generateLotHorse(
  rng: Rng,
  id: Id,
  kind: "unraced" | "in_training",
  seasonYear: number,
  ped: LotPedigree,
): Horse {
  for (let attempt = 0; attempt < 24; attempt++) {
    const r = rng.fork(`try:${attempt}`);
    const age = kind === "unraced" ? 2 : r.fork("age").int(4, 6);
    // A spring sale of unraced two-year-olds leans to forward stock (5 Dec 2026).
    const sire = pickSire(r.fork("sire"), ped.roster, kind === "unraced");
    const dam = damProfile(
      ped.seed,
      ped.dams[r.fork("dam").int(0, Math.max(0, ped.dams.length - 1))] ?? "Unknown Mare (GB)",
    );
    const archetype = pickPedigreeArchetype(
      r.fork("archetype"),
      age,
      pedigreeTrip(sire, dam),
      sire.precocity,
    );
    const generated = generateHorse(r.fork("horse"), archetype, age, {
      id,
      owner_id: "vendor",
      stable_id: null,
      season_year: seasonYear,
    });
    const horse =
      kind === "unraced"
        ? applyPedigree(generated, sire, dam, ped.meanGrade, age)
        : { ...generated, sire_text: sire.name, dam_text: dam.name };
    if (horse.value < START.lotValueMin || horse.value > START.lotValueMax) continue;
    if (kind === "unraced") return unraced(horse);
    const mark = horse.state.handicap_marks[0]?.mark ?? null;
    if (mark === null || mark > START.lotMaxMark) continue;
    return { ...horse, status: "for_sale" };
  }
  // Band missed 24 times: take the last draw as it is rather than loop forever.
  const horse = generateHorse(rng.fork("fallback"), "generic", kind === "unraced" ? 2 : 5, {
    id,
    owner_id: "vendor",
    stable_id: null,
    season_year: seasonYear,
  });
  return kind === "unraced" ? unraced(horse) : { ...horse, status: "for_sale" };
}

/**
 * No runs, no mark, no known style: a horse nobody has seen on a track. Unnamed too (5 Dec
 * 2026, "I should be able to name these"): called by its pedigree until the buyer names it.
 */
function unraced(horse: Horse): Horse {
  return {
    ...horse,
    name: unnamedTitle(horse.sire_text, horse.dam_text, horse.sex),
    unnamed: true,
    status: "for_sale",
    running_style: "unknown",
    state: {
      ...horse.state,
      handicap_marks: horse.state.handicap_marks.map((m) => ({
        ...m,
        mark: null,
        runs_count: 0,
        wins: 0,
        pattern_wins: { group1: 0, group2: 0, group3: 0, listed: 0 },
      })),
    },
  };
}

/** The room: an agent, the sharpest AI trainers and a couple of wealthy owners. */
export function saleBidders(world: World, rng: Rng): Bidder[] {
  const agentName = rng.pick(defaultNames.last);
  const agent: Bidder = {
    id: "bidder_agent",
    name: `${agentName}, a Newmarket agent`,
    short: agentName,
    kind: "agent",
    eye: START.agentEye,
  };
  const trainers = world.people
    .filter((p): p is Trainer => p.role === "trainer" && p.stable_id !== world.player_stable_id)
    .sort((a, b) => b.attributes.eye_for_a_horse - a.attributes.eye_for_a_horse)
    .slice(0, 3)
    .map<Bidder>((t) => ({
      id: `bidder_${t.id}`,
      name: `${t.first_name.charAt(0)}. ${t.last_name} (trainer)`,
      short: `${t.first_name.charAt(0)}. ${t.last_name}`,
      kind: "trainer",
      eye: t.attributes.eye_for_a_horse,
    }));
  const owners = world.people
    .filter((p): p is Owner => p.role === "owner")
    .sort((a, b) => b.attributes.wealth - a.attributes.wealth)
    .slice(0, 2)
    .map<Bidder>((o) => ({
      id: `bidder_${o.id}`,
      name: `${o.first_name.charAt(0)}. ${o.last_name} (owner)`,
      short: `${o.first_name.charAt(0)}. ${o.last_name}`,
      kind: "owner",
      eye: START.ownerEye,
    }));
  return [agent, ...trainers, ...owners];
}

/**
 * The catalogue for a new career: `START.lots` lots with public estimates and
 * reserves, two or three bidders each. Deterministic from the world and rng.
 * Lot horses take the ids after the world's horses; the first-owner horses
 * (owners.ts) start after them, so both can be generated from one world.
 */
export function startingSales(world: World, rng: Rng): SaleCatalogue {
  const seasonYear = Number(world.current_date.slice(0, 4));
  const room = saleBidders(world, rng.fork("room"));
  const nextId = world.horses.length + 1;
  const roster = stallionRoster(world.seed);
  const ped: LotPedigree = {
    seed: world.seed,
    roster,
    meanGrade: meanBookGrade(roster),
    dams: [...new Set(world.horses.map((h) => h.dam_text))].sort(),
  };
  const unracedCount = START.lots - rng.fork("mix").int(3, 4);
  const lots: SaleLot[] = [];
  for (let i = 0; i < START.lots; i++) {
    const lotRng = rng.fork(`lot:${i + 1}`);
    const kind = i < unracedCount ? "unraced" : "in_training";
    const horse = generateLotHorse(
      lotRng.fork("horse"),
      `horse_${pad(nextId + i)}`,
      kind,
      seasonYear,
      ped,
    );
    const sd = kind === "unraced" ? START.estimateSdUnraced : START.estimateSdRaced;
    const mid = horse.value * Math.exp(lotRng.fork("estimate").normal(0, sd));
    const estimate_low = Math.max(1000, roundToStep(mid * START.estimateLow));
    const estimate_high = Math.max(
      estimate_low + START.bidStep,
      roundToStep(mid * START.estimateHigh),
    );
    const reserve = Math.max(500, roundToStep(estimate_low * START.reserveOfLow));
    const vendorRng = lotRng.fork("vendor");
    const vendor = {
      name: `${vendorRng.pick(defaultNames.last)} ${vendorRng.pick(VENDOR_SUFFIX)}`,
      colour: vendorRng.pick(VENDOR_COLOURS),
    };
    const roomRng = lotRng.fork("bidders");
    const count = roomRng.int(2, 3);
    const agent = room[0];
    const others = room.slice(1);
    const bidders: Bidder[] = [];
    if (agent && roomRng.next() < 0.6) bidders.push(agent);
    const pool = [...others];
    while (bidders.length < count && pool.length > 0) {
      const pick = pool.splice(roomRng.int(0, pool.length - 1), 1)[0];
      if (pick) bidders.push(pick);
    }
    lots.push({
      number: i + 1,
      horse,
      vendor,
      estimate_low,
      estimate_high,
      reserve,
      pedigree: pedigreeWords(world.seed, horse),
      bidders,
      status: i === 0 ? "in_the_ring" : "to_come",
      price: null,
      buyer: null,
    });
  }
  // Mix the unraced and the in-training lots through the order.
  const order = rng.fork("order");
  for (let i = lots.length - 1; i > 0; i--) {
    const j = order.int(0, i);
    const a = lots[i] as SaleLot;
    lots[i] = lots[j] as SaleLot;
    lots[j] = a;
  }
  lots.forEach((lot, i) => {
    lot.number = i + 1;
    lot.status = i === 0 ? "in_the_ring" : "to_come";
  });
  return { title: saleTitle(world), budget: START.salesBudget, lots };
}

/** The horse's age at the sale, for valuation. */
function lotAge(lot: SaleLot, world: World): number {
  return racingAge(lot.horse.dob, world.current_date);
}

/**
 * One bidder's valuation: their own noisy read of the horse's ability turned
 * into money, blended with the public estimate, times how much they want it.
 */
export function bidderValuation(lot: SaleLot, bidder: Bidder, age: number, rng: Rng): number {
  const sd = Math.max(1, START.bidderSdBase - START.bidderSdPerEye * bidder.eye);
  const ability = overallAbility(lot.horse.true_attributes) + rng.normal(0, sd);
  const own = valueFromAbility(ability, age);
  const publicMid = (lot.estimate_low + lot.estimate_high) / 2;
  const blended = START.ownWeight * own + (1 - START.ownWeight) * publicMid;
  const [lo, hi] =
    bidder.kind === "agent"
      ? [START.agentWantLow, START.agentWantHigh]
      : [START.wantLow, START.wantHigh];
  return blended * (lo + rng.next() * (hi - lo));
}

export interface BidRound {
  lot: SaleLot;
  /** "player", a bidder id, or null when nobody met the reserve. */
  winner: string | null;
  price: number | null;
  /** What each AI bidder put in (null: they sat on their hands). */
  bids: Array<{ bidder: Bidder; bid: number | null }>;
}

/**
 * Resolve the sealed round for one lot. `playerBid` null means the player let
 * him go. Highest bid at or above the reserve wins at that bid; a tie goes to
 * the room. Deterministic for a given rng.
 */
export function bidOnLot(lot: SaleLot, playerBid: number | null, world: World, rng: Rng): BidRound {
  const age = lotAge(lot, world);
  const bids = lot.bidders.map((bidder) => {
    const raw = bidderValuation(lot, bidder, age, rng.fork(`bid:${bidder.id}`));
    const bid = Math.floor(raw / START.bidStep) * START.bidStep;
    return { bidder, bid: bid >= lot.reserve ? bid : null };
  });
  let best: { who: string; bid: number } | null = null;
  for (const b of bids) {
    if (b.bid !== null && (!best || b.bid > best.bid)) best = { who: b.bidder.id, bid: b.bid };
  }
  const playerIn = playerBid !== null && playerBid >= lot.reserve;
  const playerWins = playerIn && (best === null || playerBid > best.bid);
  const winner = playerWins ? "player" : (best?.who ?? null);
  const price = playerWins ? playerBid : (best?.bid ?? null);
  const status: LotStatus =
    winner === "player"
      ? "bought"
      : playerBid === null
        ? "passed"
        : winner === null
          ? "unsold"
          : "outbid";
  return { lot: { ...lot, status, price, buyer: winner }, winner, price, bids };
}

/** The catalogue after a round: that lot settled, the next one in the ring. */
export function settleLot(catalogue: SaleCatalogue, round: BidRound): SaleCatalogue {
  const lots = catalogue.lots.map((l) => (l.number === round.lot.number ? round.lot : l));
  const next = lots.find((l) => l.status === "to_come");
  return {
    ...catalogue,
    lots: lots.map((l) => (l === next ? { ...l, status: "in_the_ring" } : l)),
  };
}

export function spentAtSale(catalogue: SaleCatalogue): number {
  return catalogue.lots.reduce((n, l) => n + (l.status === "bought" ? (l.price ?? 0) : 0), 0);
}

export function boughtAtSale(catalogue: SaleCatalogue): SaleLot[] {
  return catalogue.lots.filter((l) => l.status === "bought");
}

/** The lot in the ring, or null once the sale is over. */
export function lotInRing(catalogue: SaleCatalogue): SaleLot | null {
  return catalogue.lots.find((l) => l.status === "in_the_ring") ?? null;
}

/** The most the player can bid for this lot: the fund less what is spent, in steps. */
export function maxBid(catalogue: SaleCatalogue): number {
  const left = catalogue.budget - spentAtSale(catalogue);
  return Math.max(0, Math.floor(left / START.bidStep) * START.bidStep);
}

/** The sale is over for the player when every lot is settled or the boxes are full. */
export function saleOver(catalogue: SaleCatalogue): boolean {
  return lotInRing(catalogue) === null || boughtAtSale(catalogue).length >= START.maxBought;
}

export interface PlayerView {
  /** The most the yard would pay, in the trainer's own judgement, rounded to a step. */
  ceiling: number;
  words: string;
}

const VIEW_TEMPLATES = [
  (c: string) => `I'd go to ${c} and not a penny more.`,
  (c: string) => `Worth ${c} to us. Past that, let someone else have the worry.`,
  (c: string) => `Nice walker. ${c} buys him; anything above is hope, not judgement.`,
  (c: string) => `${c} is my number. If the room wants him more than that, fair enough.`,
] as const;

/**
 * The yard's own view of a lot: the player's trainer reads the horse with
 * their own eye (§11 `eye_for_a_horse`), so the ceiling is a noisy private
 * estimate, not the truth. Deterministic per lot.
 */
export function playerView(
  lot: SaleLot,
  world: World,
  rng: Rng,
  format: (n: number) => string = (n) => `£${n.toLocaleString("en-GB")}`,
): PlayerView {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const trainer = world.people.find(
    (p): p is Trainer => p.role === "trainer" && p.id === stable?.trainer_person,
  );
  const eye = trainer?.attributes.eye_for_a_horse ?? 50;
  const sd = Math.max(1, START.viewSdBase - START.bidderSdPerEye * eye);
  const ability = overallAbility(lot.horse.true_attributes) + rng.normal(0, sd);
  const ceiling = Math.max(
    START.bidStep,
    roundToStep(valueFromAbility(ability, lotAge(lot, world))),
  );
  const template = VIEW_TEMPLATES[rng.int(0, VIEW_TEMPLATES.length - 1)] ?? VIEW_TEMPLATES[0];
  return { ceiling, words: template(format(ceiling)) };
}

/** "2yo · unraced · est 9–12k" / "5yo g · OR 62 · est 14–18k" */
export function lotLine(lot: SaleLot, world: World): string {
  const age = lotAge(lot, world);
  const mark = lot.horse.state.handicap_marks[0]?.mark ?? null;
  const sex = { colt: "c", filly: "f", gelding: "g", horse: "h", mare: "m" }[lot.horse.sex];
  const k = (n: number) => `${Math.round(n / 1000)}k`;
  const est = `est ${k(lot.estimate_low)}–${k(lot.estimate_high)}`;
  return mark === null
    ? `${age}yo ${sex} · unraced · ${est}`
    : `${age}yo ${sex} · OR ${mark} · ${est}`;
}

/** The mark an unraced lot would carry if its ability were known: for tests and tuning only. */
export function hiddenMark(lot: SaleLot): number {
  return markFromAbility(overallAbility(lot.horse.true_attributes));
}

/**
 * Leave the sale: bought horses join the yard in the player's own name (their
 * trainer person is the owner, DESIGN.md §10), the balance is the cash in the
 * bank plus what is left of the fund, and the start is recorded.
 */
export function finishSales(world: World, catalogue: SaleCatalogue): World {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  if (!stable) throw new Error("finishSales: no player stable");
  const bought = boughtAtSale(catalogue).map<Horse>((l) => ({
    ...l.horse,
    owner_id: stable.trainer_person,
    stable_id: stable.id,
    status: "in_training",
  }));
  const balance = world.difficulty.starting_cash + catalogue.budget - spentAtSale(catalogue);
  return {
    ...world,
    horses: sortById([...world.horses, ...bought]),
    stables: world.stables.map((s) => (s.id === stable.id ? { ...s, balance } : s)),
    player: world.player ? { ...world.player, start: "sales" } : null,
  };
}
