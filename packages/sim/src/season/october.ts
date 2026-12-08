import { names as defaultNames } from "@stable/content";
import { valueFromAbility } from "../generate/horse";
import { pedigreeName } from "../generate/names";
import {
  damOf,
  meanBookGrade,
  PEDIGREE,
  type PedigreeWords,
  pedigreeExpectation,
  pedigreeWords,
  rosterFor,
} from "../generate/pedigree";
import { secretaryOf } from "../money/bank";
import { emptyFlow, type MoneyFlow, move } from "../money/money";
import { nextMessageId } from "../racing/messages";
import { createRng } from "../rng";
import type { Horse, IsoDate, Message, Owner, SilksColour, Trainer, World } from "../schema";
import { addDays, isoWeekday } from "../time/date";
import { SHOPPING } from "./shopping";

/**
 * The October Yearling Sale (DESIGN.md §11 "The yearling sale", brief 6.4 step 4). The crop's
 * sale lots, ranked by their estimate into three books over three days at Newmarket. The
 * catalogue is derived from the world (nothing stored but the shortlist and each lot's
 * result); the room bids from its own reads; the player bids in the ring on the shortlist.
 */
export const OCTOBER = {
  house: "Heath Bloodstock",
  sale: "October Yearling Sale",
  catalogueOn: "09-15",
  /** The sale starts on the first Tuesday on or after this date. */
  firstDayFrom: "10-07",
  books: 3,
  /** A sire's stud fee from his grade: feeBase × e^(feeSlope × grade), to £500. */
  feeBase: 8_000,
  feeSlope: 0.9,
  /** The conformation note's read of the potential (sd, potential points). */
  noteSd: 6,
  /** The estimate weighs the pedigree's expectation and the note's read equally. */
  pedigreeWeight: 0.5,
  estimateLow: 0.8,
  estimateHigh: 1.25,
  reserveOfLow: 1,
  /** A yearling is worth less than its potential at two: time, risk and keep to come. */
  discount: 0.45,
  /** A bidder spends no more than its owner's wealth allows: spendBase × e^(wealth × spendPerWealth). */
  spendBase: 4_000,
  spendPerWealth: 1 / 18,
  /** A bidder's read of the potential: sd = eyeSdBase + eyeSdPerPoint × (100 − eye). */
  eyeSdBase: 2,
  eyeSdPerPoint: 0.06,
  /** Weight of a bidder's own read against the estimate. */
  ownWeight: 0.5,
  wantLow: 0.75,
  wantHigh: 1.05,
  agentWantLow: 0.85,
  agentWantHigh: 1.0,
  agentEye: 88,
  ownerEye: 45,
  agents: 3,
  /** Bidders in the room per lot, by book. */
  roomByBook: [
    [4, 6],
    [3, 5],
    [1, 3],
  ] as const,
} as const;

export type OctoberBidderKind = "agent" | "trainer" | "owner";

export interface OctoberBidder {
  id: string;
  name: string;
  kind: OctoberBidderKind;
  eye: number;
  /** The owner the horse is bought for (and goes to that owner's trainer). */
  for_owner: string;
}

export interface OctoberLot {
  horse: Horse;
  number: number;
  /** 1–3: the day and the book. */
  book: number;
  day: IsoDate;
  sire_fee: number;
  vendor: string;
  /** The pedigree as the catalogue prints it (DESIGN.md §11 "Shopping with a brief"). */
  pedigree: PedigreeWords | null;
  /** The vendor's colour, for the catalogue's dot (the same before and after the sale). */
  vendor_colour: SilksColour;
  note: string;
  /** The catalogue's read of the potential (pedigree and the note): public, what the room blends with. */
  read: number;
  estimate_low: number;
  estimate_high: number;
  reserve: number;
}

/** The three days of the sale in a year. */
export function saleDays(year: number): IsoDate[] {
  let d = `${year}-${OCTOBER.firstDayFrom}`;
  while (isoWeekday(d) !== 2) d = addDays(d, 1);
  return [d, addDays(d, 1), addDays(d, 2)];
}

/** "Heath Bloodstock October Yearling Sale" */
export function saleName(): string {
  return `${OCTOBER.house} ${OCTOBER.sale}`;
}

function hash(s: string): number {
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x;
}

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

const STUD_SUFFIX = ["Stud", "Farm", "Park Stud", "House Stud", "Manor Stud", "Bloodstock"];

/** A breeder's stud: "Hartley Park Stud". */
export function studName(owner: Owner): string {
  return `${owner.last_name} ${STUD_SUFFIX[hash(owner.id) % STUD_SUFFIX.length]}`;
}

function step(x: number): number {
  return x < 20_000 ? 500 : x < 100_000 ? 1_000 : 5_000;
}

/** A price rounded down to the auctioneer's step. */
export function toStep(x: number): number {
  const s = step(x);
  return Math.max(s, Math.floor(x / s) * s);
}

/** What a yearling of this potential is worth to the trade: the potential priced at two. */
export function yearlingValue(potential: number): number {
  return OCTOBER.discount * valueFromAbility(potential, 2);
}

const NOTES: ReadonlyArray<readonly [number, readonly string[]]> = [
  [
    1.3,
    [
      "A big, scopey {w} who walks like a good one; the pick of the draft.",
      "Outstanding: balanced, powerful and with a lovely easy action.",
    ],
  ],
  [
    0.6,
    [
      "A strong, well-made {w} with a good walk on him.",
      "Correct and athletic, with plenty of quality about {him}.",
    ],
  ],
  [
    -0.2,
    [
      "A nice, honest sort; nothing wrong with {him}.",
      "Plain enough, but correct and a good mover.",
    ],
  ],
  [
    -0.9,
    [
      "On the small side and a bit light of bone.",
      "Turns a foot out in front; a useful sort at a price.",
    ],
  ],
  [
    Number.NEGATIVE_INFINITY,
    ["Weak and backward; one for the long game.", "Toes in and a short walk; will need time."],
  ],
];

function noteWords(z: number, h: Horse): string {
  const row = NOTES.find(([at]) => z >= at) ?? NOTES[NOTES.length - 1];
  const options = row?.[1] ?? [""];
  const text = options[hash(h.id) % options.length] ?? "";
  const filly = h.sex === "filly";
  return text.replace("{w}", filly ? "filly" : "colt").replace("{him}", filly ? "her" : "him");
}

/** The sale lots of a crop year (made that September), before ranking. */
function saleHorses(world: World, year: number): Horse[] {
  return world.horses.filter(
    (h) => h.crop_route === "sale" && Number(h.dob.slice(0, 4)) === year - 1,
  );
}

/**
 * The catalogue of \`year\`'s sale: every sale lot with its estimate, ranked into books.
 * Deterministic from the world; the horses as they stand now (a sold lot keeps its number).
 */
export function catalogue(world: World, year: number): OctoberLot[] {
  const horses = saleHorses(world, year);
  if (horses.length === 0) return [];
  const roster = rosterFor(world, year);
  const sires = new Map(roster.map((s) => [s.name, s]));
  const meanGrade = meanBookGrade(roster);
  const people = new Map(world.people.map((p) => [p.id, p]));
  const days = saleDays(year);
  const centre = 54.4;
  const spread = 8;
  const priced = horses.map((h) => {
    const sire = sires.get(h.sire_text);
    const grade = sire?.grade ?? 0;
    const rng = createRng(`${world.seed}/october:${h.id}`);
    const read = h.true_attributes.potential + rng.fork("note").normal(0, OCTOBER.noteSd);
    const expected = sire
      ? pedigreeExpectation(sire, damOf(world, h.dam_text), meanGrade)
      : PEDIGREE.centre;
    const estimate = OCTOBER.pedigreeWeight * expected + (1 - OCTOBER.pedigreeWeight) * read;
    const mid = yearlingValue(estimate);
    const low = toStep(mid * OCTOBER.estimateLow);
    const consignor = h.sale?.vendor ? null : (people.get(h.owner_id) as Owner | undefined);
    return {
      h,
      mid,
      read: estimate,
      estimate_low: low,
      estimate_high: toStep(mid * OCTOBER.estimateHigh),
      reserve: toStep(low * OCTOBER.reserveOfLow),
      sire_fee: toStep(OCTOBER.feeBase * Math.exp(OCTOBER.feeSlope * grade)),
      vendor: h.sale?.vendor ?? (consignor ? studName(consignor) : "a private breeder"),
      note: noteWords((read - centre) / spread, h),
    };
  });
  priced.sort((a, b) => b.mid - a.mid || (a.h.id < b.h.id ? -1 : 1));
  const per = Math.ceil(priced.length / OCTOBER.books);
  return priced.map((p, i) => {
    const book = Math.min(OCTOBER.books, Math.floor(i / per) + 1);
    return {
      horse: p.h,
      number: i + 1,
      book,
      day: days[book - 1] as IsoDate,
      sire_fee: p.sire_fee,
      vendor: p.vendor,
      vendor_colour: VENDOR_COLOURS[hash(p.vendor) % VENDOR_COLOURS.length] as SilksColour,
      pedigree: pedigreeWords(world, p.h),
      note: p.note,
      estimate_low: p.estimate_low,
      estimate_high: p.estimate_high,
      reserve: p.reserve,
      read: p.read,
    };
  });
}

/** The sale's year for a date: this year's from the catalogue to the end of the year. */
export function saleYearOf(date: IsoDate): number {
  return Number(date.slice(0, 4));
}

/** The pool the room is drawn from: three agents, the AI trainers, the wealthiest owners. */
function roomPool(world: World): OctoberBidder[] {
  const rng = createRng(`${world.seed}/october-room`);
  const owners = world.people
    .filter((p): p is Owner => p.role === "owner" && p.stable_id !== null)
    .filter((o) => o.stable_id !== world.player_stable_id);
  const rich = [...owners]
    .sort((a, b) => b.attributes.wealth - a.attributes.wealth || (a.id < b.id ? -1 : 1))
    .slice(0, 30);
  const agents: OctoberBidder[] = [];
  for (let i = 0; i < OCTOBER.agents; i++) {
    const last = defaultNames.last[rng.int(0, defaultNames.last.length - 1)] ?? "Agent";
    const client = rich[rng.int(0, Math.max(0, rich.length - 1))];
    if (!client) continue;
    agents.push({
      id: `agent_${i + 1}`,
      name: `${last} Bloodstock (agent)`,
      kind: "agent",
      eye: OCTOBER.agentEye - i * 3,
      for_owner: client.id,
    });
  }
  const trainers: OctoberBidder[] = [];
  for (const t of world.people) {
    if (t.role !== "trainer" || t.stable_id === null || t.stable_id === world.player_stable_id)
      continue;
    const theirs = owners.filter((o) => o.stable_id === t.stable_id);
    if (theirs.length === 0) continue;
    const client = [...theirs].sort(
      (a, b) => b.attributes.wealth - a.attributes.wealth || (a.id < b.id ? -1 : 1),
    )[hash(t.id) % Math.min(3, theirs.length)];
    if (!client) continue;
    trainers.push({
      id: `trainer_${t.id}`,
      name: `${t.first_name.charAt(0)}. ${t.last_name} (trainer)`,
      kind: "trainer",
      eye: (t as Trainer).attributes.eye_for_a_horse,
      for_owner: client.id,
    });
  }
  const ownerBidders = rich.slice(0, 10).map<OctoberBidder>((o) => ({
    id: `owner_${o.id}`,
    name: `${o.first_name.charAt(0)}. ${o.last_name} (owner)`,
    kind: "owner",
    eye: OCTOBER.ownerEye,
    for_owner: o.id,
  }));
  return [...agents, ...trainers, ...ownerBidders];
}

/** Who is in for a lot: drawn from the pool, more for the better books. */
export function roomFor(world: World, lot: OctoberLot, pool = roomPool(world)): OctoberBidder[] {
  const rng = createRng(`${world.seed}/october:${lot.horse.id}`).fork("room");
  const [lo, hi] = OCTOBER.roomByBook[lot.book - 1] ?? [1, 3];
  const n = rng.int(lo, hi);
  const chosen: OctoberBidder[] = [];
  const weights = pool.map((b) =>
    b.kind === "agent" ? (lot.book === 1 ? 8 : 2) : b.kind === "owner" ? 1.5 : 1,
  );
  for (let k = 0; k < n * 4 && chosen.length < n; k++) {
    let total = 0;
    for (const w of weights) total += w;
    let r = rng.next() * total;
    let pick = 0;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i] ?? 0;
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    const b = pool[pick];
    if (b && !chosen.includes(b)) chosen.push(b);
  }
  return chosen;
}

export interface RoomBid {
  bidder: OctoberBidder;
  /** Null: below the reserve, they sat on their hands. */
  bid: number | null;
}

/** What each of the room bids for a lot: its own read blended with the estimate, times want. */
export function roomBids(world: World, lot: OctoberLot, pool = roomPool(world)): RoomBid[] {
  const rng = createRng(`${world.seed}/october:${lot.horse.id}`);
  const people = new Map(world.people.map((q) => [q.id, q]));
  return roomFor(world, lot, pool).map((bidder) => {
    const r = rng.fork(`bid:${bidder.id}`);
    const sd = OCTOBER.eyeSdBase + OCTOBER.eyeSdPerPoint * (100 - bidder.eye);
    // Its own read of the potential, blended with the catalogue's, then priced.
    const own = lot.horse.true_attributes.potential + r.normal(0, sd);
    const blended = OCTOBER.ownWeight * own + (1 - OCTOBER.ownWeight) * lot.read;
    const client = people.get(bidder.for_owner);
    const wealth = client?.role === "owner" ? client.attributes.wealth : 50;
    const cap = OCTOBER.spendBase * Math.exp(wealth * OCTOBER.spendPerWealth);
    const [lo, hi] =
      bidder.kind === "agent"
        ? [OCTOBER.agentWantLow, OCTOBER.agentWantHigh]
        : [OCTOBER.wantLow, OCTOBER.wantHigh];
    const raw = Math.min(cap, yearlingValue(blended) * (lo + r.next() * (hi - lo)));
    const bid = toStep(raw);
    return { bidder, bid: bid >= lot.reserve ? bid : null };
  });
}

/** The yard's own view of a lot: the trainer's eye on the potential, priced as a ceiling. */
export function lotView(world: World, lot: OctoberLot): { ceiling: number; words: string } {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const trainer = world.people.find(
    (p): p is Trainer => p.role === "trainer" && p.id === stable?.trainer_person,
  );
  const eye = trainer?.attributes.eye_for_a_horse ?? 50;
  const rng = createRng(`${world.seed}/october-view:${lot.horse.id}`);
  const sd = OCTOBER.eyeSdBase + OCTOBER.eyeSdPerPoint * (100 - eye);
  // Never more than the look's cap over the catalogue's estimate (7 Dec 2026).
  const ceiling = Math.min(
    toStep(yearlingValue(lot.horse.true_attributes.potential + rng.normal(0, sd))),
    toStep(lot.estimate_high * SHOPPING.ceilingOverEstimate),
  );
  const c = `£${ceiling.toLocaleString("en-GB")}`;
  const words = [
    `I'd go to ${c} and not a penny more.`,
    `Worth ${c} to us. Past that, let someone else have the worry.`,
    `${c} is my number. If the room wants it more, fair enough.`,
    `Nice walker. ${c} buys it; anything above is hope, not judgement.`,
  ][rng.int(0, 3)] as string;
  return { ceiling, words };
}

export interface LotResult {
  lot: OctoberLot;
  /** "player", a bidder id, or null when bought back. */
  winner: string | null;
  price: number | null;
  bids: RoomBid[];
  playerBid: number | null;
}

/** Boxes the player has for yearlings: the yard's, less horses in it and yearlings bought and coming. */
export function playerBoxesFree(world: World): number {
  const playerId = world.player_stable_id;
  const stable = world.stables.find((s) => s.id === playerId);
  if (!stable) return 0;
  const inYard = world.horses.filter(
    (h) => h.stable_id === playerId && h.status !== "retired",
  ).length;
  const coming = world.horses.filter(
    (h) => h.stable_id === null && h.status === "yearling" && h.owner_id === stable.trainer_person,
  ).length;
  return stable.box_count - inYard - coming;
}

/** Why the player cannot bid this much for this lot today, or null. */
export function saleBidProblem(world: World, horseId: string, amount: number): string | null {
  const playerId = world.player_stable_id;
  const stable = world.stables.find((s) => s.id === playerId);
  if (!stable) return "no yard";
  const lot = catalogue(world, saleYearOf(world.current_date)).find((l) => l.horse.id === horseId);
  if (!lot) return "not in the catalogue";
  if (lot.horse.sale) return "already sold";
  if (lot.day !== world.current_date) return "not in the ring today";
  if (playerBoxesFree(world) <= 0) return "no box free for a yearling";
  if (stable.balance - amount < -stable.overdraft_limit) return "the bank won't stand it";
  return null;
}

/**
 * Sell one lot: the highest bid at or above the reserve buys it, a tie to the room; nobody
 * there and it is bought back. The player pays at the hammer (bloodstock, in the ledger) and
 * owns it; the room buys for its owner. Every lot keeps its result.
 */
export function sellLot(
  world: World,
  lot: OctoberLot,
  playerBid: number | null,
  date: IsoDate,
  flow: MoneyFlow = emptyFlow(),
  pool = roomPool(world),
): { world: World; result: LotResult } {
  const bids = roomBids(world, lot, pool);
  let best: RoomBid | null = null;
  for (const b of bids) if (b.bid !== null && (!best || (b.bid ?? 0) > (best.bid ?? 0))) best = b;
  const playerIn = playerBid !== null && playerBid >= lot.reserve;
  const playerWins = playerIn && (best === null || (playerBid ?? 0) > (best.bid ?? 0));
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const winner = playerWins ? "player" : (best?.bidder.id ?? null);
  const price = playerWins ? playerBid : (best?.bid ?? null);
  const owner = playerWins
    ? (stable?.trainer_person ?? lot.horse.owner_id)
    : best?.bidder.for_owner;
  const buyer = playerWins ? (stable?.name ?? "us") : best ? best.bidder.name : "bought back";
  let w: World = {
    ...world,
    horses: world.horses.map((h) =>
      h.id === lot.horse.id
        ? {
            ...h,
            owner_id: owner ?? h.owner_id,
            sale: {
              year: saleYearOf(date),
              lot: lot.number,
              price,
              buyer,
              vendor: lot.vendor,
              ...(playerBid !== null ? { player_bid: playerBid } : {}),
            },
          }
        : h,
    ),
  };
  if (playerWins && stable && price !== null) {
    w = move(
      w,
      {
        stable_id: stable.id,
        date,
        category: "bloodstock",
        amount: -price,
        note: `Lot ${lot.number}, ${lot.horse.name}, at the ${OCTOBER.sale}`,
      },
      flow,
    );
  }
  return { world: w, result: { lot, winner, price, bids, playerBid } };
}

/** The player's shortlisted lots in the ring today, still to sell, in lot order. */
export function lotsInRing(world: World, date: IsoDate = world.current_date): OctoberLot[] {
  const shortlist = new Set(world.player?.sale_shortlist ?? []);
  if (shortlist.size === 0) return [];
  return catalogue(world, saleYearOf(date)).filter(
    (l) => l.day === date && !l.horse.sale && shortlist.has(l.horse.id),
  );
}

/** Add a lot to the shortlist, or take it off. */
export function toggleShortlist(world: World, horseId: string): World {
  if (!world.player) return world;
  const list = world.player.sale_shortlist ?? [];
  const next = list.includes(horseId) ? list.filter((id) => id !== horseId) : [...list, horseId];
  return { ...world, player: { ...world.player, sale_shortlist: next } };
}

/** The player's bid in the ring (or null: let it go). */
export function bidInRing(
  world: World,
  horseId: string,
  bid: number | null,
  flow: MoneyFlow = emptyFlow(),
): { world: World; result: LotResult } | { problem: string } {
  const date = world.current_date;
  const lot = lotsInRing(world, date).find((l) => l.horse.id === horseId);
  if (!lot) return { problem: "not in the ring" };
  if (bid !== null) {
    const problem = saleBidProblem(world, horseId, bid);
    if (problem) return { problem };
  }
  return sellLot(world, lot, bid, date, flow);
}

/**
 * The tick's step (DESIGN.md §11): the catalogue's note on 15 September; any lot whose day
 * has passed unsold goes to the room; on a sale day every lot off the player's shortlist sells.
 */
export function octoberDay(world: World, date: IsoDate): World {
  let w = world;
  const year = saleYearOf(date);
  if (date.slice(5) === OCTOBER.catalogueOn) w = catalogueNote(w, date);
  const days = saleDays(year);
  // Three days out, the secretary's reminder (7 Dec 2026, the user: "there are no sale
  // reminders. I missed it again").
  if (date === addDays(days[0] as IsoDate, -SALE_NOTES.reminderDays)) w = saleReminder(w, date);
  if (date < (days[0] as IsoDate) || date > addDays(days[2] as IsoDate, 1)) return w;
  const lots = catalogue(w, year);
  if (lots.length === 0) return w;
  const shortlist = new Set(w.player?.sale_shortlist ?? []);
  const pool = roomPool(w);
  for (const lot of lots) {
    if (lot.horse.sale) continue;
    const overdue = lot.day < date;
    const today = lot.day === date && !shortlist.has(lot.horse.id);
    if (!overdue && !today) continue;
    w = sellLot(w, lot, null, date, emptyFlow(), pool).world;
  }
  // A sale day with starred lots of ours in the ring: a note that opens the sale.
  if (days.includes(date)) w = ringNote(w, date);
  return w;
}

export const SALE_NOTES = {
  /** The reminder comes this many days before the first day. */
  reminderDays: 3,
} as const;

function dayMonth(d: IsoDate): string {
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(d.slice(8, 10))} ${m[Number(d.slice(5, 7)) - 1]}`;
}

function lotName(lot: OctoberLot): string {
  const kind = lot.horse.sex === "filly" ? "filly" : "colt";
  return `lot ${lot.number}, ${pedigreeName(lot.horse.sire_text)}'s ${kind}`;
}

/** The secretary three days out: the days, and what of ours is starred for which. */
function saleReminder(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId) return world;
  const year = saleYearOf(date);
  const lots = catalogue(world, year);
  if (lots.length === 0) return world;
  const days = saleDays(year);
  const first = days[0] as IsoDate;
  const shortlist = new Set(world.player?.sale_shortlist ?? []);
  const starred = lots.filter((l) => shortlist.has(l.horse.id) && !l.horse.sale);
  const byDay = days
    .map((d, i) => {
      const on = starred.filter((l) => l.day === d);
      return on.length > 0 ? `Day ${i + 1}, ${dayMonth(d)}: ${on.map(lotName).join("; ")}.` : null;
    })
    .filter((x): x is string => x !== null);
  const body =
    starred.length > 0
      ? `${saleName()} starts on ${dayMonth(first)}. Your starred lots come into the ring on their day; miss the day and they go to the room.\n\n${byDay.join("\n")}`
      : `${saleName()} starts on ${dayMonth(first)}, three days at Newmarket. Nothing is starred yet: star a lot in the catalogue and it comes into the ring for you on its day.`;
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "reminder",
    from_person: secretaryOf(world)?.id ?? null,
    subject: `The sale starts ${dayMonth(first)}`,
    body,
    race_id: null,
    horse_id: null,
    actions: [CATALOGUE_ACTION],
    read_at: null,
  };
  return { ...world, messages: [...world.messages, message] };
}

/** A sale day: which of our starred lots are in the ring today. Nothing when none are. */
function ringNote(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  const ring = lotsInRing(world, date);
  if (!playerId || ring.length === 0) return world;
  const n = ring.length;
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "reminder",
    from_person: secretaryOf(world)?.id ?? null,
    subject:
      n === 1
        ? `In the ring today: lot ${ring[0]?.number}`
        : `In the ring today: ${n} of your starred lots`,
    body: `${ring.map(lotName).join("; ")}. Bid today: tomorrow ${n === 1 ? "it goes" : "they go"} to the room.`,
    race_id: null,
    horse_id: null,
    actions: [CATALOGUE_ACTION],
    read_at: null,
  };
  return { ...world, messages: [...world.messages, message] };
}

function catalogueNote(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  if (!playerId) return world;
  const year = saleYearOf(date);
  const lots = catalogue(world, year);
  if (lots.length === 0) return world;
  const days = saleDays(year);
  const fmt = (d: IsoDate) => {
    const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${Number(d.slice(8, 10))} ${m[Number(d.slice(5, 7)) - 1]}`;
  };
  const top = lots[0];
  return {
    ...world,
    messages: [
      ...world.messages,
      {
        id: nextMessageId(world),
        stable_id: playerId,
        date,
        kind: "reminder",
        from_person: secretaryOf(world)?.id ?? null,
        subject: `The ${OCTOBER.sale} catalogue is out`,
        body: `${saleName()}'s catalogue is in: ${lots.length} yearlings over three days at Newmarket, ${fmt(days[0] as IsoDate)} to ${fmt(days[2] as IsoDate)}, the best pedigrees on day one. The top lot is ${top ? `${pedigreeName(top.horse.sire_text)}'s ${top.horse.sex === "filly" ? "filly" : "colt"} out of ${pedigreeName(top.horse.dam_text)}` : "a nice one"}. Tell me what we're after (the brief, at the top of the catalogue) and I'll mark what fits. We can only get round to see a dozen or so, so pick the ones worth a visit. Star any you want to bid on and they'll come into the ring for you on their day; the rest go to the room.`,
        race_id: null,
        horse_id: null,
        actions: [CATALOGUE_ACTION],
        read_at: null,
      },
    ],
  };
}

/** The catalogue note's button: the app opens the catalogue. */
export const CATALOGUE_ACTION = "catalogue";
