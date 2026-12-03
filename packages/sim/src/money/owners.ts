import type { Rng } from "../rng";
import type { Horse, IsoDate, Message, Owner, World } from "../schema";
import { secretaryOf } from "./bank";
import { type MoneyFlow, move } from "./money";

/**
 * Owners' payment behaviour (DESIGN.md §10): owners pay on the first; a
 * low-wealth or unhappy owner pays late, with a message, and settles after a
 * grace period; after two late months in a row they may take a horse away.
 * The simplest form; §6.5's owner model makes it richer later.
 */

export const OWNERS = {
  /** Chance of paying late for a comfortable, content owner. */
  lateBase: 0.04,
  /** Below this wealth the chance climbs by `latePerWealthPoint` per point. */
  lateWealthBelow: 35,
  latePerWealthPoint: 0.012,
  /** An owner whose relationship with the player is below this adds `lateUnhappy`. */
  unhappyBelow: -20,
  lateUnhappy: 0.3,
  /** Days after the first before a late owner settles. */
  graceDays: 14,
  /** Late months in a row before an owner may take a horse away, and the chance each late month after. */
  withdrawAfterLateMonths: 2,
  withdrawChance: 0.6,
} as const;

export function lateChance(owner: Owner): number {
  const a = owner.attributes;
  let p = OWNERS.lateBase;
  if (a.wealth < OWNERS.lateWealthBelow)
    p += (OWNERS.lateWealthBelow - a.wealth) * OWNERS.latePerWealthPoint;
  if (owner.relationship_to_player < OWNERS.unhappyBelow) p += OWNERS.lateUnhappy;
  return Math.min(0.9, p);
}

/** Whether this owner pays this month's invoice late. One draw per owner per month. */
export function paysLate(owner: Owner, rng: Rng): boolean {
  return rng.next() < lateChance(owner);
}

function pounds(n: number): string {
  return `£${Math.round(n).toLocaleString("en-GB")}`;
}

export function ownerName(owner: Owner): string {
  return owner.attributes.owner_type === "syndicate"
    ? `The ${owner.last_name} Partnership`
    : `${owner.first_name} ${owner.last_name}`;
}

function nextId(world: World, offset = 0): string {
  return `msg_${String(world.messages.length + 1 + offset).padStart(6, "0")}`;
}

/**
 * The owner has not paid: the invoice goes into arrears with a due date, the
 * late count rises, and the secretary (or the bank) says so.
 */
export function goLate(
  world: World,
  owner: Owner,
  amount: number,
  date: IsoDate,
  due: IsoDate,
): World {
  const late = owner.late_months + 1;
  const secretary = secretaryOf(world);
  const message: Message = {
    id: nextId(world),
    stable_id: world.player_stable_id ?? "",
    date,
    kind: "owner_late",
    from_person: secretary?.id ?? null,
    subject: `${ownerName(owner)} has not paid`,
    body: `${ownerName(owner)}'s invoice for ${pounds(amount)} is unpaid${late > 1 ? `, the ${late === 2 ? "second" : `${late}th`} month running` : ""}. I have asked again; the money should be with us by ${dayWords(due)}.${late >= OWNERS.withdrawAfterLateMonths ? " Owners who fall behind like this tend to move their horses." : ""} ${secretary ? `— ${secretary.first_name}` : "— The bank"}`,
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
  return {
    ...world,
    people: world.people.map((p) =>
      p.id === owner.id && p.role === "owner"
        ? { ...p, late_months: late, arrears: p.arrears + amount, arrears_due: due }
        : p,
    ),
    messages: [...world.messages, message],
  };
}

function dayWords(iso: IsoDate): string {
  const d = Number(iso.slice(8, 10));
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${d} ${months[Number(iso.slice(5, 7)) - 1] ?? ""}`;
}

/** Every owner whose arrears fall due today pays them into the player's account. */
export function settleArrears(world: World, date: IsoDate, flow: MoneyFlow): World {
  let w = world;
  for (const p of world.people) {
    if (p.role !== "owner" || p.arrears <= 0 || p.arrears_due !== date) continue;
    if (!w.player_stable_id) continue;
    w = move(
      w,
      {
        stable_id: w.player_stable_id,
        date,
        category: "training_fee",
        amount: p.arrears,
        counterparty: p.id,
        note: `${ownerName(p)}: late payment received`,
      },
      flow,
    );
    w = {
      ...w,
      people: w.people.map((q) =>
        q.id === p.id && q.role === "owner" ? { ...q, arrears: 0, arrears_due: null } : q,
      ),
    };
  }
  return w;
}

/** The AI yard with the fewest horses, never the player's: where a withdrawn horse goes. */
function quietestYard(world: World): string | null {
  const counts = new Map<string, number>();
  for (const h of world.horses)
    if (h.stable_id) counts.set(h.stable_id, (counts.get(h.stable_id) ?? 0) + 1);
  const yards = world.stables
    .filter((s) => s.id !== world.player_stable_id)
    .sort((a, b) => (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0) || a.id.localeCompare(b.id));
  return yards[0]?.id ?? null;
}

/**
 * An owner behind for the second month running may take a horse away: the
 * cheapest of theirs in the yard moves to the quietest AI yard, with a note.
 * Entries the horse holds are withdrawn. Returns the world unchanged when the
 * draw says they stay.
 */
export function maybeWithdrawHorse(world: World, owner: Owner, date: IsoDate, rng: Rng): World {
  if (owner.late_months < OWNERS.withdrawAfterLateMonths) return world;
  if (rng.next() >= OWNERS.withdrawChance) return world;
  const mine = world.horses
    .filter((h) => h.owner_id === owner.id && h.stable_id === world.player_stable_id)
    .sort((a, b) => a.value - b.value || a.id.localeCompare(b.id));
  const horse: Horse | undefined = mine[0];
  const to = quietestYard(world);
  if (!horse || !to) return world;
  const toStable = world.stables.find((s) => s.id === to);
  const message: Message = {
    id: nextId(world),
    stable_id: world.player_stable_id ?? "",
    date,
    kind: "owner_note",
    from_person: owner.id,
    subject: `${horse.name} is leaving the yard`,
    body: `I'm sorry to do it this way, but I'm moving ${horse.name} to ${toStable?.name ?? "another yard"}. Money is tight and I can't carry the fees here. ${mine.length > 1 ? `${mine.length - 1 === 1 ? "The other one stays" : "The others stay"} for now.` : ""} I'll settle what I owe. — ${ownerName(owner)}`,
    race_id: null,
    horse_id: horse.id,
    actions: [],
    read_at: null,
  };
  return {
    ...world,
    horses: world.horses.map((h) => (h.id === horse.id ? { ...h, stable_id: to } : h)),
    entries: world.entries.map((e) =>
      e.horse_id === horse.id && e.withdrawn_reason === null
        ? { ...e, withdrawn_reason: "withdrawn" }
        : e,
    ),
    messages: [...world.messages, message],
  };
}
