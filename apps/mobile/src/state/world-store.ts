import {
  applyTier,
  archivedRaceIds,
  type BidRound,
  bidOnLot,
  type Call,
  chooseFirstOwner,
  createRng,
  cropOf,
  type DayEvent,
  dayOne,
  emptyFlow,
  type FirstOwnerOption,
  finishSales,
  type GallopPace,
  gallopLots,
  generateWorld,
  type InjuryDecision,
  type InstructionPatch,
  isGameOver,
  type JobAnswer,
  type LotResult,
  lotInRing,
  lotsInRing,
  makeCrop,
  markMessageRead,
  type Orders,
  type PlanMode,
  type RaceLog,
  type RaceOrder,
  type Regime,
  type Region,
  registerPlayer,
  reviewOf,
  reviewToday,
  type SaleBrief,
  type SaleCatalogue,
  type SaleKind,
  SCHEMA_VERSION,
  type SilksSpec,
  seasonReview,
  settleLot,
  acceptAim as simAcceptAim,
  acceptCounter as simAcceptCounter,
  acceptRetainerCounter as simAcceptRetainerCounter,
  acceptStaffCounter as simAcceptStaffCounter,
  acceptYearAhead as simAcceptYearAhead,
  answerPoach as simAnswerPoach,
  answerRenewal as simAnswerRenewal,
  answerRetirement as simAnswerRetirement,
  approachAssistant as simApproachAssistant,
  askJockey as simAskJockey,
  askQuestion as simAskQuestion,
  bidInRing as simBidInRing,
  buyHorse as simBuyHorse,
  closeVacancy as simCloseVacancy,
  decideInjury as simDecideInjury,
  enterHorse as simEnterHorse,
  fireAssistant as simFireAssistant,
  follow as simFollow,
  inspectLot as simInspectLot,
  listForSale as simListForSale,
  lodgeOrder as simLodgeOrder,
  makeOffer as simMakeOffer,
  markAllRead as simMarkAllRead,
  nameHorse as simNameHorse,
  offerJob as simOfferJob,
  offerRetainer as simOfferRetainer,
  openVacancy as simOpenVacancy,
  rejectStaffCounter as simRejectStaffCounter,
  releaseRetainer as simReleaseRetainer,
  retireHorse as simRetireHorse,
  setFee as simSetFee,
  setInstructions as simSetInstructions,
  setPlanMode as simSetPlanMode,
  setRegime as simSetRegime,
  setSaleBrief as simSetSaleBrief,
  setTarget as simSetTarget,
  setTrainingPolicy as simSetTrainingPolicy,
  setUsualOrders as simSetUsualOrders,
  startRace as simStartRace,
  toggleFollowJockey as simToggleFollowJockey,
  toggleShortlist as simToggleShortlist,
  turnOutForWinter as simTurnOutForWinter,
  unfollow as simUnfollow,
  watchGallop as simWatchGallop,
  withdrawEntry as simWithdrawEntry,
  withdrawListing as simWithdrawListing,
  withdrawOrder as simWithdrawOrder,
  startingOwners,
  startingSales,
  startPlayerStable,
  type TrainingPolicy,
  tickDay,
  type World,
} from "@stable/sim";
import { AppState } from "react-native";
import { create } from "zustand";
import {
  deleteAllCareers as dbDeleteAllCareers,
  deleteCareer as dbDeleteCareer,
  insertCareer,
  listCareers,
  readCareer,
  saveCareer,
  savedRaceLogIds,
} from "../db/careers";
import {
  type CareerRow,
  careerSummary,
  deserialiseWorld,
  newCareerId,
  serialiseWorld,
} from "../lib/saves";
import { takenSilks } from "../lib/silks-picker";

/**
 * The world in memory and the career it belongs to. One World, the player's
 * stable, the day tick, and the autosave that keeps the career table current
 * (DESIGN.md §15 "Local saves").
 *
 * Generation and loading are synchronous CPU work on the JS thread; both are
 * deferred by a frame so the loading state can paint first. Saves run after
 * every change to the world, coalesced to one write a second, at once when the
 * app goes to the background, and never while a tick is running.
 */

export type WorldStatus = "idle" | "loading" | "starting" | "ready";

/** Why a career could not be opened; the Careers screen offers a new one. */
export interface OpenError {
  careerId: string;
  reason: "version" | "parse" | "missing";
  detail: string;
}

export interface LastSave {
  /** Real-time ISO timestamp of the write. */
  at: string;
  /** Milliseconds for serialising plus the SQLite write. */
  ms: number;
  bytes: number;
  logs: number;
}

/** The built world waiting for the start choice (DESIGN.md §14 "How you start"). */
export interface StartState {
  world: World;
  sale: SaleCatalogue;
  owners: FirstOwnerOption[];
  /** The sale's intro has been read (the first screen of the sale, before the catalogue). */
  introSeen?: boolean;
}

export interface WorldState {
  /** idle: no career open; loading: generating or opening; starting: How you start. */
  status: WorldStatus;
  world: World | null;
  careerId: string | null;
  seed: string;
  playerStableId: string | null;
  /** Milliseconds generateWorld took on this device, for the last new career. */
  generationMs: number | null;
  /** Milliseconds the last open took: read, parse, validate. */
  loadMs: number | null;
  lastSave: LastSave | null;
  saveError: string | null;
  /** The saved careers, newest first, once listed. */
  careers: CareerRow[] | null;
  careersError: string | null;
  openError: OpenError | null;
  /** The world built ahead for the seed on Who you are, so Start has nothing left to wait for. */
  draft: { seed: string; world: World } | null;
  /** Every owner's silks in the draft world, for "X already races in these". */
  draftTakenSilks: Map<string, string> | null;
  prepareDraft: (seed: string) => void;
  /** What Who you are last sent, so Back from How you start keeps the fields. */
  lastRegistration: NewCareerInput | null;
  start: StartState | null;
  refreshCareers: () => Promise<void>;
  /** Build the world (or take the draft), register the player and go to How you start. Nothing is saved yet. */
  newCareer: (input: NewCareerInput) => Promise<void>;
  /** Back from How you start: drop the built world. */
  abandonStart: () => void;
  /** Take the first owner: their horses join the yard, the career is saved and opened. */
  takeFirstOwner: (option: FirstOwnerOption) => Promise<void>;
  /**
   * The sealed round for the lot in the ring: the player's bid, or null to let
   * him go. The catalogue moves on; the round is returned for the lot screen.
   */
  resolveLot: (bid: number | null) => BidRound | null;
  /** Into the catalogue from the sale's intro. */
  saleIntroSeen: () => void;
  /** Leave the sale: bought horses join the yard, the career is saved and opened. */
  leaveSale: () => Promise<void>;
  openCareer: (id: string) => Promise<void>;
  /** Flush the save and return to the Careers screen. */
  closeCareer: () => Promise<void>;
  deleteCareer: (id: string) => Promise<void>;
  /** Close any open career without saving it, then delete every save (the dev screen). */
  deleteAllCareers: () => Promise<void>;
  /** Dev: one unnamed yearling of the coming crop, ours, in the yard now (to try naming). */
  devAddYearling: () => string | null;
  /** Dev: this year's crop and sale catalogue now, instead of on 1 September. */
  devMakeCrop: () => number;
  /** The gallop just watched (DESIGN.md §6, 5 Dec 2026): its log for the view; never saved. */
  gallop: {
    log: RaceLog;
    trip: number;
    pace: GallopPace;
    report: string;
    /** Each runner's lane, by runner index. */
    lanes: string[];
  } | null;
  /** Watch one of this morning's lots up the gallop; false when it did not go or was watched. */
  watchGallop: (lotId: string) => boolean;
  /** Dev: this year's season review now, as if the turf had just ended; returns the year. */
  devSeasonReview: () => number | null;
  clearOpenError: () => void;
  /** Write now, outside the debounce (the dev screen's measurement). */
  saveNow: () => Promise<void>;
  /** The game-over screen has been seen this session; the save is read-only. */
  gameOverSeen: boolean;
  acknowledgeGameOver: () => void;
  /**
   * The dev screen opened from the front door. With no career open the navigator is not
   * mounted, so the gate shows the dev screen itself while this is set.
   */
  devOpen: boolean;
  setDevOpen: (open: boolean) => void;
  /**
   * The last tick's date and events, for the overlay's log; after a skip, how many days ran
   * and why it stopped early, if it did.
   */
  lastTick: {
    date: string;
    events: DayEvent[];
    skipped?: number;
    stoppedFor?: string | null;
  } | null;
  /** A skip under way: days done of the days asked for (DESIGN.md §14 "Continue"). */
  skip: { done: number; total: number } | null;
  /** The day tick overlay is up. */
  tickOpen: boolean;
  /** The tick is running (the overlay shows before the work starts). */
  ticking: boolean;
  /** The last tick threw; shown in the overlay instead of freezing. */
  tickError: string | null;
  /**
   * Continue: the day tick. Advances current_date by one day, runs the entries that
   * close, the declarations that fall due, training and every race on the day's
   * card except the player's, and writes the results back (sim tick/day.ts).
   */
  advanceDay: () => void;
  /** Run up to `days` days, one at a time, stopping early on a day one of ours runs or the vet needs a decision. */
  skipDays: (days: number) => void;
  /** Stop a skip after the day in hand. */
  stopSkip: () => void;
  closeTick: () => void;
  /** Enter one of the player's horses in a race; the sim checks eligibility and the fee. */
  enterHorse: (horseId: string, raceId: string) => { ok: true } | { ok: false; reason: string };
  /** Tactics, effort and position on one of our entries. */
  setInstructions: (entryId: string, patch: InstructionPatch) => void;
  /** Retainers (DESIGN.md §7): one round, answered at once; take a counter; release one. */
  offerRetainer: (
    jockeyId: string,
    call: Call,
    fee: number,
  ) =>
    | { kind: "accepted" }
    | { kind: "counter"; fee: number; reason: string }
    | { kind: "declined"; reason: string };
  acceptRetainerCounter: (jockeyId: string, call: Call) => void;
  releaseRetainer: (jockeyId: string) => void;
  /** Follow a jockey, or stop (DESIGN.md §9). */
  toggleFollowJockey: (jockeyId: string) => void;
  /** Staff (DESIGN.md §9 "The staff page, hiring…"; brief 6.8 part B). */
  openVacancy: (wage: number) => void;
  closeVacancy: () => void;
  askQuestion: (personId: string, key: string) => void;
  offerJob: (personId: string, wage: number, years: number) => JobAnswer | null;
  acceptStaffCounter: (personId: string) => void;
  rejectStaffCounter: (personId: string) => void;
  approachAssistant: (personId: string) => void;
  fireAssistant: () => void;
  answerPoach: (answer: "match" | "let_go") => void;
  answerRenewal: (answer: "renew" | "let_go") => void;
  /** List one of ours for sale with a reserve, or take it down (DESIGN.md §12 "Selling one of ours"). */
  listForSale: (horseId: string, reserve: number) => { ok: true } | { ok: false; reason: string };
  withdrawListing: (horseId: string) => void;
  /** Ask a jockey for one of our entries; the agent answers overnight (DESIGN.md §7). */
  askJockey: (entryId: string, jockeyId: string) => void;
  /** A horse's usual instructions, applied at declaration (DESIGN.md §7); null clears them. */
  setUsualOrders: (horseId: string, orders: Orders | null) => void;
  /** Take one of our runners out, any time before the off. */
  withdraw: (entryId: string) => { ok: true } | { ok: false; reason: string };
  /** The stand-in's retirement advice answered: Retire, or Keep going (DESIGN.md §11). */
  answerRetirement: (messageId: string, decision: "retire" | "keep") => void;
  /** Retire one of ours from its page (DESIGN.md §11). */
  retireOurs: (horseId: string) => void;
  /** Star a lot in the October sale's catalogue, or take the star off. */
  toggleShortlist: (horseId: string) => void;
  /** The brief for the sales (DESIGN.md §11, part 2), at either sale. */
  setSaleBrief: (brief: SaleBrief | null) => void;
  /** Go and see a lot (DESIGN.md §11, part 3), at either sale. */
  inspectLot: (
    horseId: string,
    lotIds: readonly string[],
    kind: SaleKind,
  ) => { ok: true } | { ok: false; reason: string };
  /** Our sealed bid for a lot in the ring, or null to let it go (DESIGN.md §11). */
  bidInRing: (
    horseId: string,
    bid: number | null,
  ) => { ok: true; result: LotResult } | { ok: false; reason: string };
  /** Give one of our unnamed horses its name (DESIGN.md §11 "Naming"). */
  nameHorse: (horseId: string, name: string) => { ok: true } | { ok: false; reason: string };
  /** Buy a horse from the private sales at its asking price (DESIGN.md §12). */
  buyHorse: (horseId: string) => { ok: true } | { ok: false; reason: string };
  /** The training fee per horse per day, within the band the yard's reputation allows. */
  setFee: (fee: number) => void;
  /** Start a pending race now: the same result the tick would have produced. */
  startRace: (raceId: string) => { ok: boolean };
  /** Opening a message marks it read. */
  markRead: (messageId: string) => void;
  /** Every unread message read, from the inbox's button. */
  markAllRead: () => void;
  /** The training regime for one of our horses. */
  setRegime: (horseId: string, regime: Regime) => void;
  /** Hand a horse to the assistant trainer, or take it into the trainer's hands. */
  setPlanMode: (horseId: string, mode: PlanMode) => void;
  /** The assistant's standing rules for the yard. */
  setTrainingPolicy: (policy: TrainingPolicy) => void;
  /** Aim a horse at a race, or clear its target with null (DESIGN.md §6). */
  setTarget: (horseId: string, raceId: string | null) => void;
  /** The vet's options on an injury message: rest, treat or retire. */
  decideInjury: (messageId: string, decision: InjuryDecision) => void;
  /** Offer for a horse in another yard; the owner answers in the morning (DESIGN.md §12). */
  makeOffer: (horseId: string, amount: number) => { ok: true } | { ok: false; reason: string };
  /** Take a counter offer from its message. */
  acceptCounter: (messageId: string) => { ok: true } | { ok: false; reason: string };
  /** Claim a runner, bid for a seller's winner, or let ours go (DESIGN.md §12; 6 Dec 2026). */
  lodgeOrder: (
    raceId: string,
    horseId: string,
    kind: RaceOrder["kind"],
    limit?: number | null,
  ) => { ok: true } | { ok: false; reason: string };
  withdrawOrder: (raceId: string, horseId: string) => void;
  /** Take the assistant's suggested target from a message (DESIGN.md §6 "After a race"). */
  acceptAim: (messageId: string) => void;
  /** The winter plans' Turn them out (7 Dec 2026). */
  turnOutForWinter: (messageId: string) => void;
  /** The year ahead's Aim (one horse) or Aim them all (no horse) (7 Dec 2026). */
  acceptYearAhead: (messageId: string, horseId?: string) => void;
  /** Follow a horse with a note (DESIGN.md §12), or stop following it. */
  follow: (horseId: string, note: string, reason: string | null) => void;
  unfollow: (horseId: string) => void;
}

export interface NewCareerInput {
  name: string;
  stable_name: string;
  region: Region;
  silks: SilksSpec;
  seed: string;
}

/** One write a second at most. */
const SAVE_DEBOUNCE_MS = 1000;
/** The build overlay's lines need this long to read, whatever the phone's speed. */
const BUILD_THEATRE_MS = 1600;

/** The whole generated world for a seed, with the player's two-horse yard chosen. */
function buildWorld(seed: string): World {
  return startPlayerStable(generateWorld(seed));
}

let draftWanted: string | null = null;

/** The sale and the three owners for a built world, from the seed. */
function startFor(world: World): StartState {
  const rng = createRng(`${world.seed}/start`);
  return {
    world,
    sale: startingSales(world, rng.fork("sale")),
    owners: startingOwners(world, rng.fork("owners")),
  };
}

/** Let the loading state paint before synchronous work. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 16));
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// Autosave bookkeeping, outside React: the race ids whose logs the open career
// already has on disk, the pending timer, and whether a write is in flight.
const persistedLogs = new Set<string>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saving: Promise<void> | null = null;
let dirtyWhileSaving = false;

/** Set by Stop during a skip; read between days. */
let skipStopRequested = false;

/**
 * Why a skip must stop after this day, or null to carry on (DESIGN.md §14 "Continue"): one of
 * ours runs today (the pre-race screen is the way in), or the vet has asked for a decision.
 */
function skipStopReason(after: World, events: readonly DayEvent[], before: World): string | null {
  const pending = events.find((e) => e.type === "race_pending");
  if (pending && pending.type === "race_pending") {
    const names = pending.our_horse_ids
      .map((id) => after.horses.find((h) => h.id === id)?.name)
      .filter((n): n is string => !!n);
    return `${names.join(" and ") || "one of ours"} runs today`;
  }
  const seen = new Set(before.messages.map((m) => m.id));
  // The turf season's review is in (DESIGN.md §14).
  if (reviewToday(after)) return "the season review is in";
  // The October sale: our starred lots are in the ring today (DESIGN.md §11).
  const ring = lotsInRing(after);
  if (ring.length > 0) {
    return `${ring.length} of your starred ${ring.length === 1 ? "lot is" : "lots are"} in the ring`;
  }
  const decision = after.messages.find(
    (m) => !seen.has(m.id) && m.kind === "injury" && m.actions.length > 0,
  );
  if (decision) {
    const horse = after.horses.find((h) => h.id === decision.horse_id);
    return `the vet needs a decision on ${horse?.name ?? "a horse"}`;
  }
  return null;
}

export const useWorldStore = create<WorldState>((set, get) => {
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void flushSave();
    }, SAVE_DEBOUNCE_MS);
  };

  /** Write the open career now. Waits for a write in flight, never saves mid-tick. */
  const flushSave = async (): Promise<void> => {
    if (saving) {
      dirtyWhileSaving = true;
      return saving;
    }
    const { world, careerId, ticking, status } = get();
    if (!world || !careerId || status !== "ready") return;
    if (ticking) {
      scheduleSave();
      return;
    }
    saving = (async () => {
      const t0 = performance.now();
      try {
        const blob = serialiseWorld(world);
        const logs = world.race_logs.filter((l) => !persistedLogs.has(l.id));
        const at = new Date().toISOString();
        // Logs of races before last year are archived (DESIGN.md §4): only the stored ones go.
        const archived = [...archivedRaceIds(world)].filter((id) => persistedLogs.has(id));
        await saveCareer(careerId, careerSummary(world), blob, logs, at, archived);
        for (const id of archived) persistedLogs.delete(id);
        for (const l of logs) persistedLogs.add(l.id);
        const ms = Math.round(performance.now() - t0);
        console.log(
          `[save] ${careerId}: ${Math.round(blob.length / 1024)} KB, ${logs.length} new logs in ${ms} ms`,
        );
        set({ lastSave: { at, ms, bytes: blob.length, logs: logs.length }, saveError: null });
      } catch (e) {
        console.error(`[save] failed: ${errorText(e)}`);
        set({ saveError: errorText(e) });
      }
    })();
    try {
      await saving;
    } finally {
      saving = null;
      if (dirtyWhileSaving) {
        dirtyWhileSaving = false;
        scheduleSave();
      }
    }
  };

  /**
   * The start is chosen: the career is saved the moment it exists, then opened.
   * The row's name is the stable's; the seed is the world's.
   */
  const commitNewCareer = async (world: World): Promise<void> => {
    set({ status: "loading" });
    await nextFrame();
    try {
      const id = newCareerId(Date.now(), Math.random());
      const at = new Date().toISOString();
      const summary = careerSummary(world);
      const row: CareerRow = {
        id,
        seed: world.seed,
        schema_version: SCHEMA_VERSION,
        created_at: at,
        updated_at: at,
        ...summary,
      };
      const t1 = performance.now();
      const blob = serialiseWorld(world);
      await insertCareer(row, blob);
      const ms = Math.round(performance.now() - t1);
      persistedLogs.clear();
      console.log(`[world] career ${id} saved (${Math.round(blob.length / 1024)} KB) in ${ms} ms`);
      set({
        status: "ready",
        start: null,
        gameOverSeen: false,
        world,
        careerId: id,
        seed: world.seed,
        playerStableId: world.player_stable_id,
        lastSave: { at, ms, bytes: blob.length, logs: 0 },
        saveError: null,
        lastTick: null,
        tickOpen: false,
      });
    } catch (e) {
      console.error(`[world] saving the new career failed: ${errorText(e)}`);
      set({
        status: "idle",
        start: null,
        openError: { careerId: "", reason: "parse", detail: errorText(e) },
      });
    }
  };

  /** Every change to the world is a change to the save. */
  const commit = (world: World) => {
    set({ world });
    scheduleSave();
  };

  // The app going to the background is the usual way a game ends: write at once.
  AppState.addEventListener("change", (state) => {
    if (state !== "active") {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      void flushSave();
    }
  });

  return {
    status: "idle",
    world: null,
    careerId: null,
    seed: "",
    playerStableId: null,
    generationMs: null,
    loadMs: null,
    lastSave: null,
    saveError: null,
    careers: null,
    careersError: null,
    openError: null,
    draft: null,
    draftTakenSilks: null,
    lastRegistration: null,
    start: null,
    gameOverSeen: false,
    acknowledgeGameOver: () => set({ gameOverSeen: true }),
    devOpen: false,
    setDevOpen: (open: boolean) => set({ devOpen: open }),
    lastTick: null,
    skip: null,
    tickOpen: false,
    ticking: false,
    tickError: null,

    prepareDraft: (seed) => {
      const trimmed = seed.trim();
      if (!trimmed || get().draft?.seed === trimmed || draftWanted === trimmed) return;
      draftWanted = trimmed;
      setTimeout(() => {
        if (draftWanted !== trimmed || get().status === "loading") return;
        try {
          const t0 = performance.now();
          const world = buildWorld(trimmed);
          console.log(
            `[world] draft "${trimmed}" built in ${Math.round(performance.now() - t0)} ms`,
          );
          if (draftWanted === trimmed) {
            set({ draft: { seed: trimmed, world }, draftTakenSilks: takenSilks(world) });
          }
        } catch (e) {
          console.error(`[world] draft failed: ${errorText(e)}`);
        }
      }, 16);
    },

    refreshCareers: async () => {
      try {
        set({ careers: await listCareers(), careersError: null });
      } catch (e) {
        console.error(`[saves] list failed: ${errorText(e)}`);
        set({ careersError: errorText(e) });
      }
    },

    newCareer: async ({ name, stable_name, region, silks, seed }) => {
      const trimmed = seed.trim();
      if (!trimmed || get().status === "loading") return;
      set({
        status: "loading",
        openError: null,
        world: null,
        careerId: null,
        lastRegistration: { name, stable_name, region, silks, seed: trimmed },
      });
      const started = performance.now();
      await nextFrame();
      try {
        const t0 = performance.now();
        const draft = get().draft;
        // Two horses in twelve boxes; the sim reads player_stable_id from here on.
        const base = draft?.seed === trimmed ? draft.world : buildWorld(trimmed);
        const world = registerPlayer(base, { name, stable_name, region, silks });
        const start = startFor(world);
        const generationMs = Math.round(performance.now() - t0);
        console.log(
          `[world] built seed "${trimmed}" in ${generationMs} ms; waiting on the start choice`,
        );
        const elapsed = performance.now() - started;
        if (elapsed < BUILD_THEATRE_MS) {
          await new Promise((r) => setTimeout(r, BUILD_THEATRE_MS - elapsed));
        }
        draftWanted = null;
        set({
          draft: null,
          draftTakenSilks: null,
          status: "starting",
          start,
          seed: trimmed,
          generationMs,
          loadMs: null,
        });
      } catch (e) {
        console.error(`[world] new career failed: ${errorText(e)}`);
        set({
          status: "idle",
          openError: { careerId: "", reason: "parse", detail: errorText(e) },
        });
      }
    },

    abandonStart: () => {
      if (get().status !== "starting") return;
      set({ status: "idle", start: null });
    },

    takeFirstOwner: async (option) => {
      const { start } = get();
      if (!start || get().status !== "starting") return;
      await commitNewCareer(dayOne(chooseFirstOwner(start.world, option), option.origin));
    },

    resolveLot: (bid) => {
      const { start } = get();
      if (!start || get().status !== "starting") return null;
      const lot = lotInRing(start.sale);
      if (!lot) return null;
      // One rng per lot from the seed, so the room bids the same whatever the player does.
      const round = bidOnLot(
        lot,
        bid,
        start.world,
        createRng(`${start.world.seed}/sale:${lot.number}`),
      );
      set({ start: { ...start, sale: settleLot(start.sale, round) } });
      return round;
    },

    saleIntroSeen: () => {
      const { start } = get();
      if (start) set({ start: { ...start, introSeen: true } });
    },

    leaveSale: async () => {
      const { start } = get();
      if (!start || get().status !== "starting") return;
      await commitNewCareer(dayOne(finishSales(start.world, start.sale)));
    },

    openCareer: async (id) => {
      if (get().status === "loading") return;
      set({ status: "loading", openError: null, world: null, careerId: null });
      await nextFrame();
      const t0 = performance.now();
      try {
        const found = await readCareer(id);
        if (!found) {
          set({ status: "idle", openError: { careerId: id, reason: "missing", detail: "" } });
          return;
        }
        const outcome = deserialiseWorld(found.blob, found.row.schema_version);
        if (!outcome.ok) {
          console.warn(`[saves] cannot open ${id}: ${outcome.reason}: ${outcome.detail}`);
          set({
            status: "idle",
            openError: { careerId: id, reason: outcome.reason, detail: outcome.detail },
          });
          return;
        }
        const ids = await savedRaceLogIds(id);
        persistedLogs.clear();
        for (const raceId of ids) persistedLogs.add(raceId);
        const loadMs = Math.round(performance.now() - t0);
        console.log(
          `[saves] opened ${id} (${Math.round(found.blob.length / 1024)} KB, ${ids.size} logs) in ${loadMs} ms`,
        );
        set({
          status: "ready",
          gameOverSeen: false,
          world: outcome.world,
          careerId: id,
          seed: found.row.seed,
          playerStableId: outcome.world.player_stable_id,
          generationMs: null,
          loadMs,
          lastSave: null,
          saveError: null,
          lastTick: null,
          tickOpen: false,
        });
      } catch (e) {
        console.error(`[saves] open failed: ${errorText(e)}`);
        set({ status: "idle", openError: { careerId: id, reason: "parse", detail: errorText(e) } });
      }
    },

    closeCareer: async () => {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      await flushSave();
      persistedLogs.clear();
      set({
        status: "idle",
        world: null,
        careerId: null,
        playerStableId: null,
        lastTick: null,
        tickOpen: false,
        ticking: false,
      });
    },

    deleteCareer: async (id) => {
      try {
        await dbDeleteCareer(id);
      } catch (e) {
        console.error(`[saves] delete failed: ${errorText(e)}`);
        set({ careersError: errorText(e) });
      }
      await get().refreshCareers();
    },

    devAddYearling: () => {
      const { world } = get();
      const playerId = world?.player_stable_id;
      const stable = world?.stables.find((s) => s.id === playerId);
      if (!world || !playerId || !stable) return null;
      const year = Number(world.current_date.slice(0, 4));
      // A whole crop is made on a copy; only one of it joins the world.
      const made = makeCrop(world, year, world.current_date);
      const one = made.horses.find((h) => h.unnamed && !world.horses.some((x) => x.id === h.id));
      if (!one) return null;
      commit({
        ...world,
        horses: [
          ...world.horses,
          {
            ...one,
            stable_id: playerId,
            owner_id: stable.trainer_person,
            crop_route: "homebred",
          },
        ],
      });
      return one.name;
    },

    devMakeCrop: () => {
      const { world } = get();
      if (!world) return 0;
      const year = Number(world.current_date.slice(0, 4));
      if (cropOf(world, year).length > 0) return 0;
      const made = makeCrop(world, year, world.current_date);
      commit(made);
      return cropOf(made, year).length;
    },

    gallop: null,

    watchGallop: (lotId) => {
      const { world } = get();
      if (!world) return false;
      const lot = gallopLots(world).find((l) => l.id === lotId);
      const r = simWatchGallop(world, lotId);
      if (!r || !lot) return false;
      set({
        gallop: { log: r.log, trip: lot.trip, pace: lot.pace, report: r.report, lanes: r.lanes },
      });
      commit(r.world);
      return true;
    },

    devSeasonReview: () => {
      const { world } = get();
      if (!world?.player) return null;
      const year = Number(world.current_date.slice(0, 4));
      if (reviewOf(world, year)) return year;
      const review = seasonReview(world, year, world.current_date);
      if (!review) return null;
      const w = {
        ...world,
        player: { ...world.player, reviews: [...world.player.reviews, review] },
      };
      commit(review.tier ? applyTier(w, review.tier, world.current_date) : w);
      return year;
    },

    deleteAllCareers: async () => {
      // Close without saving: the save is about to go anyway.
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      persistedLogs.clear();
      set({
        status: "idle",
        world: null,
        careerId: null,
        playerStableId: null,
        lastTick: null,
        tickOpen: false,
        ticking: false,
      });
      try {
        await dbDeleteAllCareers();
      } catch (e) {
        console.error(`[saves] delete all failed: ${errorText(e)}`);
        set({ careersError: errorText(e) });
      }
      await get().refreshCareers();
    },

    clearOpenError: () => set({ openError: null }),

    saveNow: async () => {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      await flushSave();
    },

    advanceDay: () => {
      const { world, ticking } = get();
      if (!world || ticking || isGameOver(world)) return;
      // Show the overlay first, then do the work a frame later so the screen is never blank.
      set({ tickOpen: true, ticking: true, tickError: null, lastTick: null });
      setTimeout(() => {
        const t0 = performance.now();
        try {
          const tick = tickDay(world);
          console.log(
            `[tick] ${tick.date}: ${tick.events.length} events in ${Math.round(performance.now() - t0)} ms`,
          );
          set({
            world: tick.world,
            lastTick: { date: tick.date, events: tick.events },
            ticking: false,
          });
          scheduleSave();
        } catch (e) {
          const message = e instanceof Error ? (e.stack ?? e.message) : String(e);
          console.error(`[tick] failed: ${message}`);
          set({ ticking: false, tickError: message });
        }
      }, 16);
    },

    skipDays: (days) => {
      const { world, ticking } = get();
      if (!world || ticking || isGameOver(world) || days < 1) return;
      set({
        tickOpen: true,
        ticking: true,
        tickError: null,
        lastTick: null,
        skip: { done: 0, total: days },
      });
      skipStopRequested = false;
      const step = (w: World, done: number) => {
        try {
          const tick = tickDay(w);
          const n = done + 1;
          const stoppedFor = skipStopReason(tick.world, tick.events, w);
          const last =
            n >= days || stoppedFor !== null || skipStopRequested || isGameOver(tick.world);
          if (!last) {
            set({ world: tick.world, skip: { done: n, total: days } });
            setTimeout(() => step(tick.world, n), 0);
            return;
          }
          set({
            world: tick.world,
            lastTick: {
              date: tick.date,
              events: tick.events,
              skipped: n,
              stoppedFor: stoppedFor ?? (skipStopRequested && n < days ? "you stopped it" : null),
            },
            ticking: false,
            skip: null,
          });
          scheduleSave();
        } catch (e) {
          const message = e instanceof Error ? (e.stack ?? e.message) : String(e);
          console.error(`[skip] failed: ${message}`);
          set({ world: w, ticking: false, tickError: message, skip: null });
          scheduleSave();
        }
      };
      setTimeout(() => step(world, 0), 16);
    },

    stopSkip: () => {
      skipStopRequested = true;
    },

    closeTick: () => set({ tickOpen: false, tickError: null }),

    askJockey: (entryId, jockeyId) => {
      const { world } = get();
      if (world) commit(simAskJockey(world, entryId, jockeyId, world.current_date));
    },

    listForSale: (horseId, reserve) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no world" };
      const r = simListForSale(world, horseId, reserve, world.current_date);
      if (!r.ok) return r;
      commit(r.world);
      return { ok: true };
    },

    withdrawListing: (horseId) => {
      const { world } = get();
      if (world) commit(simWithdrawListing(world, horseId));
    },

    offerRetainer: (jockeyId, call, fee) => {
      const { world } = get();
      if (!world) return { kind: "declined", reason: "No career open." };
      const r = simOfferRetainer(world, jockeyId, call, fee);
      if (r.kind === "accepted") {
        commit(r.world);
        return { kind: "accepted" };
      }
      return r;
    },

    acceptRetainerCounter: (jockeyId, call) => {
      const { world } = get();
      if (world) commit(simAcceptRetainerCounter(world, jockeyId, call));
    },

    openVacancy: (wage) => {
      const { world } = get();
      if (world) commit(simOpenVacancy(world, wage));
    },

    closeVacancy: () => {
      const { world } = get();
      if (world) commit(simCloseVacancy(world));
    },

    askQuestion: (personId, key) => {
      const { world } = get();
      if (world) commit(simAskQuestion(world, personId, key));
    },

    offerJob: (personId, wage, years) => {
      const { world } = get();
      if (!world) return null;
      const r = simOfferJob(world, personId, wage, years, emptyFlow());
      commit(r.world);
      return r.answer;
    },

    acceptStaffCounter: (personId) => {
      const { world } = get();
      if (world) commit(simAcceptStaffCounter(world, personId, emptyFlow()));
    },

    rejectStaffCounter: (personId) => {
      const { world } = get();
      if (world) commit(simRejectStaffCounter(world, personId));
    },

    approachAssistant: (personId) => {
      const { world } = get();
      if (world) commit(simApproachAssistant(world, personId));
    },

    fireAssistant: () => {
      const { world } = get();
      if (world) commit(simFireAssistant(world, emptyFlow()));
    },

    answerPoach: (answer) => {
      const { world } = get();
      if (world) commit(simAnswerPoach(world, answer));
    },

    answerRenewal: (answer) => {
      const { world } = get();
      if (world) commit(simAnswerRenewal(world, answer));
    },

    toggleFollowJockey: (jockeyId) => {
      const { world } = get();
      if (world) commit(simToggleFollowJockey(world, jockeyId));
    },

    releaseRetainer: (jockeyId) => {
      const { world } = get();
      if (world) commit(simReleaseRetainer(world, jockeyId, world.current_date, "released"));
    },

    setUsualOrders: (horseId, orders) => {
      const { world } = get();
      if (world) commit(simSetUsualOrders(world, horseId, orders));
    },

    setInstructions: (entryId, patch) => {
      const { world } = get();
      if (!world) return;
      commit(simSetInstructions(world, entryId, patch));
    },

    setFee: (fee) => {
      const { world } = get();
      if (!world) return;
      const next = simSetFee(world, fee);
      if (next !== world) commit(next);
    },

    withdraw: (entryId) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no world" };
      const result = simWithdrawEntry(world, entryId);
      if (!result.ok) return result;
      commit(result.world);
      return { ok: true };
    },

    // The career-start sale's world lives in `start` until the player leaves the sale.
    setSaleBrief: (brief) => {
      const { start, world, status } = get();
      if (status === "starting" && start) {
        set({ start: { ...start, world: simSetSaleBrief(start.world, brief) } });
        return;
      }
      if (world) commit(simSetSaleBrief(world, brief));
    },

    inspectLot: (horseId, lotIds, kind) => {
      const { start, world, status } = get();
      const onStart = status === "starting" && start !== null;
      const w = onStart ? start.world : world;
      if (!w) return { ok: false, reason: "no world" };
      const r = simInspectLot(w, horseId, lotIds, kind);
      if ("problem" in r) return { ok: false, reason: r.problem };
      if (onStart && start) set({ start: { ...start, world: r.world } });
      else commit(r.world);
      return { ok: true };
    },

    answerRetirement: (messageId, decision) => {
      const { world } = get();
      if (!world) return;
      commit(simAnswerRetirement(world, messageId, decision, world.current_date));
    },

    retireOurs: (horseId) => {
      const { world } = get();
      const horse = world?.horses.find((h) => h.id === horseId);
      if (!world || horse?.stable_id !== world.player_stable_id) return;
      commit(simRetireHorse(world, horseId, world.current_date, "player"));
    },

    toggleShortlist: (horseId) => {
      const { world } = get();
      if (!world) return;
      commit(simToggleShortlist(world, horseId));
    },

    bidInRing: (horseId, bid) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no world" };
      const r = simBidInRing(world, horseId, bid);
      if ("problem" in r) return { ok: false, reason: r.problem };
      commit(r.world);
      return { ok: true, result: r.result };
    },

    nameHorse: (horseId, name) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no world" };
      const horse = world.horses.find((h) => h.id === horseId);
      if (horse?.stable_id !== world.player_stable_id) return { ok: false, reason: "not ours" };
      const result = simNameHorse(world, horseId, name);
      if (result.problem) return { ok: false, reason: result.problem };
      commit(result.world);
      return { ok: true };
    },

    buyHorse: (horseId) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no world" };
      const result = simBuyHorse(world, horseId);
      if (!result.ok) return result;
      commit(result.world);
      return { ok: true };
    },

    setRegime: (horseId, regime) => {
      const { world } = get();
      if (!world) return;
      commit(simSetRegime(world, horseId, regime));
    },

    setPlanMode: (horseId, mode) => {
      const { world } = get();
      if (!world) return;
      commit(simSetPlanMode(world, horseId, mode));
    },

    setTrainingPolicy: (policy) => {
      const { world } = get();
      if (!world) return;
      commit(simSetTrainingPolicy(world, policy));
    },

    setTarget: (horseId, raceId) => {
      const { world } = get();
      if (!world) return;
      commit(simSetTarget(world, horseId, raceId));
    },

    decideInjury: (messageId, decision) => {
      const { world } = get();
      if (!world) return;
      commit(simDecideInjury(world, messageId, decision, world.current_date));
    },

    markRead: (messageId) => {
      const { world } = get();
      if (!world) return;
      commit(markMessageRead(world, messageId));
    },

    markAllRead: () => {
      const { world } = get();
      if (!world) return;
      commit(simMarkAllRead(world));
    },

    makeOffer: (horseId, amount) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no career open" };
      const r = simMakeOffer(world, horseId, amount);
      if (!r.ok) return r;
      commit(r.world);
      return { ok: true };
    },
    lodgeOrder: (raceId, horseId, kind, limit = null) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no career open" };
      const r = simLodgeOrder(world, raceId, horseId, kind, limit);
      if (!r.ok) return r;
      commit(r.world);
      return { ok: true };
    },
    withdrawOrder: (raceId, horseId) => {
      const { world } = get();
      if (!world) return;
      commit(simWithdrawOrder(world, raceId, horseId));
    },
    acceptCounter: (messageId) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no career open" };
      const r = simAcceptCounter(world, messageId);
      if (!r.ok) return r;
      commit(r.world);
      return { ok: true };
    },

    acceptYearAhead: (messageId, horseId) => {
      const { world } = get();
      if (!world) return;
      commit(simAcceptYearAhead(world, messageId, horseId));
    },

    turnOutForWinter: (messageId) => {
      const { world } = get();
      if (!world) return;
      commit(simTurnOutForWinter(world, messageId));
    },

    acceptAim: (messageId) => {
      const { world } = get();
      if (!world) return;
      commit(simAcceptAim(world, messageId));
    },

    follow: (horseId, note, reason) => {
      const { world } = get();
      if (!world) return;
      commit(simFollow(world, horseId, world.current_date, note, reason));
    },
    unfollow: (horseId) => {
      const { world } = get();
      if (!world) return;
      commit(simUnfollow(world, horseId));
    },

    startRace: (raceId) => {
      const { world } = get();
      if (!world) return { ok: false };
      const result = simStartRace(world, raceId);
      if (!result) return { ok: false };
      commit(result.world);
      return { ok: true };
    },

    enterHorse: (horseId, raceId) => {
      const { world } = get();
      if (!world) return { ok: false, reason: "no world" };
      const result = simEnterHorse(world, horseId, raceId);
      if (!result.ok) return result;
      commit(result.world);
      return { ok: true };
    },
  };
});
