import { emptyFlow, type MoneyFlow, move } from "../money/money";
import type { Rng } from "../rng";
import type {
  Horse,
  IsoDate,
  Message,
  Race,
  RaceLog,
  Stable,
  TrainerPersonality,
  World,
} from "../schema";
import { daysBetween, isoWeekday, racingAge } from "../time/date";
import { withdrawEntry } from "./entries";
import { perceivedMark } from "./placing";

/**
 * The AI market (DESIGN.md §12; built 3 Dec 2026, Phase 6.3): once a week the AI yards
 * sell horses that no longer suit them and buy ones that do, and after every claiming
 * race they claim what looks worth the price. Horses move between yards, money moves
 * between balances, and the player's yard is on the receiving end of claims like anyone
 * else. The player's own listing and buying come with the Market screen later; its horses
 * for sale are left alone here.
 */
export const MARKET = {
  weekday: 1,
  /** A yard lists at most this many a week. */
  listingsPerWeek: 1,
  /** A horse this far below its yard's median mark no longer suits it; traders are quicker, classic yards slower. */
  belowMedianLb: {
    trader: 12,
    all_weather_specialist: 16,
    balanced: 20,
    plotter: 20,
    festival_targeter: 22,
    classic_yard: 25,
  } as Record<TrainerPersonality, number>,
  /** An older horse without a win this season is sold from this far below. */
  oldAge: 7,
  oldBelowMedianLb: 10,
  /** How readily each yard buys, per suitable horse per week. */
  buyChance: {
    trader: 0.6,
    all_weather_specialist: 0.35,
    balanced: 0.3,
    plotter: 0.25,
    festival_targeter: 0.2,
    classic_yard: 0.15,
  } as Record<TrainerPersonality, number>,
  /** A buyer wants this much balance over the price, and a horse no more than this far below its own median. */
  buyerBalanceFactor: 1.5,
  buyerBelowMedianLb: 10,
  buyerMaxAge: 6,
  /** Unsold after this long, a horse goes back into training. */
  delistAfterDays: 56,
  /** Claims: a horse worth this many times the claiming price is worth claiming. */
  claimValueFactor: 1.25,
  claimBalanceFactor: 2,
  claimChance: {
    trader: 0.3,
    all_weather_specialist: 0.2,
    balanced: 0.15,
    plotter: 0.15,
    festival_targeter: 0.08,
    classic_yard: 0.05,
  } as Record<TrainerPersonality, number>,
} as const;

export interface MarketEvent {
  type: "market";
  date: IsoDate;
  listed: number;
  sold: number;
  claimed: number;
}

export function isMarketDay(date: IsoDate): boolean {
  return isoWeekday(date) === MARKET.weekday;
}

/** Each stable's trainer personality. */
export function personalities(world: World): Map<string, TrainerPersonality> {
  const trainers = new Map(
    world.people.flatMap((p) => (p.role === "trainer" ? [[p.id, p.attributes.personality]] : [])),
  );
  return new Map(world.stables.map((s) => [s.id, trainers.get(s.trainer_person) ?? "balanced"]));
}

/** The median of a yard's perceived marks, 60 for an empty yard. */
export function yardMedianMark(horses: readonly Horse[]): number {
  const marks = horses.map((h) => perceivedMark(h)).sort((a, b) => a - b);
  if (marks.length === 0) return 60;
  return marks[Math.floor(marks.length / 2)] ?? 60;
}

function wonThisSeason(world: World, horseId: string, date: IsoDate): boolean {
  const season = date.slice(0, 4);
  return world.runs.some(
    (r) => r.horse_id === horseId && r.position === 1 && r.date.slice(0, 4) === season,
  );
}

/** Move a horse to a new yard, owned by that yard's trainer; the money follows inside the world. */
export function transfer(
  world: World,
  horse: Horse,
  to: Stable,
  price: number,
  date: IsoDate,
  flow: MoneyFlow,
  note: string,
): World {
  let w = world;
  if (horse.stable_id) {
    w = move(
      w,
      {
        stable_id: horse.stable_id,
        date,
        category: "bloodstock",
        amount: price,
        counterparty: to.trainer_person,
        note,
      },
      flow,
      false,
    );
  }
  w = move(
    w,
    {
      stable_id: to.id,
      date,
      category: "bloodstock",
      amount: -price,
      counterparty: horse.owner_id,
      note,
    },
    flow,
    false,
  );
  return {
    ...w,
    horses: w.horses.map((h) =>
      h.id === horse.id
        ? {
            ...h,
            stable_id: to.id,
            owner_id: to.trainer_person,
            status: "in_training",
            state: {
              ...h.state,
              listed_at: undefined,
              regime: undefined,
              last_sale: {
                date,
                price,
                from_stable_id: horse.stable_id,
                to_stable_id: to.id,
                kind: note.includes("claimed") ? "claim" : "private",
              },
            },
          }
        : h,
    ),
  };
}

export type BuyResult = { ok: true; world: World } | { ok: false; reason: string };

/**
 * The player buys a horse from the private sales (DESIGN.md §12, built 3 Dec 2026): the
 * asking price (its value) goes to the selling yard through the ledger, the horse becomes
 * the player's own (owner: the trainer), in training, in the assistant's hands, its old
 * yard's entries withdrawn. Needs a box and the money, overdraft included.
 */
export function buyHorse(
  world: World,
  horseId: string,
  date: IsoDate = world.current_date,
  flow: MoneyFlow = emptyFlow(),
): BuyResult {
  const playerId = world.player_stable_id;
  const buyer = world.stables.find((s) => s.id === playerId);
  if (!buyer) return { ok: false, reason: "no stable" };
  const horse = world.horses.find((h) => h.id === horseId);
  if (!horse) return { ok: false, reason: "horse not found" };
  if (horse.stable_id === playerId) return { ok: false, reason: "already yours" };
  if (horse.status !== "for_sale" || !horse.stable_id) return { ok: false, reason: "not for sale" };
  return purchase(world, horse.id, horse.value, date, flow, `${horse.name}, bought privately`);
}

/**
 * The player buys a horse from another yard at a price: a box and the money (overdraft
 * included) are needed; the old yard's entries are withdrawn, the money goes through the
 * ledger, and the horse arrives in training in the assistant's hands. Shared by the private
 * sales and by offers (DESIGN.md §12).
 */
export function purchase(
  world: World,
  horseId: string,
  price: number,
  date: IsoDate,
  flow: MoneyFlow,
  note: string,
): BuyResult {
  const playerId = world.player_stable_id;
  const buyer = world.stables.find((s) => s.id === playerId);
  if (!buyer) return { ok: false, reason: "no stable" };
  const horse = world.horses.find((h) => h.id === horseId);
  if (!horse?.stable_id) return { ok: false, reason: "horse not found" };
  if (horse.stable_id === playerId) return { ok: false, reason: "already yours" };
  const inYard = world.horses.filter(
    (h) => h.stable_id === playerId && h.status !== "retired",
  ).length;
  if (inYard >= buyer.box_count)
    return { ok: false, reason: `no box free (${inYard} of ${buyer.box_count})` };
  if (buyer.balance - price < -buyer.overdraft_limit)
    return {
      ok: false,
      reason: `the bank won't stand it: ${price} would take you past the overdraft`,
    };
  let w = world;
  for (const e of w.entries) {
    if (e.horse_id !== horse.id || e.withdrawn_reason !== null) continue;
    const r = withdrawEntry(w, e.id);
    if (r.ok) w = r.world;
  }
  w = transfer(w, horse, buyer, price, date, flow, note);
  return {
    ok: true,
    world: {
      ...w,
      horses: w.horses.map((h) =>
        h.id === horse.id ? { ...h, state: { ...h.state, plan: undefined } } : h,
      ),
    },
  };
}

/**
 * The Monday pass: each AI yard lists what no longer suits it, buyers take what does,
 * and stale listings go back into work. Pure and deterministic from `rng`.
 */
export function marketWeek(
  world: World,
  date: IsoDate,
  rng: Rng,
  flow: MoneyFlow = emptyFlow(),
): { world: World; event: MarketEvent } {
  const playerId = world.player_stable_id;
  const kinds = personalities(world);
  let w = world;
  let listed = 0;
  let sold = 0;

  // Stale listings back into training (the player's are theirs to manage).
  w = {
    ...w,
    horses: w.horses.map((h) =>
      h.status === "for_sale" &&
      h.stable_id !== null &&
      h.stable_id !== playerId &&
      h.state.listed_at &&
      daysBetween(h.state.listed_at, date) >= MARKET.delistAfterDays
        ? { ...h, status: "in_training", state: { ...h.state, listed_at: undefined } }
        : h,
    ),
  };

  // Listings.
  const byStable = new Map<string, Horse[]>();
  for (const h of w.horses) {
    if (h.stable_id === null || h.status === "retired") continue;
    const list = byStable.get(h.stable_id);
    if (list) list.push(h);
    else byStable.set(h.stable_id, [h]);
  }
  const listings = new Set<string>();
  for (const stable of w.stables) {
    if (stable.id === playerId) continue;
    const horses = (byStable.get(stable.id) ?? []).filter((h) => h.status === "in_training");
    if (horses.length === 0) continue;
    const kind = kinds.get(stable.id) ?? "balanced";
    const median = yardMedianMark(horses);
    const over = (byStable.get(stable.id) ?? []).length - stable.box_count;
    const candidates = horses
      .map((h) => ({ h, mark: perceivedMark(h), age: racingAge(h.dob, date) }))
      .filter(
        ({ h, mark, age }) =>
          over > 0 ||
          (age >= 4 && mark < median - MARKET.belowMedianLb[kind]) ||
          (age >= MARKET.oldAge &&
            mark < median - MARKET.oldBelowMedianLb &&
            !wonThisSeason(w, h.id, date)),
      )
      .sort((a, b) => a.mark - b.mark || a.h.id.localeCompare(b.h.id));
    for (const { h } of candidates.slice(0, MARKET.listingsPerWeek)) {
      listings.add(h.id);
      listed++;
    }
  }
  if (listings.size > 0) {
    w = {
      ...w,
      horses: w.horses.map((h) =>
        listings.has(h.id)
          ? { ...h, status: "for_sale", state: { ...h.state, listed_at: date } }
          : h,
      ),
    };
  }

  // Buyers: every AI yard with a box free looks at what is for sale, cheapest first.
  const forSale = w.horses
    .filter((h) => h.status === "for_sale" && h.stable_id !== playerId)
    .sort((a, b) => a.value - b.value || a.id.localeCompare(b.id));
  const taken = new Set<string>();
  for (const stable of w.stables) {
    if (stable.id === playerId) continue;
    const kind = kinds.get(stable.id) ?? "balanced";
    const mine = w.horses.filter((h) => h.stable_id === stable.id && h.status !== "retired");
    if (mine.length >= stable.box_count) continue;
    const median = yardMedianMark(mine.filter((h) => h.status === "in_training"));
    const srng = rng.fork(`buy:${stable.id}`);
    for (const h of forSale) {
      if (taken.has(h.id) || h.stable_id === stable.id) continue;
      const price = h.value;
      if (stable.balance < price * MARKET.buyerBalanceFactor) continue;
      if (racingAge(h.dob, date) > MARKET.buyerMaxAge) continue;
      if (perceivedMark(h) < median - MARKET.buyerBelowMedianLb) continue;
      if (srng.next() >= MARKET.buyChance[kind]) continue;
      const current = w.horses.find((x) => x.id === h.id) ?? h;
      w = transfer(w, current, stable, price, date, flow, `${h.name}: private sale`);
      taken.add(h.id);
      sold++;
      break; // one a week per yard
    }
  }

  return { world: w, event: { type: "market", date, listed, sold, claimed: 0 } };
}

/**
 * After a claiming race: the AI yards may claim any runner at the claiming price, the
 * player's included. The claimant pays the price to the horse's yard; the player hears
 * when it is one of theirs. Deterministic from `rng`.
 */
export function claimAfterRace(
  world: World,
  race: Race,
  log: RaceLog,
  date: IsoDate,
  rng: Rng,
  flow: MoneyFlow = emptyFlow(),
): { world: World; claimed: number; messages: Message[] } {
  const price = race.conditions.claiming_price;
  if (race.race_type !== "claimer" || price === null || price <= 0) {
    return { world, claimed: 0, messages: [] };
  }
  const playerId = world.player_stable_id;
  const kinds = personalities(world);
  const stables = new Map(world.stables.map((s) => [s.id, s]));
  let w = world;
  let claimed = 0;
  const messages: Message[] = [];
  let msgNo = w.messages.length;
  const boxesUsed = new Map<string, number>();
  for (const h of w.horses) {
    if (h.stable_id && h.status !== "retired")
      boxesUsed.set(h.stable_id, (boxesUsed.get(h.stable_id) ?? 0) + 1);
  }
  // The player's own claims, lodged before the off (DESIGN.md §12 "Claimers and sellers").
  const ourClaims = new Set(
    (world.player?.race_orders ?? [])
      .filter((o) => o.race_id === race.id && o.kind === "claim")
      .map((o) => o.horse_id),
  );
  const money = `£${price.toLocaleString("en-GB")}`;
  const tell = (horseId: string, subject: string, body: string) => {
    if (playerId === null) return;
    messages.push({
      id: `msg_${String(++msgNo).padStart(6, "0")}`,
      stable_id: playerId,
      date,
      kind: "market",
      from_person: null,
      subject,
      body,
      race_id: race.id,
      horse_id: horseId,
      actions: [],
      read_at: null,
    });
  };
  for (const horseId of log.runners) {
    const horse = w.horses.find((h) => h.id === horseId);
    if (!horse || horse.stable_id === null) continue;
    const weClaim = ourClaims.has(horseId) && horse.stable_id !== playerId;
    // The AI's claimant: the first interested yard in id order, drawn exactly as before the
    // player could claim, so a race the player leaves alone comes out the same.
    let rival: Stable | null = null;
    if (horse.value >= price * MARKET.claimValueFactor) {
      const hrng = rng.fork(horseId);
      for (const stable of w.stables) {
        if (stable.id === horse.stable_id || stable.id === playerId) continue;
        if ((boxesUsed.get(stable.id) ?? 0) >= stable.box_count) continue;
        if (stable.balance < price * MARKET.claimBalanceFactor) continue;
        const kind = kinds.get(stable.id) ?? "balanced";
        if (hrng.next() >= MARKET.claimChance[kind]) continue;
        rival = stable;
        break;
      }
    }
    if (weClaim) {
      // Two claims for one horse go to a draw, as on the racecourse.
      const ourDraw = rival === null || rng.fork(`draw:${horseId}`).next() < 0.5;
      if (ourDraw) {
        const bought = buyForPlayer(w, horse, price, date, flow, `${horse.name}: claimed`);
        if (bought.ok) {
          w = bought.world;
          boxesUsed.set(horse.stable_id, Math.max(0, (boxesUsed.get(horse.stable_id) ?? 1) - 1));
          claimed++;
          tell(
            horse.id,
            `You claimed ${horse.name} for ${money}`,
            `${horse.name} is ours: claimed out of the race for ${money}${rival ? ", winning the draw against another claim" : ""}. Owned outright and in the assistant's hands from tomorrow.`,
          );
          continue;
        }
        tell(
          horse.id,
          `Your claim for ${horse.name} was void`,
          `The claim for ${horse.name} at ${money} could not stand: ${bought.reason}.${rival ? "" : " Nobody else claimed it."}`,
        );
        if (!rival) continue;
      } else {
        tell(
          horse.id,
          `${horse.name}: lost the draw`,
          `Another yard claimed ${horse.name} too and won the draw. ${rival?.name ?? "They"} have it for ${money}.`,
        );
      }
    }
    if (!rival) continue;
    const from = horse.stable_id;
    w = clearEntries(w, horse.id);
    w = transfer(w, horse, rival, price, date, flow, `${horse.name}: claimed`);
    boxesUsed.set(rival.id, (boxesUsed.get(rival.id) ?? 0) + 1);
    boxesUsed.set(from, Math.max(0, (boxesUsed.get(from) ?? 1) - 1));
    claimed++;
    if (from === playerId) {
      const buyer = stables.get(rival.id);
      tell(
        horse.id,
        `${horse.name} claimed for ${money}`,
        `${horse.name} was claimed out of the race by ${buyer?.name ?? "another yard"} for ${money}. The money is in the account; the box is empty.`,
      );
    }
  }
  return { world: w, claimed, messages };
}

/**
 * A horse changing hands after a race leaves its other entries: marked withdrawn with no
 * penalty (the horse is no longer the yard's to run), so nothing it was entered for waits on it.
 */
export function clearEntries(world: World, horseId: string): World {
  const done = new Set(
    world.races.filter((r) => r.status === "run" || r.status === "abandoned").map((r) => r.id),
  );
  return {
    ...world,
    entries: world.entries.map((e) =>
      e.horse_id === horseId && e.withdrawn_reason === null && !done.has(e.race_id)
        ? { ...e, withdrawn_reason: "withdrawn" }
        : e,
    ),
  };
}

/**
 * The player buys a horse at a race (a claim, or the seller's auction): a free box and the
 * bank's leave, then the horse is theirs outright. Its entries go, without the penalty.
 */
export function buyForPlayer(
  world: World,
  horse: Horse,
  price: number,
  date: IsoDate,
  flow: MoneyFlow,
  note: string,
): BuyResult {
  const playerId = world.player_stable_id;
  const buyer = world.stables.find((s) => s.id === playerId);
  if (!buyer) return { ok: false, reason: "no stable" };
  const inYard = world.horses.filter(
    (h) => h.stable_id === playerId && h.status !== "retired",
  ).length;
  if (inYard >= buyer.box_count) return { ok: false, reason: "no box was free" };
  if (buyer.balance - price < -buyer.overdraft_limit) {
    return { ok: false, reason: "the bank would not stand it" };
  }
  const w = transfer(clearEntries(world, horse.id), horse, buyer, price, date, flow, note);
  return {
    ok: true,
    world: {
      ...w,
      horses: w.horses.map((h) =>
        h.id === horse.id ? { ...h, state: { ...h.state, plan: undefined } } : h,
      ),
    },
  };
}

export interface TrainerRow {
  stable_id: string;
  name: string;
  runs: number;
  wins: number;
  places: number;
  prize: number;
  is_player: boolean;
}

export interface HorseRow {
  horse_id: string;
  name: string;
  stable_name: string;
  runs: number;
  wins: number;
  prize: number;
  is_player: boolean;
}

/** The season's horses by prize money won, gross (DESIGN.md §14 "Standings", 3 Dec 2026). */
export function horsesTable(world: World, season: string): HorseRow[] {
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const stables = new Map(world.stables.map((s) => [s.id, s.name]));
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const rules = new Map(world.jurisdictions.map((j) => [j.code, j.rules.prize_distribution]));
  const rows = new Map<string, HorseRow>();
  for (const run of world.runs) {
    if (run.date.slice(0, 4) !== season) continue;
    const race = races.get(run.race_id);
    const track = tracks.get(run.track_id);
    const horse = horses.get(run.horse_id);
    if (!race || !track || !horse) continue;
    const row = rows.get(run.horse_id) ?? {
      horse_id: run.horse_id,
      name: horse.name,
      stable_name: stables.get(horse.stable_id ?? "") ?? "—",
      runs: 0,
      wins: 0,
      prize: 0,
      is_player: horse.stable_id === world.player_stable_id,
    };
    row.runs++;
    if (run.position === 1) row.wins++;
    const share = rules.get(track.jurisdiction)?.[run.position - 1] ?? 0;
    row.prize += Math.round(race.prize_fund * share);
    rows.set(run.horse_id, row);
  }
  return [...rows.values()]
    .filter((r) => r.prize > 0)
    .sort((a, b) => b.prize - a.prize || b.wins - a.wins || a.name.localeCompare(b.name));
}

/** The trainers' championship for a season (calendar year): prize money won, gross, by yard. */
export function trainersTable(world: World, season: string): TrainerRow[] {
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const rules = new Map(world.jurisdictions.map((j) => [j.code, j.rules.prize_distribution]));
  const rows = new Map<string, TrainerRow>();
  for (const s of world.stables) {
    rows.set(s.id, {
      stable_id: s.id,
      name: s.name,
      runs: 0,
      wins: 0,
      places: 0,
      prize: 0,
      is_player: s.id === world.player_stable_id,
    });
  }
  for (const run of world.runs) {
    if (run.date.slice(0, 4) !== season) continue;
    const row = rows.get(run.stable_id);
    const race = races.get(run.race_id);
    const track = tracks.get(run.track_id);
    if (!row || !race || !track) continue;
    row.runs++;
    if (run.position === 1) row.wins++;
    else if (run.position <= 3) row.places++;
    const share = rules.get(track.jurisdiction)?.[run.position - 1] ?? 0;
    row.prize += Math.round(race.prize_fund * share);
  }
  return [...rows.values()].sort(
    (a, b) => b.prize - a.prize || b.wins - a.wins || a.name.localeCompare(b.name),
  );
}
