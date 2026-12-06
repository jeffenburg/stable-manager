import { updateEstimate } from "../perception/learn";
import { simulateRace } from "../racing/engine";
import { nextMessageId } from "../racing/messages";
import { createRng } from "../rng";
import {
  type Course,
  type Horse,
  type IsoDate,
  type Message,
  RACE_EVENT,
  type Race,
  type RaceLog,
  type RaceSetup,
  type RunnerSetup,
  type Staff,
  type TrueAttributes,
  type WorkGallop,
  type World,
} from "../schema";
import { marginWords } from "../season/review";

/**
 * Watching the gallops (DESIGN.md §6 "Watching your horses on the gallops"; built and reworked
 * 5 Dec 2026): a window onto the yard's own work. On a morning when two or more of ours did
 * Work or Strong work, their gallop is run by the race engine, each in its own lane, with each
 * horse's class showing in how easily it travels; watching it sharpens the yard's read and
 * brings the work rider's verdict. Nothing else changes: the work was done. Deterministic from
 * the seed, the day and the horses. Pure.
 */
export const GALLOP = {
  minHorses: 2,
  /** Three at most: near side, middle and far side, each in its own lane. */
  maxHorses: 3,
  /** The trip by the work's gallop: sprint work five furlongs, uphill six, sustained seven. */
  trip: { sprint: 5, uphill: 6, sustained: 7 } as Record<WorkGallop, number>,
  pace: {
    /** Work: a half-speed, the riders keeping them close, every gap closed to six-tenths. */
    half_speed: { show: 0.5, close: 0.6, ease: 82, obsSd: 15, label: "Half-speed" },
    /** Strong work: a gallop, let down; the good one draws clear. */
    gallop: { show: 1, close: 1, ease: 65, obsSd: 11, label: "Gallop" },
  },
  /** Energy left at the top falls by this much for each point of class below the lot's best. */
  easePerPoint: 4,
  /** Under this much left at the top the rider is at work from halfway; under the second, in the last furlong. */
  driveFromHalfway: 45,
  driveLate: 60,
} as const;

export type GallopPace = keyof typeof GALLOP.pace;

/** A lot up the gallop: the horses in it (by id), the pace from their work, the trip. */
export interface GallopLot {
  id: string;
  horse_ids: string[];
  pace: GallopPace;
  trip: number;
  /** Every horse in it has been watched today. */
  watched: boolean;
}

/**
 * The lanes up the gallop, by how many go: slot 0 is the far side, 15 nearest the watcher. Close
 * together (5 Dec 2026, "the runners go together, not opposite sides of the track"): upsides.
 */
const LANES: Record<number, ReadonlyArray<readonly [string, number]>> = {
  2: [
    ["Near side", 10],
    ["Far side", 5],
  ],
  3: [
    ["Near side", 11],
    ["Middle", 8],
    ["Far side", 5],
  ],
};

/** The lane names by runner index, for the view and the verdict. */
export function laneNames(count: number): string[] {
  return (LANES[count] ?? []).map(([name]) => name);
}

/** Split a level's horses into lots of two or three: four go as two and two. */
function lotsOf(ids: string[]): string[][] {
  const out: string[][] = [];
  let rest = [...ids];
  while (rest.length >= GALLOP.minHorses) {
    const take = rest.length === 4 ? 2 : Math.min(GALLOP.maxHorses, rest.length);
    out.push(rest.slice(0, take));
    rest = rest.slice(take);
  }
  return out;
}

/**
 * This morning's gallops: ours that did Work or Strong work today (the tick keeps it), by
 * level, two or three to a lot; the trip is the lot's commonest gallop.
 */
export function gallopLots(world: World, date: IsoDate = world.current_date): GallopLot[] {
  const playerId = world.player_stable_id;
  if (!playerId) return [];
  const worked = world.horses
    .filter(
      (h) =>
        h.stable_id === playerId &&
        h.state.worked?.date === date &&
        (h.state.worked.kind === "work" || h.state.worked.kind === "strong_work"),
    )
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const out: GallopLot[] = [];
  for (const [kind, pace] of [
    ["work", "half_speed"],
    ["strong_work", "gallop"],
  ] as const) {
    const level = worked.filter((h) => h.state.worked?.kind === kind);
    for (const ids of lotsOf(level.map((h) => h.id))) {
      const gallops = ids.map(
        (id) => level.find((h) => h.id === id)?.state.worked?.gallop ?? "sustained",
      );
      const count = (g: WorkGallop) => gallops.filter((x) => x === g).length;
      const commonest = (["sustained", "uphill", "sprint"] as const).reduce((best, g) =>
        count(g) > count(best) ? g : best,
      );
      out.push({
        id: `${date}:${kind}:${ids.join(",")}`,
        horse_ids: ids,
        pace,
        trip: GALLOP.trip[commonest],
        watched: ids.every((id) => level.find((h) => h.id === id)?.state.last_gallop === date),
      });
    }
  }
  return out;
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
    distances_f: [5, 6, 7],
    straight_length_f: 7,
    stiffness: 4,
    tightness: 1,
    pace_bias: 0,
    traffic_risk: 1,
    ground_sensitivity: 2,
    draw_bias: [],
  } as Course;
}

/** The pace pulls each horse's ability toward the group's: a half-speed shows half the gap. */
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

/** A horse's class for the gallop: about a pound of rating a point (seed 42, r 0.87). */
function classOf(t: TrueAttributes): number {
  return 0.35 * t.speed + 0.3 * t.cruising + 0.15 * t.acceleration + 0.2 * t.stamina;
}

/** The engine's input for a gallop of these horses. */
function gallopSetup(
  world: World,
  horses: Horse[],
  trip: number,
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

/**
 * Class shows in how they go (DESIGN.md §6; the user: "you can see a horse absolutely cantering
 * along against one that isn't"): each horse's energy through the gallop falls to what its
 * class against the lot's best leaves it, and the rider is at work on the one that is finding
 * it hard, from halfway or in the last furlong. Each holds its own lane the whole way.
 */
function showClass(log: RaceLog, horses: Horse[], pace: GallopPace): RaceLog {
  const n = log.runners.length;
  const S = log.segments.length;
  const lanes = LANES[n] ?? [];
  const classes = log.runners.map((id) => {
    const h = horses.find((x) => x.id === id);
    return h ? classOf(h.true_attributes) : 0;
  });
  const best = Math.max(...classes);
  const energy = [...log.energy];
  const event = log.event.map(() => RACE_EVENT.none as number);
  const slot = [...log.slot];
  for (let r = 0; r < n; r++) {
    const gap = best - (classes[r] ?? best);
    const left = Math.round(
      Math.max(8, Math.min(92, GALLOP.pace[pace].ease - GALLOP.easePerPoint * gap)),
    );
    for (let s = 0; s < S; s++) {
      const done = (s + 1) / S;
      energy[r * S + s] = Math.round(100 - (100 - left) * done ** 1.5);
      const drive =
        left < GALLOP.driveFromHalfway ? done > 0.5 : left < GALLOP.driveLate ? s === S - 1 : false;
      if (drive) event[r * S + s] = RACE_EVENT.kicked;
      slot[r * S + s] = lanes[r]?.[1] ?? slot[r * S + s] ?? 8;
    }
  }
  return { ...log, energy, event, slot };
}

const she = (h: Horse) => h.sex === "filly" || h.sex === "mare";

/** One line on a horse's gallop from where it finished and how it travelled. */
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
  const travel =
    energy >= 70
      ? "cantering all the way"
      : energy >= 55
        ? "travelling well"
        : energy >= GALLOP.driveFromHalfway
          ? "pushed out at the end"
          : "off the bridle from halfway";
  if (place === 1) {
    if (energy >= 55)
      return ahead < 0.3
        ? `${h.name} upsides at the top, ${travel}; never came off the bridle.`
        : `${h.name} came up the gallop ${marginWords(ahead)} clear, ${travel}. ${pace === "gallop" ? `Plenty left; I'd not want to be behind ${him} on a racecourse.` : "Hard held."}`;
    return `${h.name} came out on top, but ${he} had to be pushed out to do it.`;
  }
  const gap = behind < 0.3 ? "upsides" : `${marginWords(behind)} down`;
  if (energy >= 55)
    return `${h.name} finished ${gap}, ${travel}; ${he} didn't let ${him}self down.`;
  if (energy < GALLOP.driveFromHalfway)
    return `${h.name} came ${travel} and finished ${gap}. Found it hard.`;
  return `${h.name} kept on, ${gap} at the top, ${travel}. Honest enough.`;
}

export interface GallopResult {
  world: World;
  log: RaceLog;
  /** The work rider's verdict, as the message carries it. */
  report: string;
  /** Each runner's lane, by runner index: "Near side", "Middle", "Far side". */
  lanes: string[];
}

/**
 * Watch a lot of this morning's gallops (DESIGN.md §6): the engine runs them up the gallop as
 * they went, the yard's read of each sharpens by the pace, and the work rider's verdict comes
 * in as a work report. The work was done, so nothing else changes. Null for a lot that did not
 * go this morning or has been watched.
 */
export function watchGallop(
  world: World,
  lotId: string,
  date: IsoDate = world.current_date,
): GallopResult | null {
  const lot = gallopLots(world, date).find((l) => l.id === lotId);
  if (!lot || lot.watched) return null;
  const field = lot.horse_ids.map((id) => world.horses.find((h) => h.id === id) as Horse);
  const setup = gallopSetup(world, field, lot.trip, lot.pace, date);
  if (!setup) return null;
  const seed = `${world.seed}/gallop:${lot.id}`;
  const log = showClass(
    closeUp(simulateRace(setup, seed), GALLOP.pace[lot.pace].close),
    field,
    lot.pace,
  );
  const lanes = laneNames(field.length);
  const rng = createRng(`${seed}/learn`);
  const spec = GALLOP.pace[lot.pace];
  const S = log.segments.length;
  const order = log.result.order;
  const lines = order.map((runnerIndex, place) => {
    const h = field.find((x) => x.id === log.runners[runnerIndex]) as Horse;
    const behind = log.result.lengths_behind[place] ?? 0;
    const ahead = place === 0 ? (log.result.lengths_behind[1] ?? 0) : 0;
    const energy = log.energy[runnerIndex * S + (S - 1)] ?? 50;
    return `${lanes[runnerIndex] ?? "Upsides"}: ${verdictLine(h, place + 1, behind, ahead, energy, lot.pace)}`;
  });
  const changed = new Map<string, Horse>();
  for (const h of field) {
    const p = h.perceived_attributes;
    const t = h.true_attributes;
    const r = rng.fork(h.id);
    const next = { ...p };
    for (const k of ["speed", "stamina", "cruising", "acceleration"] as const)
      next[k] = updateEstimate(p[k], t[k], spec.obsSd, r.fork(k), 3, 1, 100);
    changed.set(h.id, {
      ...h,
      perceived_attributes: next,
      state: { ...h.state, last_gallop: date },
    });
  }
  const staff = world.people.filter(
    (p): p is Staff => p.role === "staff" && p.stable_id === world.player_stable_id,
  );
  const rider =
    staff.find((p) => p.attributes.staff_role === "work_rider") ??
    staff.find((p) => p.attributes.staff_role === "head_lad");
  const words = `${spec.label} over ${lot.trip} furlongs up the gallop.`;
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
    lanes,
  };
}
