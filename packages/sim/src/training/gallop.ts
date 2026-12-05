import { updateEstimate } from "../perception/learn";
import { simulateRace } from "../racing/engine";
import { nextMessageId } from "../racing/messages";
import { createRng } from "../rng";
import type {
  Course,
  Horse,
  IsoDate,
  Message,
  Race,
  RaceLog,
  RaceSetup,
  RunnerSetup,
  Staff,
  TrueAttributes,
  World,
} from "../schema";
import { marginWords } from "../season/review";
import { daysBetween } from "../time/date";

/**
 * Watching your horses on the gallops (DESIGN.md §6; decided and built 5 Dec 2026): two to four
 * of ours worked together upsides at a chosen trip and pace, run by the race engine on a
 * gallop of its own, watched in the race view, and read by the work rider. Once a week per
 * horse. Deterministic from the seed, the day and the horses. Pure.
 */
export const GALLOP = {
  minHorses: 2,
  /** Three at most: near side, middle and far side, each in its own lane (5 Dec 2026). */
  maxHorses: 3,
  trips: [5, 6, 7] as const,
  /** A horse gallops once in this many days. */
  everyDays: 7,
  /** Too tired to gallop at this fatigue or more. */
  tiredAt: 70,
  /** Not with a run in this many days. */
  runningWithin: 2,
  pace: {
    canter: {
      show: 0.25,
      close: 0.3,
      fatigue: 3,
      fitness: 0.3,
      freshness: 0,
      obsSd: 22,
      label: "Canter",
    },
    half_speed: {
      show: 0.5,
      close: 0.6,
      fatigue: 7,
      fitness: 0.8,
      freshness: -0.5,
      obsSd: 15,
      label: "Half-speed",
    },
    gallop: {
      show: 1,
      close: 1,
      fatigue: 14,
      fitness: 1.5,
      freshness: -2,
      obsSd: 11,
      label: "Gallop",
    },
  },
} as const;

export type GallopPace = keyof typeof GALLOP.pace;

/** The lanes up the gallop, by how many go: slot 0 is the far side, 15 nearest the watcher. */
const LANES: Record<number, ReadonlyArray<readonly [string, number]>> = {
  2: [
    ["Near side", 12],
    ["Far side", 3],
  ],
  3: [
    ["Near side", 13],
    ["Middle", 8],
    ["Far side", 2],
  ],
};

/** Each horse holds its lane the whole way: upsides, told apart by where they are. */
function inLanes(log: RaceLog): RaceLog {
  const lanes = LANES[log.runners.length] ?? [];
  const S = log.segments.length;
  const slot = log.slot.map((v, cell) => lanes[Math.floor(cell / S)]?.[1] ?? v);
  return { ...log, slot };
}

/** The lane names by runner index, for the view and the verdict. */
export function laneNames(count: number): string[] {
  return (LANES[count] ?? []).map(([name]) => name);
}
export type GallopTrip = (typeof GALLOP.trips)[number];

/** Why a horse of ours cannot gallop today, or null when it can. */
export function gallopProblem(world: World, horse: Horse, date: IsoDate): string | null {
  if (horse.stable_id === null || horse.stable_id !== world.player_stable_id)
    return "not one of ours";
  if (horse.status === "yearling") return "still being broken in";
  if (horse.status === "injured") return "injured";
  if (horse.status !== "in_training") return "not in training";
  if (horse.state.regime?.kind === "turned_out") return "turned out";
  if (horse.state.fatigue >= GALLOP.tiredAt) return "too tired";
  const last = horse.state.last_gallop;
  if (last && daysBetween(last, date) < GALLOP.everyDays) {
    const days = GALLOP.everyDays - daysBetween(last, date);
    return `galloped this week (again in ${days} ${days === 1 ? "day" : "days"})`;
  }
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const races = new Map(world.races.map((r) => [r.id, r]));
  for (const e of world.entries) {
    if (e.horse_id !== horse.id || e.withdrawn_reason !== null || !e.declared) continue;
    const race = races.get(e.race_id);
    const d = race ? fixtures.get(race.fixture_id) : undefined;
    if (race?.status !== "run" && d && d >= date && daysBetween(date, d) <= GALLOP.runningWithin)
      return "runs in the next two days";
  }
  return null;
}

/** The gallop itself: a straight, stiff strip of turf up the hill, no draw, no traffic. */
function gallopCourse(trackId: string): Course {
  return {
    id: "gallop",
    track_id: trackId,
    name: "The gallops",
    code: "flat",
    surface: "turf",
    handedness: "straight",
    distances_f: [...GALLOP.trips],
    straight_length_f: 7,
    stiffness: 4,
    tightness: 1,
    pace_bias: 0,
    traffic_risk: 1,
    ground_sensitivity: 2,
    draw_bias: [],
  } as Course;
}

/** The pace pulls each horse's ability toward the group's: a canter shows a quarter of the gap. */
function atPace(t: TrueAttributes, mean: TrueAttributes, show: number): TrueAttributes {
  const pull = (k: "speed" | "stamina" | "cruising" | "acceleration") =>
    Math.round((mean[k] + (t[k] - mean[k]) * show) * 100) / 100;
  return {
    ...t,
    speed: pull("speed"),
    stamina: pull("stamina"),
    cruising: pull("cruising"),
    acceleration: pull("acceleration"),
  };
}

export interface GallopResult {
  world: World;
  log: RaceLog;
  /** The work rider's verdict, as the message carries it. */
  report: string;
  /** For the view: the gallop's course and the horses in log order. */
  course: Course;
  /** Each runner's lane, by runner index: "Near side", "Middle", "Far side". */
  lanes: string[];
}

/** The engine's input for a gallop of these horses. */
function gallopSetup(
  world: World,
  horses: Horse[],
  trip: GallopTrip,
  pace: GallopPace,
  date: IsoDate,
): RaceSetup | null {
  const template = world.races[0];
  const jockey = world.people.find((p) => p.role === "jockey");
  if (!template || jockey?.role !== "jockey") return null;
  const course = gallopCourse(template.track_id);
  const race: Race = {
    ...template,
    id: `gallop_${date}`,
    name: "The gallops",
    distance_f: trip,
    course_id: course.id,
    pattern_level: null,
    prize_fund: 0,
    status: "declared",
  };
  const keys = ["speed", "stamina", "cruising", "acceleration"] as const;
  const mean = { ...(horses[0] as Horse).true_attributes };
  for (const k of keys)
    mean[k] = horses.reduce((s, h) => s + h.true_attributes[k], 0) / horses.length;
  // The work riders: everyone's an even rider at the same weight; the horses do the talking.
  const rider = {
    ...jockey.attributes,
    pace_judgement: 60,
    strength: 60,
    tactics: 50,
    big_race_temperament: 60,
    claim: 0 as const,
  };
  const runners: RunnerSetup[] = horses.map((h, i) => ({
    horse_id: h.id,
    number: i + 1,
    true_attributes: atPace(h.true_attributes, mean, GALLOP.pace[pace].show),
    state: h.state,
    weight_lb: 126,
    draw: i + 1,
    jockey_id: jockey.id,
    jockey: rider,
    running_style: h.running_style,
    instructions: "prominent",
    effort: pace === "gallop" ? "all_out" : "normal",
    position: null,
    headgear: [],
  }));
  return { race, course, going: 4, runners };
}

/**
 * The riders hold them together below a gallop: every gap behind the leader closes by the pace's
 * share, in the picture and in the result alike.
 */
function closeUp(log: RaceLog, close: number): RaceLog {
  if (close >= 1) return log;
  const n = log.runners.length;
  const S = log.segments.length;
  const position = [...log.position];
  for (let s = 0; s < S; s++) {
    let lead = 0;
    for (let r = 0; r < n; r++) lead = Math.max(lead, log.position[r * S + s] ?? 0);
    for (let r = 0; r < n; r++) {
      const p = log.position[r * S + s] ?? 0;
      position[r * S + s] = Math.round((lead - (lead - p) * close) * 1000) / 1000;
    }
  }
  return {
    ...log,
    position,
    result: {
      ...log.result,
      lengths_behind: log.result.lengths_behind.map((l) => Math.round(l * close * 100) / 100),
    },
  };
}

const she = (h: Horse) => h.sex === "filly" || h.sex === "mare";

/** One line on a horse's gallop from where it finished and what it had left. */
function verdictLine(
  h: Horse,
  place: number,
  behind: number,
  ahead: number,
  energy: number,
  pace: GallopPace,
): string {
  const he = she(h) ? "she" : "he";
  const him = she(h) ? "her" : "him";
  if (place === 1) {
    if (ahead < 0.3) return `${h.name} just came out on top, but there was nothing in it.`;
    if (energy >= 35)
      return `${h.name} came up the gallop ${marginWords(ahead)} clear, hard held. ${pace === "gallop" ? `Plenty left; I'd not want to be behind ${him} on a racecourse.` : "Never came off the bridle."}`;
    return `${h.name} came up ${marginWords(ahead)} clear, but ${he} had to be pushed out to do it.`;
  }
  const gap = marginWords(behind);
  if (energy >= 35)
    return `${h.name} finished ${gap} down, but still on the bridle; ${he} didn't let ${him}self down.`;
  if (energy < 12)
    return `${h.name} came off the bridle at halfway and finished ${gap} down. Found it hard.`;
  return `${h.name} kept on, ${gap} down at the top. Honest enough.`;
}

/**
 * The gallop (DESIGN.md §6): the engine runs the horses up the gallop; each takes the morning's
 * fatigue and fitness, the yard's read sharpens by the pace, and the work rider's verdict
 * comes in as a work report. Null when the horses cannot go together.
 */
export function runGallop(
  world: World,
  horseIds: readonly string[],
  trip: GallopTrip,
  pace: GallopPace,
  date: IsoDate = world.current_date,
): GallopResult | null {
  const ids = [...new Set(horseIds)].sort();
  if (ids.length < GALLOP.minHorses || ids.length > GALLOP.maxHorses) return null;
  const horses = ids.map((id) => world.horses.find((h) => h.id === id));
  if (horses.some((h) => !h || gallopProblem(world, h, date) !== null)) return null;
  const field = horses as Horse[];
  const setup = gallopSetup(world, field, trip, pace, date);
  if (!setup) return null;
  const seed = `${world.seed}/gallop:${date}:${ids.join(",")}:${trip}:${pace}`;
  const log = inLanes(closeUp(simulateRace(setup, seed), GALLOP.pace[pace].close));
  const lanes = laneNames(field.length);
  const rng = createRng(`${seed}/learn`);
  const spec = GALLOP.pace[pace];
  const S = log.segments.length;
  const order = log.result.order;
  const lines = order.map((runnerIndex, place) => {
    const h = field.find((x) => x.id === log.runners[runnerIndex]) as Horse;
    const behind = log.result.lengths_behind[place] ?? 0;
    const ahead = place === 0 ? (log.result.lengths_behind[1] ?? 0) : 0;
    const energy = log.energy[runnerIndex * S + (S - 1)] ?? 50;
    return `${lanes[runnerIndex] ?? "Upsides"}: ${verdictLine(h, place + 1, behind, ahead, energy, pace)}`;
  });
  const changed = new Map<string, Horse>();
  for (const h of field) {
    const p = h.perceived_attributes;
    const t = h.true_attributes;
    const r = rng.fork(h.id);
    const next = { ...p };
    for (const k of ["speed", "stamina", "cruising", "acceleration"] as const)
      next[k] = updateEstimate(p[k], t[k], spec.obsSd, r.fork(k), 3, 1, 100);
    const s = h.state;
    changed.set(h.id, {
      ...h,
      perceived_attributes: next,
      state: {
        ...s,
        fatigue: Math.min(100, s.fatigue + spec.fatigue),
        fitness: Math.min(100, s.fitness + spec.fitness),
        freshness: Math.max(0, Math.min(100, s.freshness + spec.freshness)),
        last_gallop: date,
      },
    });
  }
  const staff = world.people.filter(
    (p): p is Staff => p.role === "staff" && p.stable_id === world.player_stable_id,
  );
  const rider =
    staff.find((p) => p.attributes.staff_role === "work_rider") ??
    staff.find((p) => p.attributes.staff_role === "head_lad");
  const words = `${spec.label} over ${trip} furlongs up the gallop.`;
  const report = `${words}\n\n${lines.join("\n\n")}${rider ? `\n\n— ${rider.first_name}` : ""}`;
  const names = order.map((i) => field.find((x) => x.id === log.runners[i])?.name ?? "");
  const message: Message = {
    id: nextMessageId(world),
    stable_id: world.player_stable_id as string,
    date,
    kind: "work_report",
    from_person: rider?.id ?? null,
    subject: `On the gallops: ${names.join(", ")}`,
    body: report,
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
  return {
    world: {
      ...world,
      horses: world.horses.map((h) => changed.get(h.id) ?? h),
      messages: [...world.messages, message],
    },
    log,
    report,
    course: setup.course,
    lanes,
  };
}

/** Our horses that could gallop today, and why the others cannot. */
export function gallopRoster(
  world: World,
  date: IsoDate = world.current_date,
): Array<{ horse: Horse; problem: string | null }> {
  return world.horses
    .filter((h) => h.stable_id === world.player_stable_id && h.status !== "retired")
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map((horse) => ({ horse, problem: gallopProblem(world, horse, date) }));
}
