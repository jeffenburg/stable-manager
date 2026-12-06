import { eligibilityContext, isEligible } from "../racing/eligibility";
import { forecastGoing } from "../racing/going";
import { nextMessageId, yardVoice } from "../racing/messages";
import { FIT, perceivedMark, raceFit, raceStandard } from "../racing/placing";
import { createRng, type Rng } from "../rng";
import type { Horse, IsoDate, Message, Race, Run, World } from "../schema";
import { addDays } from "../time/date";
import * as W from "./aftermath-words";
import { ASSISTANT, yardAssistant } from "./assistant-effects";
import { recoveryPerDay } from "./regimes";
import { setTarget } from "./target";

/**
 * How a horse came out of its race (DESIGN.md §6 "After a race"; built 4 Dec 2026): two days
 * after each run of ours, the assistant writes how the horse is (legs, appetite, how tired,
 * how fresh), when it could run again, and, when the horse has no target, the race it would
 * aim at next, which the player can take with one tap on the message. Pure.
 */

export const AFTERMATH = {
  /** The report comes this many days after the run. */
  afterDays: 2,
  /** The next target is looked for this far ahead: from, to (days after the report). */
  windowFrom: 14,
  windowTo: 42,
  /** A tired horse's window starts later by this. */
  tiredExtraDays: 7,
  tiredAbove: 55,
  /** Fatigue a horse wants to be under before it runs again. */
  readyBelow: 30,
  /**
   * Ask the assistant from the race finder (5 Dec 2026): the soonest window, from the first
   * day whose entries are still open (they close five days out) to six weeks.
   */
  askFrom: 6,
  askTo: 42,
} as const;

export const AIM_ACTION = "aim";

export interface Suggestion {
  race: Race;
  date: IsoDate;
  track: string;
  /** Why this one, in the assistant's words. */
  why: string;
}

/**
 * The race the assistant would aim the horse at next: entries still open, eligible, the trip
 * and ground suiting on the yard's view, near the race's standard and not wasted in a weak
 * one (the AI yards' own rules, DESIGN.md §7), the richest of those that fit best.
 */
export function suggestTarget(
  world: World,
  horse: Horse,
  from: IsoDate,
  window: { from: number; to: number } = { from: AFTERMATH.windowFrom, to: AFTERMATH.windowTo },
): Suggestion | null {
  const tired = horse.state.fatigue > AFTERMATH.tiredAbove;
  const start = addDays(from, window.from + (tired ? AFTERMATH.tiredExtraDays : 0));
  const end = addDays(from, window.to + (tired ? AFTERMATH.tiredExtraDays : 0));
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const entered = new Set(
    world.entries
      .filter((e) => e.horse_id === horse.id && e.withdrawn_reason === null)
      .map((e) => e.race_id),
  );
  const marks = world.horses
    .filter((h) => h.status === "in_training" && h.stable_id !== null)
    .map(perceivedMark)
    .sort((a, b) => a - b);
  const contexts = new Map<IsoDate, ReturnType<typeof eligibilityContext>>();
  const mark = perceivedMark(horse);
  const asst = yardAssistant(world);
  let best: { s: Suggestion; score: number } | null = null;
  for (const race of world.races) {
    if (race.status !== "scheduled" && race.status !== "entries_open") continue;
    if (entered.has(race.id)) continue;
    const fixture = fixtures.get(race.fixture_id);
    if (!fixture || fixture.date < start || fixture.date > end || fixture.abandoned) continue;
    const track = tracks.get(race.track_id);
    const course = track?.courses.find((c) => c.id === race.course_id);
    if (!track || !course) continue;
    let ctx = contexts.get(fixture.date);
    if (!ctx) {
      ctx = eligibilityContext(world, fixture.date);
      contexts.set(fixture.date, ctx);
    }
    if (!isEligible(horse, race, ctx).eligible) continue;
    const going = forecastGoing(track, fixture);
    const fit = raceFit(horse, race, course, going, 126);
    if (!fit.suits || fit.trip_gap_f > FIT.maxTripGapF) continue;
    const standard = raceStandard(race, marks);
    if (standard !== null && mark < standard - FIT.standardWindowLb / 2) continue;
    if (
      standard !== null &&
      race.pattern_level === null &&
      race.race_type !== "handicap" &&
      mark > standard + FIT.overqualifiedLb
    )
      continue;
    // Closer to the standard (or above it, up to the window) is better; the trip counts most.
    const closeness =
      standard === null
        ? 1
        : 1 +
          Math.min(FIT.standardWindowLb, Math.max(0, mark - (standard - FIT.standardWindowLb))) /
            10;
    // The assistant's judgement (brief 6.8 part B): a poorer one reads the fit with more noise.
    const advice =
      horse.stable_id === world.player_stable_id && asst
        ? 1 +
          ASSISTANT.adviceNoise *
            ((100 - asst.judgement) / 100) *
            createRng(`${world.seed}/advice:${horse.id}:${race.id}`).normal(0, 1)
        : 1;
    const score =
      fit.trip ** 3 *
      fit.going *
      fit.surface *
      closeness *
      Math.log10(10 + race.prize_fund) *
      advice;
    if (!best || score > best.score + 1e-9) {
      best = {
        score,
        s: {
          race,
          date: fixture.date,
          track: track.name,
          why: whyWords(race, fit.trip, fit.going, standard, mark, pronouns(horse).him),
        },
      };
    }
  }
  return best?.s ?? null;
}

/**
 * Ask the assistant from the race finder (5 Dec 2026): the race it would enter the horse in
 * now, the soonest window whose entries are open, by the same rules as `suggestTarget`.
 */
export function askForRace(world: World, horse: Horse): Suggestion | null {
  if (horse.status !== "in_training") return null;
  return suggestTarget(world, horse, world.current_date, {
    from: AFTERMATH.askFrom,
    to: AFTERMATH.askTo,
  });
}

function whyWords(
  race: Race,
  trip: number,
  going: number,
  standard: number | null,
  mark: number,
  him: string,
): string {
  const bits: string[] = [];
  if (trip >= 0.97) bits.push("the trip's right");
  else bits.push("the trip should suit");
  if (going >= 0.95) bits.push("the ground ought to be fine");
  if (race.race_type === "handicap") bits.push("off this mark it's a fair chance");
  else if (standard !== null && mark >= standard) bits.push(`it's the right grade for ${him}`);
  else if (standard !== null) bits.push("it's a step up, but not a big one");
  return bits.join(", ");
}

function pronouns(horse: Horse) {
  const she = horse.sex === "filly" || horse.sex === "mare";
  return {
    he: she ? "she" : "he",
    him: she ? "her" : "him",
    He: she ? "She" : "He",
    his: she ? "her" : "his",
  };
}

function dayWords(d: IsoDate): string {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** One of the lines, picked by the message's own seed, its placeholders filled. */
function pick(rng: Rng, lines: readonly string[], fill: Record<string, string>): string {
  const line = lines[rng.int(0, lines.length - 1)] ?? lines[0] ?? "";
  return line.replace(/\{(\w+)\}/g, (m, k: string) => fill[k] ?? m);
}

/**
 * The assistant's report on one run, two days on (DESIGN.md §6 "After a race"; varied 5 Dec 2026,
 * when every report read the same): a word on the run itself, what the form book saw and what
 * the yard learned, how the horse is this morning, whether the run brought it on, when it could
 * go again, now and then a line of yard life, and the aim. Every part is drawn from a large pool
 * (aftermath-words.ts) by the report's own seed, so a year of reports barely repeats a line.
 */
export function aftermathNote(world: World, horse: Horse, run: Run, date: IsoDate): Message | null {
  if (world.player_stable_id === null) return null;
  const rng = createRng(`${world.seed}/aftermath:${run.id}`);
  const p = pronouns(horse);
  const s = horse.state;
  const trackFull = world.tracks.find((t) => t.id === run.track_id)?.name ?? "the races";
  const track = trackFull.replace(/ (.*)$/, "");
  const race = world.races.find((r) => r.id === run.race_id);
  const days = Math.max(
    0,
    Math.ceil(
      (s.fatigue - AFTERMATH.readyBelow) /
        recoveryPerDay(horse.perceived_attributes.constitution.mean),
    ),
  );
  const weeks = Math.max(1, Math.round(days / 7));
  const fill: Record<string, string> = {
    name: horse.name,
    He: p.He,
    he: p.he,
    him: p.him,
    his: p.his,
    track,
    race: race ? `the ${race.name}` : "that race",
    weeks: String(weeks),
    s: weeks === 1 ? "" : "s",
  };
  const say = (fork: string, lines: readonly string[]) => pick(rng.fork(fork), lines, fill);
  const won = run.position === 1;
  const close = !won && run.lengths_behind <= 1.5;
  const result = won
    ? say("result", W.WON)
    : close
      ? say("result", W.CLOSE)
      : run.position <= 3
        ? say("result", W.PLACED)
        : run.lengths_behind >= 8
          ? say("result", W.BEATEN)
          : say("result", W.MIDDLE);
  // What the form book saw, in the yard's words.
  const ph = run.phrase;
  const sawKey = ph.includes("ran green")
    ? "green"
    : ph.includes("pulled hard")
      ? "pulled"
      : ph.includes("short of room")
        ? "blocked"
        : ph.includes("too soon")
          ? "soon"
          : ph.includes("too late")
            ? "late"
            : ph.includes("slowly away")
              ? "slow"
              : ph.includes("weakened") || ph.includes("faded")
                ? "faded"
                : null;
  const saw = sawKey ? ` ${say("saw", W.SAW[sawKey] ?? [])}` : "";
  const learned = run.staff_note ? ` ${run.staff_note}` : "";
  const morning =
    s.fatigue < 35
      ? say("morning", W.FRESH_MORNING)
      : s.fatigue < AFTERMATH.tiredAbove
        ? say("morning", W.TIRED_MORNING)
        : say("morning", W.SPENT_MORNING);
  const fresh =
    s.freshness >= 75 ? say("fresh", W.LIVELY) : s.freshness < 45 ? say("fresh", W.STALE) : "";
  const brought = run.fitness_change >= 4 ? say("fit", W.BROUGHT_ON) : "";
  const ready = days <= 7 ? say("ready", W.READY_SOON) : say("ready", W.READY_WEEKS);
  const life = rng.fork("life-roll").next() < 0.35 ? ` ${say("life", W.YARD_LIFE)}` : "";
  const paragraphs = [`${result}${saw}${learned}`, `${morning}${fresh}${brought}${life}`, ready];
  const target = s.plan?.target_race_id
    ? world.races.find((r) => r.id === s.plan?.target_race_id)
    : undefined;
  let suggestion: Suggestion | null = null;
  if (target) {
    paragraphs.push(pick(rng.fork("aim"), W.AIM_STILL, { ...fill, target: target.name }));
  } else {
    suggestion = suggestTarget(world, horse, date);
    if (suggestion) {
      paragraphs.push(
        `${say("suggest", W.SUGGEST)} the ${suggestion.race.name} at ${suggestion.track} on ${dayWords(suggestion.date)}, £${Math.round(suggestion.race.prize_fund).toLocaleString("en-GB")}: ${suggestion.why}.`,
      );
    }
  }
  const voice = yardVoice(world);
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject: won
      ? `${horse.name} after the win at ${track}`
      : `How ${horse.name} came out of ${track}`,
    body: `${paragraphs.join("\n\n")}${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: suggestion?.race.id ?? null,
    horse_id: horse.id,
    actions: suggestion ? [AIM_ACTION] : [],
    read_at: null,
  };
}

/** The tick's step: a report for every run of ours two days ago, horse still sound. */
export function raceAftermath(world: World, date: IsoDate): World {
  if (world.player_stable_id === null) return world;
  const ranOn = addDays(date, -AFTERMATH.afterDays);
  const runs = world.runs.filter((r) => r.date === ranOn && r.stable_id === world.player_stable_id);
  if (runs.length === 0) return world;
  let w = world;
  for (const run of runs) {
    const horse = w.horses.find((h) => h.id === run.horse_id);
    // An injured horse has the vet's and the assistant's notes already.
    if (horse?.status !== "in_training" || horse.stable_id !== world.player_stable_id) continue;
    const note = aftermathNote(w, horse, run, date);
    if (note) w = { ...w, messages: [...w.messages, note] };
  }
  return w;
}

/** The player takes the suggestion: the horse is aimed at the race and the button goes. */
export function acceptAim(world: World, messageId: string): World {
  const m = world.messages.find((x) => x.id === messageId);
  if (!m?.actions.includes(AIM_ACTION) || !m.race_id || !m.horse_id) return world;
  const aimed = setTarget(world, m.horse_id, m.race_id);
  const race = aimed.races.find((r) => r.id === m.race_id);
  return {
    ...aimed,
    messages: aimed.messages.map((x) =>
      x.id === messageId
        ? {
            ...x,
            actions: x.actions.filter((a) => a !== AIM_ACTION),
            body: `${x.body}\n\nAimed at the ${race?.name ?? "race"}.`,
          }
        : x,
    ),
  };
}
