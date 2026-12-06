import { loadWfa } from "../content";
import type { MoneyEvent } from "../money/money";
import { emptyFlow, MONEY, type MoneyFlow, move } from "../money/money";
import type { Rng } from "../rng";
import type {
  Course,
  Entry,
  Fixture,
  Horse,
  IsoDate,
  Jockey,
  Jurisdiction,
  Race,
  RaceSetup,
  RunnerSetup,
  Track,
  World,
} from "../schema";
import { addDays, dayNumber } from "../time/date";
import type { DevelopmentEvent } from "../training/development";
import type { TrainingEvent } from "../training/regimes";
import type { TargetsEvent } from "../training/target";
import type { AbandonedEvent } from "./abandon";
import { eligibilityContext, isEligible } from "./eligibility";
import { shuffle, typicalFieldSize } from "./field";
import { forecastGoing } from "./going";
import type { MarksEvent } from "./handicapper";
import { unavailableOn } from "./jockeys";
import type { MarketEvent } from "./market";
import { FIT, perceivedMark, type RaceFit, raceFit, raceStandard } from "./placing";
import type { RacePendingEvent, RaceRunEvent } from "./results";
import { allotWeights, markFor } from "./weights";

/**
 * Entries and declarations (DESIGN.md §7), minimal. Pure functions from a
 * World to a new World; the day tick calls closeEntries and declareRunners,
 * the app calls enterHorse for the player.
 *
 * - enterHorse: eligibility, the entry window, the fee against the stable's
 *   balance. After an early close, pattern and Listed races take a
 *   supplementary entry at the steep fee until declarations close.
 * - closeEntries: AI stables enter horses the race suits, judged on their own
 *   perceived attributes, then the ballot removes the lowest rated when the
 *   field is over the safety limit (tiebreak: fewer runs out first).
 * - declareRunners: every remaining entry is declared, stalls are drawn,
 *   weights allotted from marks and conditions, jockeys booked (claimers for
 *   weak yards, the best jockeys for the best horses) and the official going
 *   announced.
 *
 * Race status: scheduled → entries_closed → declared. Ids are sequential, so
 * appending keeps the entries array in id order (the world ordering invariant).
 */

export type DayEvent =
  | {
      type: "entries_closed";
      race_id: string;
      date: IsoDate;
      entries: number;
      balloted_out: number;
    }
  | { type: "declared"; race_id: string; date: IsoDate; runners: number }
  | RaceRunEvent
  | RacePendingEvent
  | MoneyEvent
  | TrainingEvent
  | MarksEvent
  | DevelopmentEvent
  | MarketEvent
  | TargetsEvent
  | AbandonedEvent;

export type EnterResult = { ok: true; world: World; entry: Entry } | { ok: false; reason: string };

export const ENTRIES = {
  /** Entries open this many days before the race: ordinary races, and pattern races (DESIGN.md §7). */
  opensDaysBefore: 21,
  opensDaysBeforePattern: 42,
  /** A horse with an entry within this many days of a race is not entered in it by its AI stable. */
  busyWindowDays: 4,
  /** An AI stable enters at most this many horses in one race. */
  maxPerStableInRace: 2,
  /** Stables below this reputation book claimers for their weaker runners. */
  weakYardReputation: 40,
  /** Pattern and Listed races: the AI over-enters by this factor, and elimination takes the rest. */
  patternOverEntry: 1.25,
  /**
   * Below this many willing horses the stables stretch: a horse is tried over a trip
   * or on ground that only half suits it, and the standard window doubles. Weak
   * staying handicaps and fillies' Group 1s fill this way, as they do in life.
   */
  thinFieldBelow: 6,
  stretchedFit: 0.6,
  stretchedSurface: 0.2,
} as const;

export function entryFee(race: Race, rules: Jurisdiction["rules"], supplementary: boolean): number {
  const pct = supplementary
    ? rules.supplementary_entry_fee_pct_of_prize
    : rules.entry_fee_pct_of_prize;
  return Math.round(race.prize_fund * pct);
}

/** Entries in a race that have not been withdrawn or balloted out. */
export function activeEntries(world: World, raceId: string): Entry[] {
  return world.entries.filter((e) => e.race_id === raceId && e.withdrawn_reason === null);
}

function raceContext(world: World, race: Race) {
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  const track = world.tracks.find((t) => t.id === race.track_id);
  const course = track?.courses.find((c) => c.id === race.course_id);
  const jurisdiction =
    world.jurisdictions.find((j) => j.code === track?.jurisdiction) ?? world.jurisdictions[0];
  if (!fixture || !track || !course || !jurisdiction) return null;
  return { fixture, track, course, jurisdiction };
}

function nextEntryId(world: World): string {
  return `entry_${String(world.entries.length + 1).padStart(5, "0")}`;
}

/** The day a race starts taking entries (DESIGN.md §7). */
export function entriesOpenAt(race: Race, raceDate: IsoDate): IsoDate {
  return addDays(
    raceDate,
    -(race.pattern_level !== null ? ENTRIES.opensDaysBeforePattern : ENTRIES.opensDaysBefore),
  );
}

function isOpen(race: Race): boolean {
  return race.status === "scheduled" || race.status === "entries_open";
}

export type WithdrawResult = { ok: true; world: World } | { ok: false; reason: string };

/**
 * Take a runner out (DESIGN.md §7): allowed at any time until the race is
 * run, by the trainer's choice. The fee stays paid; the non-runner penalty
 * comes with the economy. A withdrawn entry leaves every list and count.
 */
export function withdrawEntry(world: World, entryId: string): WithdrawResult {
  const entry = world.entries.find((e) => e.id === entryId);
  if (!entry) return { ok: false, reason: "entry not found" };
  if (entry.withdrawn_reason !== null) return { ok: false, reason: "already withdrawn" };
  const race = world.races.find((r) => r.id === entry.race_id);
  if (!race) return { ok: false, reason: "race not found" };
  if (race.status === "run" || race.status === "abandoned") {
    return { ok: false, reason: "the race has been run" };
  }
  let w: World = {
    ...world,
    entries: world.entries.map((e) =>
      e.id === entryId ? { ...e, withdrawn_reason: "withdrawn" } : e,
    ),
  };
  // A declared runner taken out is a non-runner: the penalty of DESIGN.md §7.
  if (entry.declared) {
    const horse = world.horses.find((h) => h.id === entry.horse_id);
    w = move(
      w,
      {
        stable_id: entry.stable_id,
        date: world.current_date,
        category: "penalty",
        amount: -MONEY.lateWithdrawalPenalty,
        reference: entry.horse_id,
        note: `Late withdrawal: ${horse?.name ?? entry.horse_id}, ${race.name}`,
      },
      emptyFlow(),
    );
  }
  return { ok: true, world: w };
}

/** The player's (or anyone's) entry: checks, fee, new world. */
export function enterHorse(
  world: World,
  horseId: string,
  raceId: string,
  date: IsoDate = world.current_date,
): EnterResult {
  const race = world.races.find((r) => r.id === raceId);
  if (!race) return { ok: false, reason: "race not found" };
  const horse = world.horses.find((h) => h.id === horseId);
  if (!horse) return { ok: false, reason: "horse not found" };
  if (!horse.stable_id) return { ok: false, reason: "the horse is not with a stable" };
  const ctx = raceContext(world, race);
  if (!ctx) return { ok: false, reason: "race has no fixture" };
  const stable = world.stables.find((s) => s.id === horse.stable_id);
  if (!stable) return { ok: false, reason: "stable not found" };

  if (race.status === "declared" || race.status === "run" || race.status === "abandoned") {
    return { ok: false, reason: "declarations have closed" };
  }
  const opens = entriesOpenAt(race, ctx.fixture.date);
  if (date < opens) return { ok: false, reason: `entries open on ${opens}` };
  const closed = !isOpen(race) || date > race.entries_close_at;
  let supplementary = false;
  if (closed) {
    if (race.pattern_level !== null && date < race.decs_close_at) supplementary = true;
    else return { ok: false, reason: `entries closed on ${race.entries_close_at}` };
  }
  if (activeEntries(world, race.id).some((e) => e.horse_id === horse.id)) {
    return { ok: false, reason: "already entered" };
  }
  const eligibility = isEligible(horse, race, eligibilityContext(world, ctx.fixture.date));
  if (!eligibility.eligible) return { ok: false, reason: eligibility.reasons.join(", ") };

  const fee = entryFee(race, ctx.jurisdiction.rules, supplementary);
  if (stable.balance - fee < -stable.overdraft_limit) {
    return { ok: false, reason: `insufficient funds for the ${fee} fee` };
  }

  const entry: Entry = {
    id: nextEntryId(world),
    race_id: race.id,
    horse_id: horse.id,
    stable_id: stable.id,
    entered_at: date,
    declared: false,
    drawn: null,
    weight_lb: null,
    jockey_person: null,
    headgear: [...horse.headgear],
    instructions: null,
    effort: "normal",
    position: null,
    withdrawn_reason: null,
    supplementary,
    fee,
  };
  return {
    ok: true,
    entry,
    world: move(
      { ...world, entries: [...world.entries, entry] },
      {
        stable_id: stable.id,
        date,
        category: "entry_fee",
        amount: -fee,
        counterparty: horse.owner_id === stable.trainer_person ? null : horse.owner_id,
        reference: horse.id,
        note: `${supplementary ? "Supplementary entry" : "Entry"}: ${horse.name}, ${race.name}`,
      },
      emptyFlow(),
    ),
  };
}

/** Horse ids with an active entry in a race within the busy window of `date`. */
function busyHorses(world: World, date: IsoDate, raceDays: Map<string, number>): Set<string> {
  const busy = new Set<string>();
  const today = dayNumber(date);
  for (const e of world.entries) {
    if (e.withdrawn_reason !== null) continue;
    const raceDay = raceDays.get(e.race_id);
    if (raceDay !== undefined && Math.abs(raceDay - today) <= ENTRIES.busyWindowDays) {
      busy.add(e.horse_id);
    }
  }
  return busy;
}

/** Each race's day number (its fixture's date; the entry close when the fixture is missing). */
function fixtureDayByRace(world: World): Map<string, number> {
  const fixtures = new Map(world.fixtures.map((f) => [f.id, dayNumber(f.date)]));
  return new Map(
    world.races.map((r) => [r.id, fixtures.get(r.fixture_id) ?? dayNumber(r.entries_close_at)]),
  );
}

/**
 * The AI stables' entries for one race: eligible horses the race suits on the
 * stable's own perception, within the standard for pattern and conditions
 * races, sampled toward a realistic field with competence-scaled noise.
 */
function aiEntries(
  world: World,
  race: Race,
  ctx: { fixture: Fixture; track: Track; course: Course; jurisdiction: Jurisdiction },
  existing: readonly Entry[],
  rng: Rng,
  date: IsoDate,
): Entry[] {
  const playerId = world.player_stable_id;
  const busy = busyHorses(world, ctx.fixture.date, fixtureDayByRace(world));
  const entered = new Set(existing.map((e) => e.horse_id));
  const going = forecastGoing(ctx.track, ctx.fixture);

  // The standard is relative to the horses that could run: a three-year-old Group 1
  // is for the top one per cent of three-year-olds, not of the whole world.
  const ectx = eligibilityContext(world, ctx.fixture.date);
  const eligible = world.horses.filter(
    (h) => h.stable_id !== null && h.status === "in_training" && isEligible(h, race, ectx).eligible,
  );
  const standard = raceStandard(
    race,
    eligible.map(perceivedMark).sort((a, b) => a - b),
  );

  const available = eligible
    .filter((h) => h.stable_id !== playerId && !busy.has(h.id) && !entered.has(h.id))
    .map((h) => ({ horse: h, fit: raceFit(h, race, ctx.course, going, 126) }));
  const within = (fit: RaceFit, window: number) =>
    standard === null || fit.perceived_mark >= standard - window;
  // A good horse is not wasted on an ordinary race (3 Dec 2026: a Group 1 winner turned up
  // in a class 5 novice): handicaps are bounded by their band, pattern races by merit.
  const overqualified = (fit: RaceFit) =>
    race.pattern_level === null &&
    race.race_type !== "handicap" &&
    standard !== null &&
    fit.perceived_mark > standard + FIT.overqualifiedLb;
  let candidates = available.filter(
    ({ fit }) =>
      fit.suits &&
      fit.trip_gap_f <= FIT.maxTripGapF &&
      within(fit, FIT.standardWindowLb) &&
      !overqualified(fit),
  );
  if (candidates.length + existing.length < ENTRIES.thinFieldBelow) {
    const loose = ENTRIES.stretchedFit;
    candidates = available.filter(
      ({ fit }) =>
        fit.trip >= loose &&
        fit.trip_gap_f <= FIT.maxTripGapF + 1 &&
        fit.going >= loose &&
        fit.surface >= ENTRIES.stretchedSurface &&
        within(fit, 2 * FIT.standardWindowLb) &&
        !overqualified(fit),
    );
  }
  if (candidates.length === 0) return [];

  const isPattern = race.pattern_level !== null;
  const target = isPattern
    ? Math.round(
        typicalFieldSize(race, rng.fork("size"), ctx.fixture.date) * ENTRIES.patternOverEntry,
      )
    : typicalFieldSize(race, rng.fork("size"), ctx.fixture.date);
  const wanted = Math.max(0, target - existing.length);

  // Weighted sampling without replacement: better-suited horses are likelier, with
  // noise that shrinks as world competence rises. Never more than two per stable.
  const noise = 1 - world.difficulty.world_competence;
  const pool = candidates.map((c) => {
    // Closeness to the standard counts up to the window and no further, so the best horse
    // in a weak race is not the likeliest runner in it; the trip counts cubed.
    const closeness =
      standard === null
        ? 1
        : 1 +
          Math.min(
            FIT.standardWindowLb,
            Math.max(0, c.fit.perceived_mark - (standard - FIT.standardWindowLb)),
          ) /
            10;
    const weight =
      c.fit.trip ** 3 *
      c.fit.going *
      c.fit.surface *
      closeness *
      Math.exp(noise * rng.normal(0, 1));
    return { ...c, weight };
  });
  const perStable = new Map<string, number>();
  for (const e of existing) perStable.set(e.stable_id, (perStable.get(e.stable_id) ?? 0) + 1);
  const picked: Horse[] = [];
  while (picked.length < wanted && pool.length > 0) {
    let total = 0;
    for (const p of pool) total += p.weight;
    let r = rng.next() * total;
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i]?.weight ?? 0;
      if (r < 0) {
        idx = i;
        break;
      }
    }
    const [chosen] = pool.splice(idx, 1);
    if (!chosen) break;
    const stableId = chosen.horse.stable_id ?? "";
    if ((perStable.get(stableId) ?? 0) >= ENTRIES.maxPerStableInRace) continue;
    perStable.set(stableId, (perStable.get(stableId) ?? 0) + 1);
    picked.push(chosen.horse);
  }

  const fee = entryFee(race, ctx.jurisdiction.rules, false);
  let n = world.entries.length;
  return picked.map((h) => ({
    id: `entry_${String(++n).padStart(5, "0")}`,
    race_id: race.id,
    horse_id: h.id,
    stable_id: h.stable_id ?? "",
    entered_at: date,
    declared: false,
    drawn: null,
    weight_lb: null,
    jockey_person: null,
    headgear: [...h.headgear],
    instructions: null,
    effort: "normal",
    position: null,
    withdrawn_reason: null,
    supplementary: false,
    fee,
  }));
}

/**
 * Ballot order: the highest rated stay, then the most experienced. Returns the
 * entry ids that go out when the field is over `cap`.
 */
export function ballotOut(
  entries: readonly Entry[],
  horses: ReadonlyMap<string, Horse>,
  race: Race,
  cap: number,
): Set<string> {
  if (entries.length <= cap) return new Set();
  const ranked = [...entries].sort((a, b) => {
    const ha = horses.get(a.horse_id);
    const hb = horses.get(b.horse_id);
    const ma = (ha && markFor(ha, race)) ?? -1;
    const mb = (hb && markFor(hb, race)) ?? -1;
    if (ma !== mb) return mb - ma;
    const ra = ha?.state.handicap_marks.find((m) => m.code === race.code)?.runs_count ?? 0;
    const rb = hb?.state.handicap_marks.find((m) => m.code === race.code)?.runs_count ?? 0;
    if (ra !== rb) return rb - ra;
    return a.horse_id < b.horse_id ? -1 : 1;
  });
  return new Set(ranked.slice(cap).map((e) => e.id));
}

/** Close a race's entries: AI stables enter, the ballot runs, the status moves on. */
export function closeEntries(
  world: World,
  raceId: string,
  rng: Rng,
  date: IsoDate,
  flow: MoneyFlow = emptyFlow(),
): { world: World; event: DayEvent | null } {
  const race = world.races.find((r) => r.id === raceId);
  if (!race || !isOpen(race)) return { world, event: null };
  const ctx = raceContext(world, race);
  if (!ctx) return { world, event: null };

  const existing = activeEntries(world, race.id);
  const fresh = aiEntries(world, race, ctx, existing, rng.fork("ai"), date);
  const all = [...existing, ...fresh];
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const out = ballotOut(all, horses, race, ctx.jurisdiction.rules.max_field_size);

  // AI yards pay their fees as they enter; anyone balloted out gets the fee back.
  let w: World = world;
  const ownerOf = (e: Entry) => {
    const horse = horses.get(e.horse_id);
    const stable = w.stables.find((s) => s.id === e.stable_id);
    return horse && stable && horse.owner_id !== stable.trainer_person ? horse.owner_id : null;
  };
  for (const e of fresh) {
    w = move(
      w,
      {
        stable_id: e.stable_id,
        date,
        category: "entry_fee",
        amount: -e.fee,
        counterparty: ownerOf(e),
        reference: e.horse_id,
        note: `Entry: ${horses.get(e.horse_id)?.name ?? e.horse_id}, ${race.name}`,
      },
      flow,
    );
  }
  const withdraw = (e: Entry): Entry => {
    if (!out.has(e.id)) return e;
    w = move(
      w,
      {
        stable_id: e.stable_id,
        date,
        category: "entry_fee",
        amount: e.fee,
        counterparty: ownerOf(e),
        reference: e.horse_id,
        note: `Balloted out: ${horses.get(e.horse_id)?.name ?? e.horse_id}, ${race.name}; fee refunded`,
      },
      flow,
    );
    return { ...e, withdrawn_reason: "balloted out" };
  };
  const entries = [...w.entries.map(withdraw), ...fresh.map(withdraw)];
  const races = w.races.map((r) =>
    r.id === race.id ? { ...r, status: "entries_closed" as const } : r,
  );
  return {
    world: { ...w, entries, races },
    event: {
      type: "entries_closed",
      race_id: race.id,
      date,
      entries: all.length,
      balloted_out: out.size,
    },
  };
}

/**
 * Declarations: everyone still in runs. Jockeys are booked best-to-best with
 * noise; weak yards' lesser runners get claimers. Weights follow the booking
 * because claims come off. Stalls are drawn and the official going announced.
 */
export function declareRunners(
  world: World,
  raceId: string,
  rng: Rng,
  date: IsoDate,
): { world: World; event: DayEvent | null } {
  const race = world.races.find((r) => r.id === raceId);
  if (race?.status !== "entries_closed") return { world, event: null };
  const ctx = raceContext(world, race);
  if (!ctx) return { world, event: null };
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const stables = new Map(world.stables.map((s) => [s.id, s]));
  // A horse that is not in training (injured, retired) cannot be declared: it comes out with
  // the reason, the fee stays paid (4 Dec 2026, when an injured horse could still run).
  const active = activeEntries(world, race.id).filter((e) => horses.has(e.horse_id));
  const unfit = new Set(
    active.filter((e) => horses.get(e.horse_id)?.status !== "in_training").map((e) => e.id),
  );
  const entries = active.filter((e) => !unfit.has(e.id));

  const going = ctx.fixture.going ?? forecastGoing(ctx.track, ctx.fixture);
  const ranked = entries
    .map((e) => {
      const horse = horses.get(e.horse_id) as Horse;
      return { entry: e, horse, fit: raceFit(horse, race, ctx.course, going, 126) };
    })
    .sort((a, b) => b.fit.rating - a.fit.rating || (a.entry.id < b.entry.id ? -1 : 1));

  // Too few to race (4 Dec 2026, with the smaller fields): fewer than two runners and the
  // race is void, its entries out with the reason, the race abandoned, never left declared.
  if (ranked.length < 2) {
    const ids = new Set(active.map((e) => e.id));
    return {
      world: {
        ...world,
        entries: world.entries.map((e) =>
          ids.has(e.id) ? { ...e, withdrawn_reason: "race void: too few runners" } : e,
        ),
        races: world.races.map((r) =>
          r.id === race.id ? { ...r, status: "abandoned" as const } : r,
        ),
      },
      event: { type: "declared", race_id: race.id, date, runners: 0 },
    };
  }

  // Jockeys by reputation; a booking takes the jockey out of this race's pool.
  const jockeys = world.people
    .filter(
      (p): p is Jockey =>
        p.role === "jockey" &&
        (p.retired_on ?? null) === null &&
        !unavailableOn(p, ctx.fixture.date),
    )
    .sort((a, b) => b.reputation - a.reputation || (a.id < b.id ? -1 : 1));
  // One meeting a day (5 Dec 2026, when the top riders were booked in thirty races a day across
  // the country): a rider already declared at another meeting that day is not free here.
  const day = ctx.fixture.date;
  const fixtureOf = new Map(world.fixtures.map((f) => [f.id, f]));
  const elsewhere = new Set<string>();
  const raceFixture = new Map(world.races.map((r) => [r.id, r.fixture_id]));
  for (const e of world.entries) {
    // Our riders booked ahead count as taken that day too (DESIGN.md §7 "Booking a jockey").
    const taken = e.declared || e.stable_id === world.player_stable_id;
    if (!taken || e.withdrawn_reason !== null || !e.jockey_person) continue;
    const fixture = fixtureOf.get(raceFixture.get(e.race_id) ?? "");
    if (fixture && fixture.date === day && fixture.id !== ctx.fixture.id)
      elsewhere.add(e.jockey_person);
  }
  const free = jockeys.filter((j) => !elsewhere.has(j.id));
  const bookRng = rng.fork("jockeys");
  const booked = new Map<string, Jockey>();
  // Our runners keep the rider we booked (DESIGN.md §7 "Booking a jockey"): taken first.
  for (const { entry, horse } of ranked) {
    if (entry.stable_id !== world.player_stable_id || !entry.jockey_person) continue;
    const j = free.find((x) => x.id === entry.jockey_person);
    if (!j) continue;
    booked.set(horse.id, j);
    free.splice(free.indexOf(j), 1);
  }
  // The AI yards' first-call riders are booked first for their runners (DESIGN.md §7).
  for (const { entry, horse } of ranked) {
    if (booked.has(horse.id) || entry.stable_id === world.player_stable_id) continue;
    const j = free.find((x) =>
      (x.retainers ?? []).some(
        (r) =>
          r.stable_id === entry.stable_id && r.call === "first" && r.from <= day && r.ends >= day,
      ),
    );
    if (!j) continue;
    booked.set(horse.id, j);
    free.splice(free.indexOf(j), 1);
  }
  ranked.forEach(({ entry, horse }, rank) => {
    if (booked.has(horse.id)) return;
    const stable = stables.get(entry.stable_id);
    const weak =
      (stable?.reputation ?? 50) < ENTRIES.weakYardReputation && rank >= ranked.length / 2;
    const claimers = free.filter((j) => j.attributes.claim > 0);
    const pool = weak && claimers.length > 0 ? claimers : free;
    if (pool.length === 0) return;
    // Mostly the best available, sometimes a little further down the list.
    const idx = Math.min(pool.length - 1, Math.floor(bookRng.next() ** 2 * 4));
    const jockey = pool[idx] as Jockey;
    free.splice(free.indexOf(jockey), 1);
    booked.set(horse.id, jockey);
  });

  const weights = allotWeights(
    race,
    ctx.fixture.date,
    ranked.map(({ horse }) => ({ horse, claim: booked.get(horse.id)?.attributes.claim ?? 0 })),
    loadWfa(),
  );
  const draws = shuffle(
    ranked.map((_, i) => i + 1),
    rng.fork("draw"),
  );
  const declared = new Map<string, Entry>();
  ranked.forEach(({ entry, horse }, i) => {
    declared.set(entry.id, {
      ...entry,
      declared: true,
      drawn: draws[i] ?? i + 1,
      weight_lb: weights[i] ?? null,
      jockey_person: booked.get(horse.id)?.id ?? null,
      headgear: [...horse.headgear],
      // The trainer's usual instructions, where none were given for this race (DESIGN.md §7).
      ...(entry.stable_id === world.player_stable_id &&
      horse.state.usual &&
      entry.instructions === null &&
      !entry.more
        ? {
            instructions: horse.state.usual.instructions,
            effort: horse.state.usual.effort,
            position: horse.state.usual.position,
            ...(horse.state.usual.more ? { more: horse.state.usual.more } : {}),
          }
        : {}),
    });
  });

  return {
    world: {
      ...world,
      entries: world.entries.map(
        (e) =>
          declared.get(e.id) ??
          (unfit.has(e.id)
            ? {
                ...e,
                withdrawn_reason:
                  horses.get(e.horse_id)?.status === "injured" ? "injured" : "not in training",
              }
            : e),
      ),
      races: world.races.map((r) => (r.id === race.id ? { ...r, status: "declared" as const } : r)),
      fixtures: world.fixtures.map((f) =>
        f.id === ctx.fixture.id && f.going === null ? { ...f, going } : f,
      ),
    },
    event: { type: "declared", race_id: race.id, date, runners: ranked.length },
  };
}

/**
 * The engine's input from a declared race: runners in weight order with their
 * draw, weight, booked jockey, style, instructions and headgear. Null until
 * declared or with fewer than two runners.
 */
export function setupFromEntries(world: World, race: Race): RaceSetup | null {
  if (race.status !== "declared" && race.status !== "run") return null;
  const ctx = raceContext(world, race);
  if (!ctx) return null;
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  const declared = activeEntries(world, race.id)
    .filter((e) => e.declared && e.drawn !== null && e.weight_lb !== null)
    .map((e) => ({ entry: e, horse: horses.get(e.horse_id) }))
    .filter((x): x is { entry: Entry; horse: Horse } => x.horse !== undefined)
    .sort(
      (a, b) =>
        (b.entry.weight_lb ?? 0) - (a.entry.weight_lb ?? 0) || (a.horse.id < b.horse.id ? -1 : 1),
    );
  if (declared.length < 2) return null;
  // Who has ridden each runner before (DESIGN.md §7 "Same jockey, same horse").
  const inRace = new Set(declared.map((d) => d.horse.id));
  const ridden = new Map<string, number>();
  for (const r of world.runs) {
    if (!inRace.has(r.horse_id)) continue;
    const key = `${r.horse_id}/${r.jockey_person}`;
    ridden.set(key, (ridden.get(key) ?? 0) + 1);
  }
  const runners: RunnerSetup[] = [];
  for (const [i, { entry, horse }] of declared.entries()) {
    const jockey = entry.jockey_person ? people.get(entry.jockey_person) : undefined;
    if (jockey?.role !== "jockey") return null;
    runners.push({
      horse_id: horse.id,
      number: i + 1,
      true_attributes: horse.true_attributes,
      state: horse.state,
      weight_lb: entry.weight_lb ?? 126,
      draw: entry.drawn ?? i + 1,
      jockey_id: jockey.id,
      jockey: jockey.attributes,
      running_style: horse.running_style,
      instructions: entry.instructions,
      effort: entry.effort,
      position: entry.position,
      headgear: entry.headgear,
      ...(entry.more ? { more: entry.more } : {}),
      // A rider retained by the yard knows every horse in it (DESIGN.md §7).
      ...((ridden.get(`${horse.id}/${jockey.id}`) ?? 0) > 0 ||
      (jockey.retainers ?? []).some((r) => r.stable_id === entry.stable_id)
        ? { knows_horse: Math.max(1, ridden.get(`${horse.id}/${jockey.id}`) ?? 0) }
        : {}),
    });
  }
  return {
    race,
    course: ctx.course,
    going: ctx.fixture.going ?? forecastGoing(ctx.track, ctx.fixture),
    runners,
  };
}
