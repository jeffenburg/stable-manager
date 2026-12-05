import { names as defaultNames } from "@stable/content";
import { emptyFlow, type MoneyFlow, move } from "../money/money";
import { horseEarnings } from "../racing/earnings";
import { withdrawEntry } from "../racing/entries";
import { nextMessageId, yardVoice } from "../racing/messages";
import { createRng } from "../rng";
import type { Horse, IsoDate, Message, World } from "../schema";
import { racingAge } from "../time/date";

/**
 * Retirements (DESIGN.md §11 "Retirement", brief 6.4 step 5; 5 Dec 2026). A retired horse keeps
 * its record and leaves its yard; the good ones go to stud or the paddocks (and later into the
 * roster and the dams), the rest to new lives by kind. The AI yards retire on 15 November and at
 * once on a severe injury; the player's horses are only ever advised.
 */
export const RETIRE = {
  /** The day of the AI yards' pass and the player's advice. */
  on: "11-15",
  /** Every horse this old or older goes. */
  maxAge: 9,
  /** The chance an AI horse goes at each age, three to eight, before its ability is counted. */
  base: { 3: 0.18, 4: 0.25, 5: 0.32, 6: 0.42, 7: 0.55, 8: 0.7 } as Record<number, number>,
  /** Ability's say: × clamp(abilityTop − (rating − abilityCentre) / abilitySpan, low, high). */
  abilityCentre: 55,
  abilitySpan: 60,
  abilityTop: 1.5,
  abilityLow: 0.5,
  abilityHigh: 1.8,
  /** A horse of three or more that has never run. */
  unracedFactor: 1.8,
  /** The usual age a yard thinks of retiring, by the type it reads. */
  usualAge: { early: 6, normal: 7, late: 8 } as const,
  /** Residual value of one owned outright: a share of its value, more for a stud prospect. */
  residual: 0.1,
  residualStud: 0.25,
  residualMin: 500,
  /** A horse of note: a Group winner, or rated this or more. */
  noteRating: 100,
  /** A filly or mare to the paddocks: a Group or Listed win, or rated this or more. */
  paddocksRating: 90,
  /** A stallion prospect: a Group 1 winner rated this or more (5 Dec 2026: stud is for the cream). */
  studRating: 115,
  /** The cream, who may go to stud at three: rated this or more, or this many Group 1 wins. */
  creamRating: 120,
  creamG1s: 2,
  /** The chance a stallion prospect goes at each age (three for the cream only); five or more, all. */
  studAt: { 3: 0.5, 4: 0.75 } as Record<number, number>,
  /** The chance a filly or mare bound for the paddocks goes at each age; never at three, six or more all. */
  paddocksAt: { 4: 0.4, 5: 0.75 } as Record<number, number>,
} as const;

export const RETIRE_ACTION = "retire";
export const KEEP_ACTION = "keep";

type Retirement = NonNullable<Horse["retirement"]>;
type Destination = Retirement["destination"];
type Reason = Retirement["reason"];

function mark(h: Horse): number | null {
  return h.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null;
}

function patternWins(h: Horse): { group: number; group1: number; listed: number } {
  const p = h.state.handicap_marks.find((m) => m.code === "flat")?.pattern_wins;
  return {
    group: (p?.group1 ?? 0) + (p?.group2 ?? 0) + (p?.group3 ?? 0),
    group1: p?.group1 ?? 0,
    listed: p?.listed ?? 0,
  };
}

/** The cream of the stallion prospects: too valuable to race on, so they may go at three. */
export function isCream(h: Horse): boolean {
  const p = patternWins(h);
  return (
    breedingDestination(h) === "stud" &&
    ((mark(h) ?? 0) >= RETIRE.creamRating || p.group1 >= RETIRE.creamG1s)
  );
}

function isFemale(h: Horse): boolean {
  return h.sex === "filly" || h.sex === "mare";
}

/** A horse of note: the paper writes when it goes. */
export function ofNote(h: Horse): boolean {
  return patternWins(h).group > 0 || (mark(h) ?? 0) >= RETIRE.noteRating;
}

/**
 * Stud for a stallion prospect, a colt or horse with a Group 1 win rated 115 or more; the
 * paddocks for a good filly or mare. Every other Group winner races on (5 Dec 2026).
 */
export function breedingDestination(h: Horse): "stud" | "paddocks" | null {
  const p = patternWins(h);
  if (
    (h.sex === "colt" || h.sex === "horse") &&
    p.group1 > 0 &&
    (mark(h) ?? 0) >= RETIRE.studRating
  )
    return "stud";
  if (isFemale(h) && (p.group > 0 || p.listed > 0 || (mark(h) ?? 0) >= RETIRE.paddocksRating))
    return "paddocks";
  return null;
}

const STUD_SUFFIX = ["Park Stud", "House Stud", "Stud", "Manor Stud", "Farm"];
const HUNTS = [
  "the Quorn",
  "the Beaufort",
  "the Pytchley",
  "the Belvoir",
  "the Cottesmore",
  "the Heythrop",
];

/** Where a retiring horse goes, and the line that says so. */
export function destinationFor(h: Horse, seed: string): { destination: Destination; note: string } {
  const rng = createRng(`${seed}/destination:${h.id}`);
  const breeding = breedingDestination(h);
  const place = () =>
    `${defaultNames.last[rng.int(0, defaultNames.last.length - 1)] ?? "Hartley"} ${STUD_SUFFIX[rng.int(0, STUD_SUFFIX.length - 1)]}`;
  if (breeding === "stud") return { destination: "stud", note: `retired to stud at ${place()}` };
  if (breeding === "paddocks")
    return {
      destination: "paddocks",
      note: `retired to the paddocks at ${place()} as a broodmare`,
    };
  const options: ReadonlyArray<readonly [Destination, string]> = isFemale(h)
    ? [
        ["home", "found a new home as a hack"],
        ["eventing", "gone to a new life in eventing"],
        ["riding", "retrained as a riding horse"],
        ["home", "gone to a hobby breeder"],
      ]
    : h.sex === "gelding"
      ? [
          ["hunting", `to be hunted with ${HUNTS[rng.int(0, HUNTS.length - 1)]}`],
          ["pointing", "gone point-to-pointing"],
          ["eventing", "gone to a new life in eventing"],
          ["showjumping", "retrained as a show-jumper"],
          ["polo", "gone to play polo"],
          ["riding", "retrained as a riding horse"],
        ]
      : [
          ["home", "gelded and found a new home"],
          ["eventing", "gone to a new life in eventing"],
          ["riding", "retrained as a riding horse"],
        ];
  const [destination, note] = options[rng.int(0, options.length - 1)] ?? [
    "home",
    "found a new home",
  ];
  return { destination, note };
}

function round(x: number): number {
  return Math.round(x);
}

/** "18 runs, 4 wins, £61,200" */
export function careerLine(world: World, h: Horse): string {
  const runs = world.runs.filter((r) => r.horse_id === h.id);
  const record = h.state.handicap_marks.find((m) => m.code === "flat");
  const starts = Math.max(runs.length, record?.runs_count ?? 0);
  const wins = Math.max(runs.filter((r) => r.position === 1).length, record?.wins ?? 0);
  const money = horseEarnings(world, h.id);
  return `${starts} ${starts === 1 ? "run" : "runs"}, ${wins} ${wins === 1 ? "win" : "wins"}${money > 0 ? `, £${round(money).toLocaleString("en-GB")}` : ""}`;
}

/** The best day of a horse in this world's records: its best placing, the richest race on ties. */
function bestDay(world: World, h: Horse): string | null {
  const races = new Map(world.races.map((r) => [r.id, r]));
  const runs = world.runs
    .filter((r) => r.horse_id === h.id)
    .sort(
      (a, b) =>
        a.position - b.position ||
        (races.get(b.race_id)?.prize_fund ?? 0) - (races.get(a.race_id)?.prize_fund ?? 0),
    );
  const best = runs[0];
  const race = best ? races.get(best.race_id) : undefined;
  if (!best || !race) return null;
  const tracks = new Map(world.tracks.map((t) => [t.id, t.name]));
  const where = (tracks.get(race.track_id) ?? "").replace(/ \(.*\)$/, "");
  return best.position === 1
    ? `winning the ${race.name} at ${where}`
    : `${["", "", "second", "third", "fourth"][best.position] ?? `${best.position}th`} in the ${race.name} at ${where}`;
}

/**
 * Retire a horse (DESIGN.md §11): it keeps its record and leaves its yard; its entries are
 * withdrawn; one of ours gets the stand-in's farewell, and one owned outright returns a small
 * residual value. Pure apart from `flow`.
 */
export function retireHorse(
  world: World,
  horseId: string,
  date: IsoDate,
  reason: Reason,
  flow: MoneyFlow = emptyFlow(),
): World {
  const horse = world.horses.find((h) => h.id === horseId);
  if (!horse || horse.status === "retired") return world;
  let w = world;
  for (const e of w.entries) {
    if (e.horse_id !== horseId || e.withdrawn_reason !== null) continue;
    const race = w.races.find((r) => r.id === e.race_id);
    if (race?.status === "run" || race?.status === "abandoned") continue;
    const r = withdrawEntry(w, e.id);
    if (r.ok) w = r.world;
  }
  const { destination, note } = destinationFor(horse, w.seed);
  const playerId = w.player_stable_id;
  const ours = horse.stable_id !== null && horse.stable_id === playerId;
  const stable = w.stables.find((s) => s.id === horse.stable_id);
  w = {
    ...w,
    horses: w.horses.map((h) =>
      h.id === horseId
        ? {
            ...h,
            status: "retired" as const,
            stable_id: null,
            state: { ...h.state, regime: undefined, listed_at: undefined, plan: undefined },
            retirement: { date, reason, destination, note, from_stable: horse.stable_id },
          }
        : h,
    ),
  };
  if (ours && stable) {
    const outright = horse.owner_id === stable.trainer_person;
    if (outright) {
      const share =
        destination === "stud" || destination === "paddocks"
          ? RETIRE.residualStud
          : RETIRE.residual;
      const amount = Math.max(RETIRE.residualMin, round(horse.value * share));
      w = move(
        w,
        {
          stable_id: stable.id,
          date,
          category: "bloodstock",
          amount,
          note: `${horse.name} retired: ${note}`,
        },
        flow,
      );
    }
    w = { ...w, messages: [...w.messages, farewell(w, horse, note, date, outright)] };
  }
  return w;
}

function farewell(
  world: World,
  horse: Horse,
  note: string,
  date: IsoDate,
  outright: boolean,
): Message {
  const voice = yardVoice(world);
  const she = isFemale(horse);
  const best = bestDay(world, horse);
  const paragraphs = [
    `${horse.name} left us this morning: ${note}.`,
    `${careerLine(world, horse)}${best ? `, and the best of it ${best}` : ""}.`,
    outright
      ? `${she ? "She" : "He"} was ours, so what ${she ? "she" : "he"} fetched is in the account.`
      : `${she ? "She's" : "He's"} gone home to ${she ? "her" : "his"} owner first.`,
    `The box will feel empty for a while.`,
  ];
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id as string,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject: `${horse.name} has retired`,
    body: `${paragraphs.join("\n\n")}${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: horse.id,
    actions: [],
    read_at: null,
  };
}

/** The chance an AI horse of this age and rating is retired at the November pass. */
export function retireChance(h: Horse, date: IsoDate): number {
  const age = racingAge(h.dob, date);
  if (age >= RETIRE.maxAge) return 1;
  const base = RETIRE.base[age] ?? 0;
  if (base === 0) return 0;
  const runs = h.state.handicap_marks.find((m) => m.code === "flat")?.runs_count ?? 0;
  if (runs === 0) return Math.min(1, base * RETIRE.unracedFactor);
  const r = mark(h) ?? 45;
  const f = Math.min(
    RETIRE.abilityHigh,
    Math.max(
      RETIRE.abilityLow,
      RETIRE.abilityTop - (r - RETIRE.abilityCentre) / RETIRE.abilitySpan,
    ),
  );
  return Math.min(1, base * f);
}

/** A good horse's time to go to stud or the paddocks, regardless of the chance above. */
function breedingDue(h: Horse, age: number, rng: ReturnType<typeof createRng>): boolean {
  const dest = breedingDestination(h);
  if (dest === "stud") {
    if (age >= 5) return true;
    if (age === 3 && !isCream(h)) return false;
    return rng.next() < (RETIRE.studAt[age] ?? 0);
  }
  if (dest === "paddocks") return age >= 6 || rng.next() < (RETIRE.paddocksAt[age] ?? 0);
  return false;
}

/**
 * Whether the yard would advise retiring one of ours: the cream with the studs asking, past
 * its usual age, or its mark falling.
 */
export function adviseRetirement(h: Horse, date: IsoDate): "stud" | "age" | "form" | null {
  const age = racingAge(h.dob, date);
  if (age >= 3 && isCream(h)) return "stud";
  const curves = h.perceived_attributes.development_curve;
  const read = (["early", "normal", "late"] as const).reduce((a, b) =>
    curves[b] > curves[a] ? b : a,
  );
  if (age >= RETIRE.usualAge[read]) return "age";
  const history = h.state.handicap_marks.find((m) => m.code === "flat")?.history ?? [];
  const year = Number(date.slice(0, 4));
  const at = (y: number) => {
    const upTo = history.filter((c) => Number(c.date.slice(0, 4)) <= y);
    return upTo[upTo.length - 1]?.to ?? null;
  };
  const now = at(year);
  const last = at(year - 1);
  const before = at(year - 2);
  if (now !== null && last !== null && before !== null && now < last && last < before)
    return "form";
  return null;
}

/**
 * 15 November (DESIGN.md §11): the AI yards retire by age and ability, and their good ones to
 * stud and the paddocks; the stand-in writes about any of ours past its time, with Retire and
 * Keep going. Deterministic from `${seed}/retire:${year}:${id}`.
 */
export function retirementPass(world: World, date: IsoDate): World {
  if (date.slice(5) !== RETIRE.on) return world;
  const year = date.slice(0, 4);
  const playerId = world.player_stable_id;
  let w = world;
  for (const h of world.horses) {
    if (h.status === "retired" || h.status === "yearling" || h.stable_id === null) continue;
    if (h.stable_id === playerId) continue;
    const rng = createRng(`${world.seed}/retire:${year}:${h.id}`);
    const age = racingAge(h.dob, date);
    const breeding = breedingDestination(h);
    const go = breeding
      ? breedingDue(h, age, rng.fork("breeding"))
      : rng.next() < retireChance(h, date);
    if (go || age >= RETIRE.maxAge) {
      w = retireHorse(w, h.id, date, age >= RETIRE.maxAge || breeding ? "age" : "form");
    }
  }
  if (playerId) {
    for (const h of w.horses) {
      if (h.stable_id !== playerId || h.status === "retired" || h.status === "yearling") continue;
      const why = adviseRetirement(h, date);
      if (why) w = { ...w, messages: [...w.messages, advice(w, h, why, date)] };
    }
  }
  return w;
}

function advice(world: World, h: Horse, why: "stud" | "age" | "form", date: IsoDate): Message {
  const voice = yardVoice(world);
  const she = isFemale(h);
  const age = racingAge(h.dob, date);
  const breeding = breedingDestination(h);
  const body = [
    why === "stud"
      ? `The studs will be asking about ${h.name}. ${careerLine(world, h)}, and a horse like that is worth more at stud than anything he can win now; one bad day on the track takes a fortune off his value.`
      : why === "age"
        ? `${h.name}'s ${age} now, and we both know what that means: ${she ? "she" : "he"}'s past the age ${she ? "her" : "his"} sort usually go on to.`
        : `${h.name}'s mark has come down two seasons running. I don't think that's the handicapper being unkind.`,
    why === "stud"
      ? "Some would race him on for one more big day. Most would take the stud's offer while he's sound."
      : breeding === "stud"
        ? "With a Group 1 to his name he'd stand at stud; better to go while the record's bright."
        : breeding === "paddocks"
          ? "With her record she'd make a broodmare; that's a better future than running down the ratings."
          : `${careerLine(world, h)}. Retire ${she ? "her" : "him"} while ${she ? "she's" : "he's"} sound and ${she ? "she'll" : "he'll"} have a good life after.`,
    "Your call. Keep going and I'll train on as usual.",
  ];
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id as string,
    date,
    kind: "yard_note",
    from_person: voice?.id ?? null,
    subject:
      why === "stud"
        ? `${h.name}: the studs are asking`
        : `${h.name}: time to think about retiring?`,
    body: `${body.join("\n\n")}${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: h.id,
    actions: [RETIRE_ACTION, KEEP_ACTION],
    read_at: null,
  };
}

/** The player's answer to the advice: Retire, or Keep going. Closes the message's actions. */
export function answerRetirement(
  world: World,
  messageId: string,
  decision: "retire" | "keep",
  date: IsoDate,
  flow: MoneyFlow = emptyFlow(),
): World {
  const message = world.messages.find((m) => m.id === messageId);
  if (!message || !message.actions.includes(RETIRE_ACTION) || !message.horse_id) return world;
  let w = world;
  if (decision === "retire") w = retireHorse(w, message.horse_id, date, "player", flow);
  const note = decision === "retire" ? "Retired." : "Kept going.";
  return {
    ...w,
    messages: w.messages.map((m) =>
      m.id === messageId
        ? { ...m, actions: [], body: `${m.body}\n\n${note}`, read_at: m.read_at ?? date }
        : m,
    ),
  };
}

/** The AI yards retire a horse at once on a severe injury: severity five, or four at seven or more. */
export function injuryRetirements(world: World, date: IsoDate): World {
  let w = world;
  for (const h of world.horses) {
    if (h.status !== "injured" || h.stable_id === null || h.stable_id === world.player_stable_id)
      continue;
    const worst = h.state.injuries.reduce((m, i) => Math.max(m, i.severity), 0);
    const age = racingAge(h.dob, date);
    if (worst >= 5 || (worst >= 4 && age >= 7)) w = retireHorse(w, h.id, date, "injury");
  }
  return w;
}

/** Retired horses of ours, latest first (Office → History). */
export function ourRetired(world: World): Horse[] {
  const playerId = world.player_stable_id;
  return world.horses
    .filter((h) => h.retirement && h.retirement.from_stable === playerId && playerId !== null)
    .sort((a, b) => (b.retirement?.date ?? "").localeCompare(a.retirement?.date ?? ""));
}
