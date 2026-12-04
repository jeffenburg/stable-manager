import { createRng, type Rng } from "../rng";
import type {
  HandicapMark,
  Horse,
  IsoDate,
  MarkChange,
  Message,
  Race,
  Run,
  World,
} from "../schema";
import { isoWeekday } from "../time/date";
import { nextMessageId, yardVoice } from "./messages";

/**
 * The handicapper (DESIGN.md §7, §20; decided 3 Dec 2026). Once a week, on the Tuesday,
 * every horse that has run since its last assessment is reassessed from results,
 * distances and sectionals only, never true ability: winners go up by a margin-based
 * amount (capped), placed horses a little, well-beaten horses down slowly, with a floor
 * per assessment. A horse needs three runs for a mark; its first mark is the handicapper's
 * estimate from the form it has shown, with the handicapper's own noise; a maiden winner
 * on debut gets a provisional mark at once. Every change goes into the mark's history, and
 * the yard hears when one of ours moves.
 */
export const HANDICAPPER = {
  /** ISO weekday of the reassessment: Tuesday. */
  weekday: 2,
  /** Winner: + (winBase + winPerLength × lengths to the second), capped. */
  winBase: 3,
  winPerLength: 1.5,
  winCap: 12,
  /** Placed within this many lengths of the winner: +1 to +3, closer is more. */
  placedWithinLengths: 3,
  placedMax: 3,
  /** Beaten this far or further: down by beatenDrop per run. */
  beatenFromLengths: 5,
  beatenDrop: 1,
  /** The most a mark falls in one assessment. */
  floorPerAssessment: -3,
  /** σ of the handicapper's own estimate when allotting a first mark, in lb. */
  firstMarkNoiseSd: 1.5,
  /** A first mark is the mean of this many best readings of the horse's runs. */
  firstMarkBestOf: 2,
  /** The mark a race's winner is taken to be worth when nothing better is known, by class. */
  classPar: { 1: 105, 2: 96, 3: 88, 4: 78, 5: 68, 6: 58, 7: 50 } as Record<number, number>,
  /** Marks live on this scale. */
  minMark: 25,
  maxMark: 140,
} as const;

export interface MarksEvent {
  type: "marks";
  date: IsoDate;
  /** Horses whose mark changed or was first allotted. */
  changed: number;
  /** The player's horses among them. */
  ours: Array<{ horse_id: string; name: string; from: number | null; to: number }>;
}

export interface ReassessResult {
  world: World;
  event: MarksEvent | null;
}

/** Whether marks are reassessed on this date. */
export function isAssessmentDay(date: IsoDate): boolean {
  return isoWeekday(date) === HANDICAPPER.weekday;
}

/** Pounds per length at a distance (DESIGN.md §20: 1 lb ≈ 1 length over 1m4f). */
export function lbPerLength(distance_f: number): number {
  return 12 / Math.max(5, distance_f);
}

/**
 * The lengths behind the winner the second horse finished, from the race's runs; 0 when
 * the race has no second (a walkover).
 */
function winningMargin(runsInRace: readonly Run[]): number {
  return runsInRace.find((r) => r.position === 2)?.lengths_behind ?? 0;
}

/** The change a single run earns a rated horse. */
export function deltaForRun(run: Run, runsInRace: readonly Run[]): number {
  const h = HANDICAPPER;
  if (run.position === 1) {
    const margin = winningMargin(runsInRace);
    return Math.min(h.winCap, Math.round(h.winBase + h.winPerLength * margin));
  }
  if (run.lengths_behind <= h.placedWithinLengths && run.position <= 4) {
    // Within a length +3, within two +2, within three +1.
    return Math.max(1, Math.min(h.placedMax, h.placedMax + 1 - Math.ceil(run.lengths_behind)));
  }
  if (run.lengths_behind >= h.beatenFromLengths) return -h.beatenDrop;
  return 0;
}

/**
 * What one run says a horse is worth, as the handicapper reads it: the winner's mark (or
 * the class par, or the band's top in a handicap) less the lengths beaten at the trip's
 * pounds per length; a winner is worth the reference plus its winning margin.
 */
export function performanceEstimate(
  run: Run,
  race: Race,
  runsInRace: readonly Run[],
  markOf: (horseId: string) => number | null,
): number {
  const winner = runsInRace.find((r) => r.position === 1);
  const winnerMark = winner && winner.horse_id !== run.horse_id ? markOf(winner.horse_id) : null;
  const band = race.conditions.rating_band;
  const reference =
    winnerMark ??
    (race.race_type === "handicap" && band ? band.max : (HANDICAPPER.classPar[race.class] ?? 70));
  if (run.position === 1) {
    return (
      reference +
      Math.min(HANDICAPPER.winCap, winningMargin(runsInRace) * lbPerLength(race.distance_f))
    );
  }
  return reference - run.lengths_behind * lbPerLength(race.distance_f);
}

function clampMark(mark: number): number {
  return Math.max(HANDICAPPER.minMark, Math.min(HANDICAPPER.maxMark, Math.round(mark)));
}

const UP = [
  "Up {n} for {race}. Harsh, but that's what winning by {margin} costs.",
  "The handicapper has put {name} up {n} to {mark}. Fair enough after that.",
  "{name} goes up {n} to {mark}. We'll need to find a bit more now.",
  "Up {n}. {name} is a {mark} horse in the handicapper's book from today.",
  "{name} is up {n} to {mark}. We knew it was coming; it's still a lot.",
  "The handicapper has had his say on {name}: up {n}, {mark} now.",
  "{mark} for {name} from today, up {n}. We'll have to be cleverer.",
];
const UP_PLACED = [
  "Up {n} to {mark} for running well in defeat. That's the way it goes.",
  "{name} nudged up {n} for the place. {mark} now.",
  "Up {n} without winning. {name} is on {mark} and the handicapper is watching.",
  "{name} goes up {n} to {mark} for a placed effort. That's the price of running well.",
];
const DOWN = [
  "Down {n} to {mark}. {name} has dropped to a rating we can win off.",
  "The handicapper has relented: {name} down {n} to {mark}.",
  "{name} eases down {n}. {mark} looks workable.",
  "Down {n} for {name}. {mark} is a mark I can do something with.",
  "{name} is now rated {mark}, {n} lower. Patience pays.",
  "A gift from the handicapper: {name} down {n} to {mark}.",
];
const FIRST = [
  "{name} has an official rating at last: {mark}. Now we know where we stand.",
  "The handicapper has given {name} a {mark}. We can go handicapping.",
  "{name}'s first official rating is {mark}. Fair, I'd say.",
  "{mark} for {name} to start with. The nurseries and handicaps open up now.",
];
const PROVISIONAL = [
  "{name} gets a provisional {mark} for winning on debut. They don't waste time.",
  "An OR of {mark} straight away for {name}. The maiden win did that.",
  "{name} has a provisional {mark} after the debut win. It will move.",
];

function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[rng.int(0, list.length - 1)] as T;
}

/** Lengths as the yard says them: "a neck", "three", "half a length". */
function marginWords(lengths: number): string {
  if (lengths < 0.4) return "a head";
  if (lengths < 0.7) return "a neck";
  if (lengths < 1.2) return "a length";
  return `${Math.round(lengths)}`;
}

/**
 * The weekly reassessment. Pure: reads the runs since each mark's last assessment, writes
 * new marks, histories and `last_assessed`, and a message for each of ours that moved.
 * `rng` is the day's handicapper fork.
 */
export function reassessMarks(world: World, date: IsoDate, rng: Rng): ReassessResult {
  const runsByRace = new Map<string, Run[]>();
  for (const run of world.runs) {
    const list = runsByRace.get(run.race_id);
    if (list) list.push(run);
    else runsByRace.set(run.race_id, [run]);
  }
  const races = new Map(world.races.map((r) => [r.id, r]));
  const rules = new Map(world.jurisdictions.map((j) => [j.code, j.rules]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const marksBefore = new Map<string, number | null>();
  for (const h of world.horses) {
    marksBefore.set(h.id, h.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null);
  }
  const markOf = (horseId: string) => marksBefore.get(horseId) ?? null;

  const runsByHorse = new Map<string, Run[]>();
  for (const run of world.runs) {
    const list = runsByHorse.get(run.horse_id);
    if (list) list.push(run);
    else runsByHorse.set(run.horse_id, [run]);
  }

  const changes: Array<{ horse: Horse; change: MarkChange; code: string; reason: string }> = [];
  const horses = world.horses.map((horse) => {
    const own = runsByHorse.get(horse.id);
    if (!own || own.length === 0) return horse;
    let touched = false;
    const marks: HandicapMark[] = horse.state.handicap_marks.map((m) => {
      const fresh = own
        .filter(
          (r) =>
            r.date <= date &&
            (m.last_assessed === null || r.date > m.last_assessed) &&
            races.get(r.race_id)?.code === m.code,
        )
        .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      if (fresh.length === 0) return m;
      touched = true;
      const hrng = rng.fork(horse.id);
      const minRuns =
        rules.get(tracks.get(fresh[0]?.track_id ?? "")?.jurisdiction ?? m.jurisdiction)
          ?.min_runs_for_mark ?? 3;
      const history = m.history ?? [];
      if (m.mark === null) {
        // Qualifying: three runs, or a maiden won on debut.
        const debutMaiden =
          m.runs_count === 1 &&
          fresh.length === 1 &&
          (fresh[0] as Run).position === 1 &&
          ((races.get((fresh[0] as Run).race_id)?.race_type ?? "") === "maiden" ||
            (races.get((fresh[0] as Run).race_id)?.race_type ?? "") === "novice");
        if (m.runs_count < minRuns && !debutMaiden) {
          return { ...m, last_assessed: date, history };
        }
        const sample = own
          .filter((r) => races.get(r.race_id)?.code === m.code)
          .map((r) => {
            const race = races.get(r.race_id);
            return race
              ? performanceEstimate(r, race, runsByRace.get(r.race_id) ?? [r], markOf)
              : null;
          })
          .filter((x): x is number => x !== null);
        if (sample.length === 0) return { ...m, last_assessed: date, history };
        // The best two readings (DESIGN.md §7, 4 Dec 2026): a horse is rated on what it has
        // shown it can do, not dragged down by the runs where it found trouble or the trip.
        const best = [...sample].sort((a, b) => b - a).slice(0, HANDICAPPER.firstMarkBestOf);
        const mean = best.reduce((a, b) => a + b, 0) / best.length;
        const first = clampMark(mean + hrng.normal(0, HANDICAPPER.firstMarkNoiseSd));
        const change: MarkChange = {
          date,
          from: null,
          to: first,
          race_id: (fresh[fresh.length - 1] as Run).race_id,
          reason: debutMaiden ? "provisional" : "first_mark",
        };
        changes.push({ horse, change, code: m.code, reason: change.reason });
        return { ...m, mark: first, last_assessed: date, history: [...history, change] };
      }
      let delta = 0;
      let lastReason: MarkChange["reason"] = "beaten";
      let lastRace = (fresh[fresh.length - 1] as Run).race_id;
      for (const r of fresh) {
        const d = deltaForRun(r, runsByRace.get(r.race_id) ?? [r]);
        delta += d;
        if (d > 0) lastReason = r.position === 1 ? "won" : "placed";
        if (d !== 0) lastRace = r.race_id;
      }
      delta = Math.max(HANDICAPPER.floorPerAssessment, delta);
      if (delta === 0) return { ...m, last_assessed: date, history };
      const to = clampMark(m.mark + delta);
      if (to === m.mark) return { ...m, last_assessed: date, history };
      const change: MarkChange = {
        date,
        from: m.mark,
        to,
        race_id: lastRace,
        reason: delta > 0 ? lastReason : "beaten",
      };
      changes.push({ horse, change, code: m.code, reason: change.reason });
      return { ...m, mark: to, last_assessed: date, history: [...history, change] };
    });
    return touched ? { ...horse, state: { ...horse.state, handicap_marks: marks } } : horse;
  });

  if (changes.length === 0) return { world, event: null };

  // The yard hears about its own.
  const voice = yardVoice(world);
  const playerId = world.player_stable_id;
  const messages: Message[] = [];
  let msgNo = world.messages.length;
  const ours: MarksEvent["ours"] = [];
  const raceName = (raceId: string | null) => {
    const race = raceId ? races.get(raceId) : undefined;
    const track = race ? tracks.get(race.track_id) : undefined;
    return track ? track.name : "the race";
  };
  for (const { horse, change } of changes) {
    if (playerId === null || horse.stable_id !== playerId) continue;
    ours.push({ horse_id: horse.id, name: horse.name, from: change.from, to: change.to });
    const mrng = rng.fork(`message:${horse.id}`);
    const n = change.from === null ? 0 : Math.abs(change.to - change.from);
    const margin =
      change.race_id !== null ? winningMargin(runsByRace.get(change.race_id) ?? []) : 0;
    const pool =
      change.reason === "provisional"
        ? PROVISIONAL
        : change.reason === "first_mark"
          ? FIRST
          : change.from !== null && change.to > change.from
            ? change.reason === "won"
              ? UP
              : UP_PLACED
            : DOWN;
    const body = pick(mrng, pool)
      .replace(/\{name\}/g, horse.name)
      .replace(/\{n\}/g, String(n))
      .replace(/\{mark\}/g, String(change.to))
      .replace(/\{race\}/g, raceName(change.race_id))
      .replace(/\{margin\}/g, marginWords(margin));
    const subject =
      change.from === null
        ? `${horse.name}: an OR of ${change.to}`
        : `${horse.name}: ${change.to > change.from ? "up" : "down"} ${n} to ${change.to}`;
    messages.push({
      id: `msg_${String(++msgNo).padStart(6, "0")}`,
      stable_id: playerId,
      date,
      kind: "mark_change",
      from_person: voice?.id ?? null,
      subject,
      body,
      race_id: change.race_id,
      horse_id: horse.id,
      actions: [],
      read_at: null,
    });
  }

  return {
    world: { ...world, horses, messages: [...world.messages, ...messages] },
    event: { type: "marks", date, changed: changes.length, ours },
  };
}

/** The day tick's hook: reassess on the assessment day, else nothing. */
export function handicapperDay(world: World, date: IsoDate): ReassessResult {
  if (!isAssessmentDay(date)) return { world, event: null };
  return reassessMarks(world, date, createRng(`${world.seed}/handicapper:${date}`));
}

// nextMessageId is the public helper; the loop above numbers several at once.
void nextMessageId;
