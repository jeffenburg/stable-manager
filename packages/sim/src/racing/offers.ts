import { emptyFlow, type MoneyFlow } from "../money/money";
import { createRng } from "../rng";
import type { Horse, IsoDate, Message, Offer, World } from "../schema";
import { saleDays } from "../season/october";
import { addDays, daysBetween } from "../time/date";
import { flatMark } from "./field";
import { purchase } from "./market";
import { nextMessageId } from "./messages";

/**
 * Offers on any horse (DESIGN.md §12 "Offers"; built 4 Dec 2026). The player offers for a
 * horse in another yard; the owner answers the next morning, through its trainer, with a yes,
 * a no, or a price it would take. Owners rarely sell a horse they like: a target, a big mark,
 * a pattern win or being the yard's best all raise the price, and an ambitious owner more so.
 * An accepted offer completes at once through the ledger; a counter can be taken from the
 * message for a week. Pure and seeded on the horse and the day the offer was made.
 */

export const OFFERS = {
  /** The owner's price as a multiple of the horse's value, before the reasons. */
  reluctanceBase: 1.25,
  /** A horse already for sale goes for a little under its asking price. */
  forSaleReluctance: 0.95,
  target: 0.35,
  bigEntry: 0.25,
  bigEntryPrize: 30_000,
  starMark: 95,
  star: 0.5,
  bestInYard: 0.25,
  patternWinner: 0.3,
  ambitiousOwner: 0.15,
  ambitiousFrom: 65,
  /** A horse that won within this many days is held for more: the rise is still to come. */
  recentWinDays: 30,
  recentWinner: 0.3,
  /** No owner lets a horse in training go for less than this. */
  minPrice: 3_000,
  /** Noise on the owner's price, as a log-normal sd. */
  noiseSd: 0.1,
  /** An offer this share of the owner's price or more gets a counter; less, a no. */
  counterFrom: 0.8,
  /** The counter is the owner's price, a little above, rounded to £500. */
  counterRaise: 1.05,
  /** After a no, the yard will not hear another offer for this long; a counter stands this long. */
  cooldownDays: 7,
  counterDays: 7,
  /** Answered offers are kept this long, for the cooldown. */
  keepDays: 30,
} as const;

export const ACCEPT_OFFER = "accept_offer";

/**
 * Buying a yearling off the buyer after the sale (7 Dec 2026, the user missed the sale twice;
 * "they can refuse outright"). For `days` after the sale's last day a yearling the room bought
 * can be offered for, like any horse in a yard: the buyer wants the hammer price and a premium
 * (more for a dearer lot), and some will not sell at any price, more often the dearer the lot.
 */
export const POST_SALE = {
  days: 21,
  /** The premium over the hammer price: from low, up to high for the dearest lots. */
  premiumLow: 0.15,
  premiumHigh: 0.3,
  /** Lots at or above this price ask the top premium and refuse most often. */
  dearFrom: 150_000,
  /** The chance the buyer will not sell at all: base, rising to base + dear for the dearest. */
  refuseBase: 0.25,
  refuseDear: 0.35,
} as const;

/** The last day a yearling bought at the sale can be offered for, or null when it cannot. */
export function postSaleUntil(horse: Horse): IsoDate | null {
  if (horse.status !== "yearling" || !horse.sale || horse.sale.price === null) return null;
  const last = saleDays(horse.sale.year)[2];
  return last ? addDays(last, POST_SALE.days) : null;
}

/** How dear the lot was, 0 to 1, for the premium and the refusal. */
function dearness(horse: Horse): number {
  return Math.min(1, (horse.sale?.price ?? 0) / POST_SALE.dearFrom);
}

/** Whether this buyer will not sell the yearling at any price: fixed for the horse. */
export function boughtToKeep(world: World, horse: Horse): boolean {
  const chance = POST_SALE.refuseBase + POST_SALE.refuseDear * dearness(horse);
  return createRng(`${world.seed}/post-sale:${horse.id}`).next() < chance;
}

export type OfferResult = { ok: true; world: World } | { ok: false; reason: string };

function offersOf(world: World): readonly Offer[] {
  return world.player?.offers ?? [];
}

function roundTo(n: number, step: number): number {
  return Math.round(n / step) * step;
}

/** A guide from the public record: what horses of about this rating are worth. */
export function offerGuide(world: World, horse: Horse): number {
  // A yearling just bought at the sale: what it made in the ring (7 Dec 2026).
  if (postSaleUntil(horse) && horse.sale?.price != null) {
    return Math.max(500, roundTo(horse.sale.price, 500));
  }
  const mark = flatMark(horse);
  const peers = world.horses
    .filter(
      (h) =>
        h.id !== horse.id &&
        h.status !== "retired" &&
        h.status !== "yearling" &&
        h.stable_id !== null,
    )
    .filter((h) => {
      const m = flatMark(h);
      return mark === null ? m === null : m !== null && Math.abs(m - mark) <= 3;
    })
    .map((h) => h.value)
    .sort((a, b) => a - b);
  const median = peers[Math.floor(peers.length / 2)] ?? horse.value;
  return Math.max(500, roundTo(median, 500));
}

/** Why the player cannot offer for this horse now, or null when they can. */
export function offerBlocked(world: World, horseId: string, amount: number): string | null {
  const playerId = world.player_stable_id;
  const buyer = world.stables.find((s) => s.id === playerId);
  const horse = world.horses.find((h) => h.id === horseId);
  if (!buyer || !world.player) return "no stable";
  if (!horse?.stable_id) return "not in a yard";
  if (horse.stable_id === playerId) return "already yours";
  if (horse.status === "retired") return "retired";
  if (horse.status === "yearling") {
    // Bought at the sale: the buyer can be asked for three weeks after it (7 Dec 2026).
    const until = postSaleUntil(horse);
    if (!until) return "a yearling: they change hands at the sales";
    if (world.current_date > until) return "a yearling: the time to buy it off the buyer has gone";
  }
  if (!(amount > 0)) return "an offer needs a price";
  const inYard = world.horses.filter(
    (h) => h.stable_id === playerId && h.status !== "retired",
  ).length;
  if (inYard >= buyer.box_count) return `no box free (${inYard} of ${buyer.box_count})`;
  if (buyer.balance - amount < -buyer.overdraft_limit) return "the bank won't stand it";
  const mine = offersOf(world).filter((o) => o.horse_id === horseId);
  if (mine.some((o) => o.outcome === "pending")) return "an offer is already with them";
  const refused = mine.find(
    (o) =>
      o.outcome === "refused" &&
      o.answered !== null &&
      daysBetween(o.answered, world.current_date) < OFFERS.cooldownDays,
  );
  if (refused) return "they said no this week; give it a few days";
  return null;
}

/** The player makes an offer: it waits on the owner until the next morning. */
export function makeOffer(world: World, horseId: string, amount: number): OfferResult {
  const blocked = offerBlocked(world, horseId, amount);
  if (blocked || !world.player) return { ok: false, reason: blocked ?? "no stable" };
  const offer: Offer = {
    horse_id: horseId,
    amount: Math.round(amount),
    made: world.current_date,
    answered: null,
    outcome: "pending",
    counter: null,
  };
  return {
    ok: true,
    world: { ...world, player: { ...world.player, offers: [...offersOf(world), offer] } },
  };
}

/** The owner's price for the horse today, and the reasons behind it. Pure for the seed. */
export function ownerPrice(
  world: World,
  horse: Horse,
  made: IsoDate,
): { price: number; reasons: string[] } {
  const reasons: string[] = [];
  // A yearling just bought at the sale: the hammer price and the buyer's premium; or not at all.
  if (horse.status === "yearling" && horse.sale?.price != null) {
    if (boughtToKeep(world, horse)) return { price: Number.POSITIVE_INFINITY, reasons: ["keep"] };
    const premium =
      POST_SALE.premiumLow + (POST_SALE.premiumHigh - POST_SALE.premiumLow) * dearness(horse);
    const noise = Math.exp(
      createRng(`${world.seed}/offer:${horse.id}:${made}`).normal(0, OFFERS.noiseSd / 2),
    );
    return { price: horse.sale.price * (1 + premium) * noise, reasons: ["just_bought"] };
  }
  let reluctance: number = OFFERS.reluctanceBase;
  if (horse.status === "for_sale") reluctance = OFFERS.forSaleReluctance;
  else {
    if (horse.state.plan?.target_race_id) {
      reluctance += OFFERS.target;
      reasons.push("target");
    }
    const fixtureDate = new Map(world.fixtures.map((f) => [f.id, f.date]));
    const races = new Map(world.races.map((r) => [r.id, r]));
    const bigEntry = world.entries.some((e) => {
      if (e.horse_id !== horse.id || e.withdrawn_reason !== null) return false;
      const race = races.get(e.race_id);
      const d = race ? fixtureDate.get(race.fixture_id) : undefined;
      return (
        !!race &&
        !!d &&
        d >= made &&
        d <= addDays(made, 42) &&
        (race.pattern_level !== null || race.prize_fund >= OFFERS.bigEntryPrize)
      );
    });
    if (bigEntry) {
      reluctance += OFFERS.bigEntry;
      reasons.push("big_entry");
    }
    const mark = flatMark(horse) ?? 0;
    if (mark >= OFFERS.starMark) {
      reluctance += OFFERS.star;
      reasons.push("star");
    }
    const yard = world.horses.filter(
      (h) => h.stable_id === horse.stable_id && h.status !== "retired",
    );
    if (yard.length > 1 && yard.every((h) => (flatMark(h) ?? 0) <= mark)) {
      reluctance += OFFERS.bestInYard;
      reasons.push("best_in_yard");
    }
    const patternWins = horse.state.handicap_marks.some((m) =>
      Object.values(m.pattern_wins).some((n) => n > 0),
    );
    if (patternWins) {
      reluctance += OFFERS.patternWinner;
      reasons.push("pattern_winner");
    }
    const wonLately = world.runs.some(
      (r) =>
        r.horse_id === horse.id &&
        r.position === 1 &&
        r.date <= made &&
        daysBetween(r.date, made) <= OFFERS.recentWinDays,
    );
    if (wonLately) {
      reluctance += OFFERS.recentWinner;
      reasons.push("recent_winner");
    }
    const owner = world.people.find((p) => p.id === horse.owner_id);
    if (owner?.role === "owner" && owner.attributes.ambition >= OFFERS.ambitiousFrom) {
      reluctance += OFFERS.ambitiousOwner;
      reasons.push("ambitious_owner");
    }
  }
  const noise = Math.exp(
    createRng(`${world.seed}/offer:${horse.id}:${made}`).normal(0, OFFERS.noiseSd),
  );
  return { price: Math.max(OFFERS.minPrice, horse.value * reluctance * noise), reasons };
}

const REFUSAL: Record<string, string> = {
  keep: "They bought to race, not to trade: not for sale at any price.",
  just_bought: "They've only just bought, and not to sell on at a loss.",
  target: "They have a race in mind for the horse and won't sell before it.",
  big_entry: "The horse has a big day coming and they want to see it through.",
  star: "It's the kind of horse an owner waits years for; they aren't selling.",
  best_in_yard: "It's the best horse in the yard and the trainer won't let it go.",
  pattern_winner: "A pattern winner isn't sold for ordinary money.",
  ambitious_owner: "The owner has big plans and isn't selling.",
  recent_winner: "It's just won, and the owner wants to see what it does off the new mark first.",
};

function pronouns(horse: Horse) {
  const she = horse.sex === "filly" || horse.sex === "mare";
  return { he: she ? "she" : "he", He: she ? "She" : "He", him: she ? "her" : "him" };
}

function pounds(n: number): string {
  return `£${Math.round(n).toLocaleString("en-GB")}`;
}

/**
 * The morning's answers: every offer made before today is answered, the owner's price
 * against the offer. An acceptance completes at once (a box and the money permitting); a
 * counter waits on the player; a no starts the cooldown.
 */
export function answerOffers(world: World, date: IsoDate, flow: MoneyFlow = emptyFlow()): World {
  if (!world.player || world.player_stable_id === null) return world;
  const pending = offersOf(world).filter((o) => o.outcome === "pending" && o.made < date);
  const kept = offersOf(world).filter(
    (o) =>
      o.outcome === "pending" ||
      o.answered === null ||
      daysBetween(o.answered, date) <= OFFERS.keepDays,
  );
  if (pending.length === 0 && kept.length === offersOf(world).length) return world;
  let w: World = { ...world, player: { ...world.player, offers: kept } };
  for (const offer of pending) {
    const horse = w.horses.find((h) => h.id === offer.horse_id);
    const seller = horse?.stable_id ? w.stables.find((s) => s.id === horse.stable_id) : undefined;
    const answer = (outcome: Offer["outcome"], counter: number | null = null) => {
      if (!w.player) return;
      w = {
        ...w,
        player: {
          ...w.player,
          offers: (w.player.offers ?? []).map((o) =>
            o.horse_id === offer.horse_id && o.made === offer.made && o.outcome === "pending"
              ? { ...o, outcome, answered: date, counter }
              : o,
          ),
        },
      };
    };
    if (!horse || !seller || seller.id === w.player_stable_id || horse.status === "retired") {
      answer("lapsed");
      continue;
    }
    const p = pronouns(horse);
    const { price, reasons } = ownerPrice(w, horse, offer.made);
    const note = (subject: string, body: string, actions: string[] = []) => {
      const m: Message = {
        id: nextMessageId(w),
        stable_id: w.player_stable_id as string,
        date,
        kind: "market",
        from_person: seller.trainer_person,
        subject,
        body,
        race_id: null,
        horse_id: horse.id,
        actions,
        read_at: null,
      };
      w = { ...w, messages: [...w.messages, m] };
    };
    if (offer.amount >= price) {
      const bought = purchase(
        w,
        horse.id,
        offer.amount,
        date,
        flow,
        `${horse.name}, bought by offer`,
      );
      if (bought.ok) {
        w = bought.world;
        answer("accepted");
        note(
          `${horse.name}: offer accepted`,
          `${seller.name} have taken your ${pounds(offer.amount)} for ${horse.name}.\n\n${p.He}'s yours: the money has gone through and ${p.he} comes to the yard today.`,
        );
      } else {
        answer("lapsed");
        note(
          `${horse.name}: accepted, but it fell through`,
          `${seller.name} would have taken your ${pounds(offer.amount)} for ${horse.name}, but the deal couldn't go through: ${bought.reason}.`,
        );
      }
    } else if (Number.isFinite(price) && offer.amount >= price * OFFERS.counterFrom) {
      const counter = Math.max(offer.amount + 500, roundTo(price * OFFERS.counterRaise, 500));
      answer("countered", counter);
      note(
        `${horse.name}: they'd take ${pounds(counter)}`,
        `${seller.name} won't take ${pounds(offer.amount)} for ${horse.name}, but they'd let ${p.him} go for ${pounds(counter)}.\n\nThe price stands for a week.`,
        [`${ACCEPT_OFFER}:${counter}`],
      );
    } else {
      answer("refused");
      const why =
        reasons.map((r) => REFUSAL[r]).find((x) => x) ??
        "They like the horse and see no reason to sell at that.";
      note(
        `${horse.name}: not for sale at that`,
        `${seller.name} have said no to ${pounds(offer.amount)} for ${horse.name}.\n\n${why}`,
      );
    }
  }
  return w;
}

/** The price a counter message offers, or null. */
export function counterOf(message: Message): number | null {
  const a = message.actions.find((x) => x.startsWith(`${ACCEPT_OFFER}:`));
  const n = a ? Number(a.slice(ACCEPT_OFFER.length + 1)) : Number.NaN;
  return Number.isFinite(n) ? n : null;
}

/** The player takes a counter from its message, within the week it stands. */
export function acceptCounter(
  world: World,
  messageId: string,
  flow: MoneyFlow = emptyFlow(),
): OfferResult {
  const m = world.messages.find((x) => x.id === messageId);
  const price = m ? counterOf(m) : null;
  if (!m || price === null || !m.horse_id) return { ok: false, reason: "no offer to accept" };
  const close = (w: World, line: string): World => ({
    ...w,
    messages: w.messages.map((x) =>
      x.id === messageId
        ? {
            ...x,
            actions: x.actions.filter((a) => !a.startsWith(ACCEPT_OFFER)),
            body: `${x.body}\n\n${line}`,
          }
        : x,
    ),
  });
  if (daysBetween(m.date, world.current_date) > OFFERS.counterDays)
    return { ok: true, world: close(world, "The price lapsed before you took it.") };
  const horse = world.horses.find((h) => h.id === m.horse_id);
  if (!horse || horse.stable_id === null || horse.stable_id === world.player_stable_id)
    return { ok: true, world: close(world, "The horse has gone elsewhere.") };
  const bought = purchase(
    world,
    horse.id,
    price,
    world.current_date,
    flow,
    `${horse.name}, bought by offer`,
  );
  if (!bought.ok) return bought;
  return {
    ok: true,
    world: close(bought.world, `Done at ${pounds(price)}. ${horse.name} comes to the yard today.`),
  };
}
