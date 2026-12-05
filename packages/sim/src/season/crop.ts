import { names as defaultNames } from "@stable/content";
import { generateHorse } from "../generate/horse";
import { generateHorseName, takenHorseNames, unnamedTitle } from "../generate/names";
import { ID_PAD, pickArchetype } from "../generate/world";
import { ownerName } from "../money/owners";
import { nextMessageId } from "../racing/messages";
import { createRng, type Rng } from "../rng";
import type { Horse, IsoDate, Message, Owner, World } from "../schema";
import { addDays, racingAge } from "../time/date";

/**
 * The new crop (DESIGN.md §11 "The new crop", brief 6.4 step 3). On 1 September the coming
 * year's yearlings are made; homebreds and private sales reach their yards on 1 November; the
 * sale lots wait for the October sale; each yearling is broken and starts work on its own day
 * between 15 January and 15 March of the year it turns two.
 */
export const CROP = {
  madeOn: "09-01",
  arriveOn: "11-01",
  /** The generated world's two-year-olds per yard: 3,000 horses × 25% ÷ 64 yards. */
  perStable: 11.7,
  homebred: 0.2,
  private: 0.1,
  /** The ten largest AI yards take the private sales. */
  privateYards: 10,
  stallions: 60,
  /** Potential points a sire's grade (in standard units) moves its yearlings by. */
  sireEffect: 2.5,
  /** Breaking in: ready from this date of the year it turns two, over this many days. */
  readyFrom: "01-15",
  readyOverDays: 60,
} as const;

export interface Stallion {
  name: string;
  /** Hidden grade in standard units: better sires cover more mares and get better stock. */
  grade: number;
}

/** The world's stallion roster: sixty of its sire names, graded from the seed. Pure, never stored. */
export function stallionRoster(world: World): Stallion[] {
  const rng = createRng(`${world.seed}/stallions`);
  const pool = [...new Set(world.horses.map((h) => h.sire_text))].sort();
  const roster: Stallion[] = [];
  const used = new Set<number>();
  while (roster.length < Math.min(CROP.stallions, pool.length)) {
    const i = rng.int(0, pool.length - 1);
    if (used.has(i)) continue;
    used.add(i);
    roster.push({ name: pool[i] as string, grade: rng.normal(0, 1) });
  }
  return roster.sort((a, b) => b.grade - a.grade || (a.name < b.name ? -1 : 1));
}

/** How many mares a sire covers: the better, the more. */
function bookWeight(s: Stallion): number {
  return Math.exp(0.6 * s.grade);
}

function pickWeighted<T>(rng: Rng, items: readonly T[], weight: (t: T) => number): T {
  let total = 0;
  for (const t of items) total += weight(t);
  let r = rng.next() * total;
  for (const t of items) {
    r -= weight(t);
    if (r <= 0) return t;
  }
  return items[items.length - 1] as T;
}

function horseNumber(id: string): number {
  return Number(id.replace(/^horse_/, "")) || 0;
}

function owners(world: World): Owner[] {
  return world.people.filter((p): p is Owner => p.role === "owner");
}

/** The yearlings of a crop year (made that September), in id order. */
export function cropOf(world: World, year: number): Horse[] {
  return world.horses.filter(
    (h) => h.crop_route !== undefined && Number(h.dob.slice(0, 4)) === year - 1,
  );
}

/**
 * Make the crop of `year` (DESIGN.md §11): yearlings foaled the spring before, unnamed, no
 * yard, each with its route and its owner. Ids after the world's; the world's arrays sorted.
 */
export function makeCrop(world: World, year: number, date: IsoDate): World {
  const rng = createRng(`${world.seed}/crop:${year}`);
  const count = Math.round(world.stables.length * CROP.perStable);
  const roster = stallionRoster(world);
  const meanGrade =
    roster.reduce((n, s) => n + s.grade * bookWeight(s), 0) /
    roster.reduce((n, s) => n + bookWeight(s), 0);
  const damPool = [...new Set(world.horses.map((h) => h.dam_text))].sort();
  const usedDams = new Set<string>();

  const all = owners(world);
  const breeders = all.filter(
    (o) =>
      (o.attributes.owner_type === "farmer_breeder" || o.attributes.owner_type === "patron") &&
      o.stable_id !== null,
  );
  const consignors = all.filter((o) => o.attributes.owner_type === "farmer_breeder");
  const sizes = new Map<string, number>();
  for (const h of world.horses) {
    if (h.stable_id && h.status !== "retired")
      sizes.set(h.stable_id, (sizes.get(h.stable_id) ?? 0) + 1);
  }
  const bigYards = new Set(
    world.stables
      .filter((s) => s.id !== world.player_stable_id)
      .sort((a, b) => (sizes.get(b.id) ?? 0) - (sizes.get(a.id) ?? 0) || (a.id < b.id ? -1 : 1))
      .slice(0, CROP.privateYards)
      .map((s) => s.id),
  );
  const buyers = all.filter((o) => o.stable_id !== null && bigYards.has(o.stable_id));

  // Routes: the homebreds spread over the breeders, about one each; then the private sales.
  const homebreds = Math.round(count * CROP.homebred);
  const privates = Math.round(count * CROP.private);
  const breederOrder = [...breeders].sort((a, b) => (a.id < b.id ? -1 : 1));
  const shuffled = breederOrder
    .map((o) => ({ o, k: rng.fork(`order:${o.id}`).next() }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.o);

  let next = world.horses.reduce((n, h) => Math.max(n, horseNumber(h.id)), 0) + 1;
  const pad = (n: number) => String(n).padStart(ID_PAD, "0");
  const crop: Horse[] = [];
  for (let i = 0; i < count; i++) {
    const r = rng.fork(`yearling:${i}`);
    const route = i < homebreds ? "homebred" : i < homebreds + privates ? "private" : "sale";
    const owner =
      route === "homebred"
        ? shuffled[i % Math.max(1, shuffled.length)]
        : route === "private"
          ? pickWeighted(r.fork("buyer"), buyers, (o) => o.attributes.wealth)
          : pickWeighted(r.fork("consignor"), consignors, () => 1);
    if (!owner) continue;
    const archetype = pickArchetype(r.fork("archetype"), 2);
    const horse = generateHorse(r, archetype, 1, {
      id: `horse_${pad(next++)}`,
      owner_id: owner.id,
      stable_id: null,
      season_year: year,
    });
    // The sire from the roster, its grade on the potential; the dam once in the crop.
    const sire = pickWeighted(r.fork("sire"), roster, bookWeight);
    let dam = damPool[r.fork("dam").int(0, damPool.length - 1)] ?? horse.dam_text;
    for (let k = 0; usedDams.has(dam) && k < 20; k++) {
      dam = damPool[r.fork(`dam:${k}`).int(0, damPool.length - 1)] ?? dam;
    }
    usedDams.add(dam);
    const lift = CROP.sireEffect * (sire.grade - meanGrade);
    const t = horse.true_attributes;
    crop.push({
      ...horse,
      name: unnamedTitle(sire.name, dam, horse.sex),
      unnamed: true,
      crop_route: route,
      sire_text: sire.name,
      dam_text: dam,
      status: "yearling",
      true_attributes: {
        ...t,
        speed: clampAttr(t.speed + lift),
        stamina: clampAttr(t.stamina + lift),
        acceleration: clampAttr(t.acceleration + lift),
        cruising: clampAttr(t.cruising + lift),
        potential: clampAttr(t.potential + lift),
      },
    });
  }

  let w: World = { ...world, horses: [...world.horses, ...crop] };
  // The player's breeders write: a homebred is coming in November.
  const playerId = world.player_stable_id;
  if (playerId) {
    for (const h of crop) {
      if (h.crop_route !== "homebred") continue;
      const owner = all.find((o) => o.id === h.owner_id);
      if (!owner || owner.stable_id !== playerId) continue;
      w = { ...w, messages: [...w.messages, homebredNote(w, owner, h, date)] };
    }
  }
  return w;
}

function clampAttr(x: number): number {
  return Math.round(Math.min(100, Math.max(1, x)) * 100) / 100;
}

function himOrHer(h: Horse): { he: string; him: string; his: string; word: string } {
  return h.sex === "filly" || h.sex === "mare"
    ? { he: "she", him: "her", his: "her", word: "filly" }
    : { he: "he", him: "him", his: "his", word: "colt" };
}

function homebredNote(world: World, owner: Owner, h: Horse, date: IsoDate): Message {
  const p = himOrHer(h);
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id as string,
    date,
    kind: "owner_note",
    from_person: owner.id,
    subject: `A yearling ${p.word} for you`,
    body: `I've a yearling ${p.word} of my own breeding, by ${h.sire_text} out of ${h.dam_text}, and I'd like you to have ${p.him}. ${p.he[0]?.toUpperCase()}${p.he.slice(1)}'ll come to you on 1 November to be broken in over the winter. ${p.he[0]?.toUpperCase()}${p.he.slice(1)} hasn't a name yet: I'll leave that to you.\n\n${ownerName(owner)}`,
    race_id: null,
    horse_id: h.id,
    actions: [],
    read_at: null,
  };
}

/**
 * 1 November: the homebreds and the private sales go to their owners' trainers. A homebred for
 * the player's yard with no box free goes to an AI trainer instead, and the owner says so.
 */
export function sendYearlings(world: World, date: IsoDate): World {
  const playerId = world.player_stable_id;
  const people = new Map(world.people.map((p) => [p.id, p]));
  const used = new Map<string, number>();
  for (const h of world.horses) {
    if (h.stable_id && h.status !== "retired")
      used.set(h.stable_id, (used.get(h.stable_id) ?? 0) + 1);
  }
  const boxes = new Map(world.stables.map((s) => [s.id, s.box_count]));
  const aiYards = world.stables.filter((s) => s.id !== playerId).map((s) => s.id);
  const messages: Message[] = [];
  let w = world;
  const arrived: Horse[] = [];
  const horses = world.horses.map((h) => {
    // A sale lot goes once it has been sold (or bought back), to its new owner's trainer.
    if (h.status !== "yearling" || h.stable_id !== null || h.crop_route === undefined) return h;
    if (h.crop_route === "sale" && !h.sale) return h;
    const stable = world.stables.find((s) => s.id === playerId);
    const ours = stable !== undefined && h.owner_id === stable.trainer_person;
    const owner = people.get(h.owner_id);
    let yard = ours ? playerId : (owner?.stable_id ?? null);
    if (yard === null) return h;
    // Ours, bought at the sale, comes home whatever (a box was free when we bid).
    if (!ours && yard === playerId && (used.get(yard) ?? 0) >= (boxes.get(yard) ?? 0)) {
      const rng = createRng(`${world.seed}/rehome:${h.id}`);
      yard = aiYards[rng.int(0, aiYards.length - 1)] ?? null;
      if (owner?.role === "owner" && playerId) {
        const p = himOrHer(h);
        messages.push({
          id: nextMessageId({ ...w, messages: [...w.messages, ...messages] }),
          stable_id: playerId,
          date,
          kind: "owner_note",
          from_person: owner.id,
          subject: `The yearling ${p.word}`,
          body: `You've no box for my ${p.word} by ${h.sire_text}, so I've sent ${p.him} elsewhere to be broken. Another year, I hope.\n\n${ownerName(owner)}`,
          race_id: null,
          horse_id: h.id,
          actions: [],
          read_at: null,
        });
      }
    }
    if (yard === null) return h;
    used.set(yard, (used.get(yard) ?? 0) + 1);
    const next = { ...h, stable_id: yard };
    if (yard === playerId) arrived.push(next);
    return next;
  });
  w = { ...w, horses, messages: [...w.messages, ...messages] };
  if (playerId && arrived.length > 0)
    w = { ...w, messages: [...w.messages, arrivalNote(w, arrived, date)] };
  return w;
}

function headLad(world: World) {
  const staff = world.people.filter(
    (q) => q.role === "staff" && q.stable_id === world.player_stable_id,
  );
  return (
    staff.find((q) => q.role === "staff" && q.attributes.staff_role === "head_lad") ??
    staff.find((q) => q.role === "staff" && q.attributes.staff_role === "assistant_trainer") ??
    null
  );
}

function arrivalNote(world: World, horses: Horse[], date: IsoDate): Message {
  const lines = horses.map((h) => `${h.name}, by ${h.sire_text} out of ${h.dam_text}`);
  const one = horses.length === 1;
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id as string,
    date,
    kind: "yard_note",
    from_person: headLad(world)?.id ?? null,
    subject: one ? "The yearling's here" : `${horses.length} yearlings are here`,
    body: `${one ? "The yearling came in this morning" : "The yearlings came in this morning"}: ${lines.join("; ")}. We'll start breaking ${one ? "it" : "them"} in, long-reining and the tack first, then a rider; ${one ? "it'll" : "they'll"} be cantering some time between the middle of January and March. ${one ? "It needs" : "They need"} a name before ${one ? "it" : "they"} can run.`,
    race_id: null,
    horse_id: horses[0]?.id ?? null,
    actions: [],
    read_at: null,
  };
}

/** The day a yearling is broken and ready to start work: its own, from its id. */
export function readyDay(h: Horse): IsoDate {
  const year = Number(h.dob.slice(0, 4)) + 2;
  let x = 0x811c9dc5;
  for (let i = 0; i < h.id.length; i++) {
    x ^= h.id.charCodeAt(i);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return addDays(`${year}-${CROP.readyFrom}`, x % CROP.readyOverDays);
}

/**
 * Breaking in: a yearling in a yard whose day has come starts work. The AI owners name theirs
 * (a free name from `${seed}/name:${id}`); ours get the head lad's word, and the secretary's
 * reminder when still unnamed.
 */
export function breakYearlings(world: World, date: IsoDate): World {
  const due = world.horses.filter(
    (h) =>
      h.status === "yearling" &&
      h.stable_id !== null &&
      racingAge(h.dob, date) >= 2 &&
      readyDay(h) <= date,
  );
  if (due.length === 0) return world;
  const playerId = world.player_stable_id;
  const taken = takenHorseNames(world);
  const ids = new Set(due.map((h) => h.id));
  const ours: Horse[] = [];
  const horses = world.horses.map((h) => {
    if (!ids.has(h.id)) return h;
    let next: Horse = {
      ...h,
      status: "in_training",
      state: { ...h.state, fitness: 30, fatigue: 5, freshness: 95 },
    };
    if (h.unnamed && h.stable_id !== playerId) {
      const rng = createRng(`${world.seed}/name:${h.id}`);
      let name = h.name;
      for (let k = 0; k < 60; k++) {
        const c = generateHorseName(rng.fork(`try:${k}`), defaultNames);
        if (!taken.has(c.toLowerCase())) {
          name = c;
          break;
        }
      }
      taken.add(name.toLowerCase());
      const { unnamed: _, ...rest } = next;
      next = { ...rest, name };
    }
    if (h.stable_id === playerId) ours.push(next);
    return next;
  });
  let w: World = { ...world, horses };
  if (playerId) {
    for (const h of ours) {
      const p = himOrHer(h);
      w = {
        ...w,
        messages: [
          ...w.messages,
          {
            id: nextMessageId(w),
            stable_id: playerId,
            date,
            kind: "yard_note",
            from_person: headLad(w)?.id ?? null,
            subject: `${h.name} is cantering`,
            body: `${h.name} is broken in and cantering away with the string: ${p.he}'s ready to start work.${h.unnamed ? ` ${p.he[0]?.toUpperCase()}${p.he.slice(1)} still wants a name, though, and ${p.he} can't be entered without one: you can give ${p.him} one on ${p.his} page.` : ""}`,
            race_id: null,
            horse_id: h.id,
            actions: [],
            read_at: null,
          },
        ],
      };
    }
  }
  return w;
}

/** The tick's step: the crop on 1 September, the yearlings sent on 1 November, breaking daily. */
export function cropDay(world: World, date: IsoDate): World {
  let w = world;
  const year = Number(date.slice(0, 4));
  if (date.slice(5) === CROP.madeOn && cropOf(w, year).length === 0) w = makeCrop(w, year, date);
  if (date.slice(5) === CROP.arriveOn) w = sendYearlings(w, date);
  return breakYearlings(w, date);
}
