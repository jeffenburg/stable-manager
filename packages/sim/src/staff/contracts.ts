import type { MoneyFlow } from "../money/money";
import { MORALE, shiftMorale } from "../racing/morale";
import { createRng } from "../rng";
import type { IsoDate, Message, Person, Staff, Trainer, World } from "../schema";
import { TIER_ORDER } from "../season/tier";
import { addDays, daysBetween } from "../time/date";
import { contractEnd, letGoOf, ourAssistant, payNotice } from "./hiring";
import { dayMonth, expectedWage, pickLineFrom, pounds, STAFF_STARRED, staffAttr } from "./read";
import {
  DEPARTED,
  DEPARTED_SUBJECT,
  FIRED,
  FIRED_SUBJECT,
  LET_GO,
  MATCHED,
  POACH,
  POACH_DEADLINE,
  POACH_SUBJECT,
  RENEW_ASK,
  RENEW_LEAVING,
  RENEW_SUBJECT,
  RENEWED,
} from "./words";

/**
 * Firing, poaching, contracts and what the staff think they are worth (DESIGN.md §9 "The staff
 * page, hiring…"; brief 6.8 part B §8, 5 Dec 2026). Pure; seeded by the person and the date.
 */
export const CONTRACTS = {
  fireMorale: -6,
  fireRelationship: -30,
  /** Poaching: our assistant's quality (mean of the three) from this, the monthly chance. */
  poachQuality: 60,
  poachBase: 0.05,
  poachPerPoint: 0.006,
  /** Each tier above licensed cuts the chance by this share. */
  poachTierCut: 0.25,
  poachOffer: [1.2, 1.45] as const,
  poachKeep: [1.15, 1.35] as const,
  poachDays: 7,
  matchMorale: 6,
  /** Contracts: the letter this many days out; the chance they mean to go. */
  renewDays: 30,
  leaveBase: 0.08,
  leavePerMoralePoint: 0.012,
  leavePerAmbitionPoint: 0.004,
  renewRaise: [0, 0.08] as const,
  /** Morale's resting level: ± up to this for the wage against what they think they're worth. */
  wageRange: 10,
  wageSlope: 30,
  /** Horses in training per member of the yard's staff above this cost morale. */
  workloadFree: 8,
  workloadPer: 1.5,
  workloadMax: 8,
} as const;

/** The actions on staff messages. */
export const MATCH_ACTION = "match";
export const LET_GO_ACTION = "let_go";
export const RENEW_ACTION = "renew";

function stableName(world: World, id: string | null | undefined): string {
  return world.stables.find((s) => s.id === id)?.name ?? "another yard";
}

function trainerName(world: World, stableId: string): string {
  const s = world.stables.find((x) => x.id === stableId);
  const t = world.people.find(
    (p): p is Trainer => p.id === s?.trainer_person && p.role === "trainer",
  );
  return t ? `${t.first_name} ${t.last_name}` : "their trainer";
}

function headLad(world: World): Staff | null {
  return (
    world.people.find(
      (p): p is Staff =>
        p.role === "staff" &&
        p.stable_id === world.player_stable_id &&
        p.attributes.staff_role === "head_lad",
    ) ?? null
  );
}

function message(
  world: World,
  date: IsoDate,
  from: string | null,
  subject: string,
  body: string,
  actions: string[] = [],
): { world: World; id: string } {
  const id = `msg_${String(world.messages.length + 1).padStart(6, "0")}`;
  const m: Message = {
    id,
    stable_id: world.player_stable_id as string,
    date,
    kind: "staff",
    from_person: from,
    subject,
    body,
    race_id: null,
    horse_id: null,
    actions,
    read_at: null,
  };
  return { world: { ...world, messages: [...world.messages, m] }, id };
}

function clearActions(world: World, messageId: string | null | undefined): World {
  if (!messageId) return world;
  return {
    ...world,
    messages: world.messages.map((m) => (m.id === messageId ? { ...m, actions: [] } : m)),
  };
}

function setPerson(world: World, id: string, f: (p: Person) => Person): World {
  return { ...world, people: world.people.map((p) => (p.id === id ? f(p) : p)) };
}

function termWords(years: number): string {
  return years === 1 ? "one year" : `${years} years`;
}

/** Let our assistant go: a month's notice, the yard's morale down, the head lad standing in. */
export function fireAssistant(
  world: World,
  flow: MoneyFlow,
  date: IsoDate = world.current_date,
): World {
  const a = ourAssistant(world);
  if (!a || !world.player) return world;
  let w = payNotice(world, a, flow, date);
  w = setPerson(w, a.id, (p) => ({
    ...letGoOf(p),
    relationship_to_player: Math.max(-100, p.relationship_to_player + CONTRACTS.fireRelationship),
  }));
  w = shiftMorale(w, CONTRACTS.fireMorale);
  const player = w.player;
  if (player) {
    if (player.poach?.person_id === a.id) w = clearActions(w, player.poach.message_id);
    if (player.renewal?.person_id === a.id) w = clearActions(w, player.renewal.message_id);
    w = {
      ...w,
      player: {
        ...(w.player ?? player),
        poach: player.poach?.person_id === a.id ? null : player.poach,
        renewal: player.renewal?.person_id === a.id ? null : player.renewal,
      },
    };
  }
  const rng = createRng(`${w.seed}/fired:${a.id}:${date}`);
  const fill = { name: a.first_name };
  return message(
    w,
    date,
    headLad(w)?.id ?? null,
    pickLineFrom(rng.fork("subject"), FIRED_SUBJECT, fill),
    pickLineFrom(rng.fork("body"), FIRED, fill),
  ).world;
}

/** Our assistant's quality, as a bigger yard sees it: the mean of the three. */
function quality(p: Staff): number {
  const keys = STAFF_STARRED.assistant_trainer;
  return keys.reduce((s, k) => s + staffAttr(p, k), 0) / keys.length;
}

/** The monthly chance a bigger yard comes for our assistant. */
export function poachChance(world: World, p: Staff): number {
  const q = quality(p);
  if (q < CONTRACTS.poachQuality) return 0;
  const tier = TIER_ORDER.indexOf(world.player?.tier ?? "licensed");
  const base = CONTRACTS.poachBase + (q - CONTRACTS.poachQuality) * CONTRACTS.poachPerPoint;
  return Math.max(0, base * (1 + (p.ambition - 50) / 100) * (1 - tier * CONTRACTS.poachTierCut));
}

/** The first of the month: maybe a bigger yard approaches our assistant. */
export function poachMonth(world: World, date: IsoDate): World {
  const player = world.player;
  const a = ourAssistant(world);
  if (!player || !a || player.poach || !a.contract) return world;
  const rng = createRng(`${world.seed}/poach:${a.id}:${date}`);
  if (rng.next() >= poachChance(world, a)) return world;
  const ours = world.stables.find((s) => s.id === world.player_stable_id);
  const bigger = world.stables.filter(
    (s) => s.id !== world.player_stable_id && s.box_count > (ours?.box_count ?? 0),
  );
  const bidder = bigger[rng.fork("bidder").int(0, bigger.length - 1)];
  if (!bidder) return world;
  const wage = a.contract.wage_per_month;
  const r = rng.fork("terms");
  const offer =
    Math.round(
      (wage *
        (CONTRACTS.poachOffer[0] +
          r.next() * (CONTRACTS.poachOffer[1] - CONTRACTS.poachOffer[0]))) /
        50,
    ) * 50;
  const keep = Math.min(
    offer,
    Math.round(
      (wage *
        (CONTRACTS.poachKeep[0] + r.next() * (CONTRACTS.poachKeep[1] - CONTRACTS.poachKeep[0]))) /
        50,
    ) * 50,
  );
  const decide_by = addDays(date, CONTRACTS.poachDays);
  const fill = {
    name: a.first_name,
    yard: bidder.name,
    trainer: trainerName(world, bidder.id),
    offer: pounds(offer),
    keep: pounds(keep),
    date: dayMonth(decide_by),
  };
  const body = `${pickLineFrom(rng.fork("body"), POACH, fill)} ${pickLineFrom(rng.fork("deadline"), POACH_DEADLINE, fill)}`;
  const sent = message(
    world,
    date,
    headLad(world)?.id ?? null,
    pickLineFrom(rng.fork("subject"), POACH_SUBJECT, fill),
    body,
    [MATCH_ACTION, LET_GO_ACTION],
  );
  return {
    ...sent.world,
    player: {
      ...(sent.world.player ?? player),
      poach: { person_id: a.id, stable_id: bidder.id, offer, keep, decide_by, message_id: sent.id },
    },
  };
}

/** Match the bigger yard (their wage up, a year added) or let them go. */
export function answerPoach(
  world: World,
  answer: "match" | "let_go",
  date: IsoDate = world.current_date,
): World {
  const player = world.player;
  const poach = player?.poach;
  if (!player || !poach) return world;
  const a = world.people.find((p): p is Staff => p.id === poach.person_id && p.role === "staff");
  let w: World = clearActions({ ...world, player: { ...player, poach: null } }, poach.message_id);
  if (!a || a.stable_id !== world.player_stable_id) return w;
  const rng = createRng(`${world.seed}/poach-answer:${a.id}:${date}`);
  const fill = {
    name: a.first_name,
    yard: stableName(world, poach.stable_id),
    trainer: trainerName(world, poach.stable_id),
  };
  if (answer === "match") {
    w = setPerson(w, a.id, (p) =>
      p.role === "staff"
        ? {
            ...p,
            morale: Math.min(100, p.morale + CONTRACTS.matchMorale),
            contract: {
              wage_per_month: poach.keep,
              ends: contractEnd(
                (p.contract?.ends ?? date) > date ? (p.contract?.ends ?? date) : date,
                1,
              ),
            },
          }
        : p,
    );
    return message(w, date, a.id, `${a.first_name} stays`, pickLineFrom(rng, MATCHED, fill)).world;
  }
  // Let go: they join the bigger yard; its own assistant is free to find work.
  w = {
    ...w,
    people: w.people.map((p) => {
      if (p.id === a.id && p.role === "staff") {
        const { read: _read, ...rest } = p;
        return {
          ...rest,
          stable_id: poach.stable_id,
          contract: { wage_per_month: poach.offer, ends: contractEnd(date, 2) },
        };
      }
      if (
        p.role === "staff" &&
        p.stable_id === poach.stable_id &&
        p.attributes.staff_role === "assistant_trainer"
      )
        return { ...p, stable_id: null, contract: null };
      return p;
    }),
  };
  return message(
    w,
    date,
    headLad(w)?.id ?? null,
    `${a.first_name} has gone`,
    pickLineFrom(rng, LET_GO, fill),
  ).world;
}

/** The chance our assistant means to go when the contract ends. */
export function leaveChance(p: Staff): number {
  const low = Math.max(0, 60 - p.morale) * CONTRACTS.leavePerMoralePoint;
  const ambition = Math.max(0, p.ambition - 50) * CONTRACTS.leavePerAmbitionPoint;
  return Math.min(0.9, CONTRACTS.leaveBase + low + ambition);
}

/** Renew on their terms, or let them go when the contract ends. */
export function answerRenewal(
  world: World,
  answer: "renew" | "let_go",
  date: IsoDate = world.current_date,
): World {
  const player = world.player;
  const r = player?.renewal;
  if (!player || !r || r.leaving) return world;
  let w = clearActions(world, r.message_id);
  if (answer === "let_go") {
    return { ...w, player: { ...(w.player ?? player), renewal: { ...r, leaving: true } } };
  }
  w = setPerson(w, r.person_id, (p) =>
    p.role === "staff"
      ? { ...p, contract: { wage_per_month: r.wage, ends: contractEnd(r.ends, r.years) } }
      : p,
  );
  w = { ...w, player: { ...(w.player ?? player), renewal: null } };
  const p = w.people.find((x) => x.id === r.person_id);
  const rng = createRng(`${world.seed}/renewed:${r.person_id}:${date}`);
  return message(
    w,
    date,
    r.person_id,
    `${p?.first_name ?? "The assistant"} signs again`,
    pickLineFrom(rng, RENEWED, { name: p?.first_name ?? "", term: termWords(r.years) }),
  ).world;
}

/**
 * The day's contracts: a bigger yard's deadline passing; our assistant's renewal letter thirty
 * days out, and their going on the day if not renewed; everyone else's contract rolling on.
 */
export function contractsDay(world: World, date: IsoDate): World {
  const player = world.player;
  if (!player || !world.player_stable_id) return world;
  let w = world;
  if (player.poach && date > player.poach.decide_by) w = answerPoach(w, "let_go", date);
  const a = ourAssistant(w);
  const renewal = w.player?.renewal ?? null;
  if (a?.contract) {
    const days = daysBetween(date, a.contract.ends);
    if (!renewal && days > 0 && days <= CONTRACTS.renewDays) {
      const rng = createRng(`${w.seed}/renewal:${a.id}:${a.contract.ends}`);
      const leaving = rng.next() < leaveChance(a);
      const raise =
        CONTRACTS.renewRaise[0] +
        rng.fork("raise").next() * (CONTRACTS.renewRaise[1] - CONTRACTS.renewRaise[0]);
      const wage =
        Math.round((Math.max(a.contract.wage_per_month, expectedWage(a)) * (1 + raise)) / 50) * 50;
      const years = a.ambition >= 55 ? 1 : 2;
      const fill = {
        name: a.first_name,
        date: dayMonth(a.contract.ends),
        wage: pounds(wage),
        term: termWords(years),
      };
      const sent = message(
        w,
        date,
        headLad(w)?.id ?? null,
        pickLineFrom(rng.fork("subject"), RENEW_SUBJECT, fill),
        pickLineFrom(rng.fork("body"), leaving ? RENEW_LEAVING : RENEW_ASK, fill),
        leaving ? [] : [RENEW_ACTION, LET_GO_ACTION],
      );
      w = {
        ...sent.world,
        player: {
          ...(sent.world.player ?? player),
          renewal: {
            person_id: a.id,
            ends: a.contract.ends,
            wage,
            years,
            leaving,
            message_id: sent.id,
          },
        },
      };
    } else if (renewal && renewal.person_id === a.id && date >= renewal.ends) {
      // Not renewed: they go today.
      w = clearActions(w, renewal.message_id);
      w = setPerson(w, a.id, letGoOf);
      w = { ...w, player: { ...(w.player ?? player), renewal: null } };
      const rng = createRng(`${w.seed}/departed:${a.id}:${date}`);
      const fill = { name: a.first_name };
      w = message(
        w,
        date,
        headLad(w)?.id ?? null,
        pickLineFrom(rng.fork("subject"), DEPARTED_SUBJECT, fill),
        pickLineFrom(rng.fork("body"), DEPARTED, fill),
      ).world;
    } else if (!renewal && days <= 0) {
      // Past its end with no letter (an older save): it rolls on a year.
      w = setPerson(w, a.id, (p) =>
        p.role === "staff" && p.contract
          ? { ...p, contract: { ...p.contract, ends: contractEnd(date, 1) } }
          : p,
      );
    }
  }
  // Everyone else of ours rolls on a year at a time.
  const lapsed = w.people.some(
    (p) =>
      p.role === "staff" &&
      p.stable_id === w.player_stable_id &&
      p.attributes.staff_role !== "assistant_trainer" &&
      p.contract !== null &&
      p.contract.ends < date,
  );
  if (lapsed)
    w = {
      ...w,
      people: w.people.map((p) =>
        p.role === "staff" &&
        p.stable_id === w.player_stable_id &&
        p.attributes.staff_role !== "assistant_trainer" &&
        p.contract !== null &&
        p.contract.ends < date
          ? { ...p, contract: { ...p.contract, ends: contractEnd(p.contract.ends, 1) } }
          : p,
      ),
    };
  return w;
}

/** Contracted professionals (vet, farrier, physio) are not counted in the yard's workload. */
const OUTSIDE: ReadonlySet<string> = new Set(["vet", "farrier", "physio"]);

/** Morale's resting level for one of ours: the wage against their worth, the workload. */
export function restingMorale(world: World, p: Staff): number {
  const wage = p.contract?.wage_per_month ?? 0;
  const worth = expectedWage(p);
  const wageTerm =
    worth > 0
      ? Math.max(
          -CONTRACTS.wageRange,
          Math.min(CONTRACTS.wageRange, (wage / worth - 1) * CONTRACTS.wageSlope),
        )
      : 0;
  const staff = world.people.filter(
    (x) =>
      x.role === "staff" &&
      x.stable_id === world.player_stable_id &&
      !OUTSIDE.has(x.attributes.staff_role),
  ).length;
  const horses = world.horses.filter(
    (h) => h.stable_id === world.player_stable_id && h.status === "in_training",
  ).length;
  const perHead = horses / Math.max(1, staff);
  const workload = -Math.min(
    CONTRACTS.workloadMax,
    Math.max(0, perHead - CONTRACTS.workloadFree) * CONTRACTS.workloadPer,
  );
  return MORALE.resting + wageTerm + workload;
}
