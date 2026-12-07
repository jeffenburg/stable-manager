import { entriesOpenAt } from "../racing/entries";
import { nextMessageId } from "../racing/messages";
import type { Horse, IsoDate, Message, RegimeKind, World } from "../schema";
import { isWinter } from "../season/turf";
import { addDays, dayNumber, daysBetween, parseIsoDate } from "../time/date";
import {
  buildRegime,
  gallopFor,
  planOf,
  REGIMES,
  type RegimeIndex,
  regimeIndex,
  regimeOf,
  TARGET,
  winterHoliday,
} from "./regimes";

/**
 * The target race (DESIGN.md §6 "Aim at", built 3 Dec 2026). A horse of ours can be aimed
 * at a race weeks away; the assistant counts back from the day and the build-up strip
 * projects where the horse will be. The secretary writes before entries close, and again
 * if they close without the horse, when the target is dropped. A target is dropped on its
 * own once the race is run or the day has passed.
 */

export function targetOf(horse: Horse): string | null {
  return planOf(horse).target_race_id;
}

/** Aim a horse at a race, or clear its target with null. The race must still be ahead. */
export function setTarget(world: World, horseId: string, raceId: string | null): World {
  if (raceId !== null) {
    const race = world.races.find((r) => r.id === raceId);
    const fixture = race ? world.fixtures.find((f) => f.id === race.fixture_id) : undefined;
    if (!race || !fixture || fixture.date < world.current_date) return world;
    if (race.status === "run" || race.status === "abandoned") return world;
  }
  return {
    ...world,
    horses: world.horses.map((h) =>
      h.id === horseId
        ? { ...h, state: { ...h.state, plan: { ...planOf(h), target_race_id: raceId } } }
        : h,
    ),
  };
}

export type BuildVerdict = "on_course" | "tight" | "short";

export interface BuildUp {
  race_id: string;
  race_date: IsoDate;
  days_to_go: number;
  /** One regime per day from today to the eve of the race. */
  days: ReadonlyArray<{ date: IsoDate; kind: RegimeKind }>;
  /** The days grouped in sevens from today, each with its commonest regime code. */
  weeks: ReadonlyArray<{ start: IsoDate; code: string; days: number }>;
  fitness_now: number;
  fitness_on_day: number;
  target_fitness: number;
  verdict: BuildVerdict;
}

export const VERDICT_WORDS: Record<BuildVerdict, string> = {
  on_course: "On course",
  tight: "Tight",
  short: "Won't make it",
};

/**
 * The build-up from today to the race, by the regime table's arithmetic alone: with the
 * assistant, the rule he will apply each day to the projected fitness; in the trainer's
 * hands, the regime they set, every day. Fatigue, freshness and injuries are left out, so
 * this is the plan, not a promise. Null when the horse has no target ahead.
 */
export function buildUp(
  horse: Horse,
  world: World,
  date: IsoDate = world.current_date,
  index: RegimeIndex = regimeIndex(world, date),
): BuildUp | null {
  const target = index.targets.get(horse.id);
  if (!target) return null;
  const yard = horse.stable_id ? index.yards.get(horse.stable_id) : undefined;
  if (!yard) return null;
  const policy = yard.policy;
  const gallop = gallopFor(horse, yard.facilities);
  let manual = planOf(horse).mode === "manual" ? regimeOf(horse).kind : null;
  const today = dayNumber(date);
  const daysToGo = target.day - today;
  let fitness = horse.state.fitness;
  // Injured: box rest until the last injury heals (days_out counts down a day at a time), and
  // then the build-up, a horse in the trainer's hands going to the assistant for it (7 Dec 2026).
  const sound =
    horse.status === "injured" ? Math.max(0, ...horse.state.injuries.map((i) => i.days_out)) : 0;
  // The winter runs on from today to its end, and the assistant turns out who it would.
  let winter = index.winter;
  const wintering = winterHoliday(horse, yard);
  const days: { date: IsoDate; kind: RegimeKind }[] = [];
  for (let d = 0; d < daysToGo; d++) {
    const day = addDays(date, d);
    if (winter && d > 0) winter = isWinter(world, day);
    const built = buildRegime(
      fitness,
      0,
      daysToGo - d,
      index.runningSoon.has(horse.id),
      policy,
      gallop,
    );
    // A horse turned out by hand comes in when its build-up must start (7 Dec 2026): the
    // tick hands it to the assistant that day (`bringInForTarget`).
    if (manual === "turned_out" && built && built.reason !== "waiting") manual = null;
    if (d === sound && sound > 0 && manual === "box_rest") manual = null;
    const kind: RegimeKind =
      d < sound
        ? "box_rest"
        : (manual ?? built?.regime.kind ?? (winter && wintering ? "turned_out" : "routine"));
    days.push({ date: day, kind });
    const spec = REGIMES[kind];
    if (fitness < spec.ceiling) fitness = Math.min(spec.ceiling, fitness + spec.upPerWeek / 7);
    else if (fitness > spec.ceiling)
      fitness = Math.max(spec.ceiling, fitness - spec.downPerWeek / 7);
  }
  const weeks: { start: IsoDate; code: string; days: number }[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const chunk = days.slice(i, i + 7);
    const counts = new Map<RegimeKind, number>();
    for (const x of chunk) counts.set(x.kind, (counts.get(x.kind) ?? 0) + 1);
    let best: RegimeKind = chunk[0]?.kind ?? "routine";
    for (const [k, n] of counts) if (n > (counts.get(best) ?? 0)) best = k;
    weeks.push({ start: chunk[0]?.date ?? date, code: REGIMES[best].code, days: chunk.length });
  }
  const on = Math.round(fitness);
  const verdict: BuildVerdict =
    on >= policy.target_fitness - 2
      ? "on_course"
      : on >= policy.target_fitness - 8
        ? "tight"
        : "short";
  return {
    race_id: target.race_id,
    race_date: addDays(date, daysToGo),
    days_to_go: daysToGo,
    days,
    weeks,
    fitness_now: Math.round(horse.state.fitness),
    fitness_on_day: on,
    target_fitness: policy.target_fitness,
    verdict,
  };
}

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
];
export function dayWords(iso: IsoDate): string {
  const d = parseIsoDate(iso);
  return `${d.day} ${MONTHS[d.month - 1] ?? ""}`;
}
function she(horse: Horse): boolean {
  return horse.sex === "filly" || horse.sex === "mare";
}

function verdictSentence(horse: Horse, b: BuildUp): string {
  const pro = she(horse) ? "she" : "he";
  const obj = she(horse) ? "her" : "him";
  if (b.verdict === "on_course")
    return `On course: ${pro} is ${b.fitness_now} now and should be about ${b.fitness_on_day} on the day.`;
  if (b.verdict === "tight")
    return `It will be tight: ${pro} is ${b.fitness_now} now and I make ${obj} about ${b.fitness_on_day} on the day, short of the ${b.target_fitness} we want.`;
  return `At this rate ${pro} won't be fit in time: ${b.fitness_now} now, about ${b.fitness_on_day} on the day against the ${b.target_fitness} we want.`;
}

export type TargetsEvent = {
  type: "targets";
  date: IsoDate;
  reminded: number;
  dropped: number;
};

/**
 * The day's housekeeping of targets, after entries have closed for the day: drop the
 * targets whose race has run or gone by, drop with a note those whose entries closed
 * without the horse, and remind before entries close when the horse is not yet entered.
 */
export function targetsDay(world: World, date: IsoDate): { world: World; event: TargetsEvent } {
  const playerId = world.player_stable_id;
  const event: TargetsEvent = { type: "targets", date, reminded: 0, dropped: 0 };
  if (playerId === null) return { world, event };
  const races = new Map(world.races.map((r) => [r.id, r]));
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const entered = new Set(
    world.entries
      .filter((e) => e.withdrawn_reason === null)
      .map((e) => `${e.race_id}/${e.horse_id}`),
  );
  const secretary = world.people.find(
    (p) =>
      p.role === "staff" && p.stable_id === playerId && p.attributes.staff_role === "secretary",
  );
  const messages: Message[] = [];
  let w = world;
  const index = regimeIndex(world, date);
  const horses = world.horses.map((h) => {
    const targetId = h.state.plan?.target_race_id ?? null;
    if (!targetId || h.stable_id !== playerId) return h;
    const race = races.get(targetId);
    const fixture = race ? fixtures.get(race.fixture_id) : undefined;
    const clear = (): Horse => ({
      ...h,
      state: { ...h.state, plan: { ...planOf(h), target_race_id: null } },
    });
    if (
      !race ||
      !fixture ||
      fixture.date < date ||
      race.status === "run" ||
      race.status === "abandoned"
    ) {
      event.dropped++;
      return clear();
    }
    const isEntered = entered.has(`${race.id}/${h.id}`);
    const track = tracks.get(race.track_id)?.name ?? "the races";
    const note = (subject: string, body: string) =>
      messages.push({
        id: nextMessageId({ ...w, messages: [...w.messages, ...messages] }),
        stable_id: playerId,
        date,
        kind: "reminder",
        from_person: secretary?.id ?? null,
        subject,
        body,
        race_id: race.id,
        horse_id: h.id,
        actions: [],
        read_at: null,
      });
    if (!isEntered && (race.status === "entries_closed" || race.status === "declared")) {
      event.dropped++;
      note(
        `${h.name}: missed the ${race.name}`,
        `Entries for the ${race.name} at ${track} on ${dayWords(fixture.date)} closed without ${h.name}. The target is dropped; ${she(h) ? "she" : "he"} is back on the yard's ordinary routine.`,
      );
      return clear();
    }
    // Turned out by hand, aimed at a race: in from the paddock when the build-up must start,
    // and into the assistant's hands for it (7 Dec 2026).
    if (bringInForTarget(h, fixture.date, date, index)) {
      note(
        `${h.name}: in from the paddock`,
        `${h.name} has come in from the paddock to start the build-up for the ${race.name} at ${track} on ${dayWords(fixture.date)}. The assistant has ${she(h) ? "her" : "him"} from here.`,
      );
      return { ...h, state: { ...h.state, plan: { ...planOf(h), mode: "assistant" as const } } };
    }
    if (!isEntered && date === entriesOpenAt(race, fixture.date)) {
      const b = buildUp(h, world, date, index);
      event.reminded++;
      note(
        `${h.name}: entries open for the ${race.name}`,
        `Entries open today for the ${race.name} at ${track} on ${dayWords(fixture.date)}, and ${h.name} is aimed at it. They close on ${dayWords(race.entries_close_at)}.${b ? ` ${verdictSentence(h, b)}` : ""}`,
      );
      return h;
    }
    if (!isEntered && daysBetween(date, race.entries_close_at) === TARGET.remindDays) {
      const b = buildUp(h, world, date, index);
      event.reminded++;
      note(
        `${h.name}: entries close ${dayWords(race.entries_close_at)}`,
        `${h.name} is aimed at the ${race.name} at ${track} on ${dayWords(fixture.date)}, and ${she(h) ? "she" : "he"} is not yet entered. Entries close on ${dayWords(race.entries_close_at)}.${b ? ` ${verdictSentence(h, b)}` : ""}`,
      );
    }
    return h;
  });
  w = { ...w, horses, messages: [...w.messages, ...messages] };
  return { world: w, event };
}

/**
 * Whether a horse turned out by hand must come in today to be ready for its target: the day the
 * assistant's build-up would stop waiting (7 Dec 2026, the user could not aim a turned-out filly
 * at an April race: the projection kept her in the paddock until the day).
 */
export function bringInForTarget(
  horse: Horse,
  raceDate: IsoDate,
  date: IsoDate,
  index: RegimeIndex,
): boolean {
  if (planOf(horse).mode !== "manual" || regimeOf(horse).kind !== "turned_out") return false;
  const yard = horse.stable_id ? index.yards.get(horse.stable_id) : undefined;
  if (!yard) return false;
  const built = buildRegime(
    horse.state.fitness,
    horse.state.fatigue,
    daysBetween(date, raceDate),
    index.runningSoon.has(horse.id),
    yard.policy,
    gallopFor(horse, yard.facilities),
  );
  return built !== null && built.reason !== "waiting";
}

/**
 * The build-up a horse would have if aimed at this race (DESIGN.md §6 "Aim at"; 5 Dec 2026):
 * the aim sheet offers Aim only to a horse that would make it. Pure: the world is not changed.
 */
export function previewBuildUp(world: World, horseId: string, raceId: string): BuildUp | null {
  const aimed = setTarget(world, horseId, raceId);
  const horse = aimed.horses.find((h) => h.id === horseId);
  return horse ? buildUp(horse, aimed) : null;
}
