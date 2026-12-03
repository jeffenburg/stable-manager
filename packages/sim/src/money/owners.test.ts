import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { createRng } from "../rng";
import type { Owner, World } from "../schema";
import { chooseFirstOwner, startingOwners } from "../start/owners";
import { registerPlayer } from "../start/player";
import { tickDay } from "../tick/day";
import { addDays } from "../time/date";
import { conservationGap, emptyFlow, monthEnd } from "./money";
import { lateChance, OWNERS, paysLate, settleArrears } from "./owners";

const silks = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
} as const;

function careerWorld(): World {
  const base = registerPlayer(startPlayerStable(generateWorld("42")), {
    name: "Mark Knight",
    stable_name: "Knight Lodge",
    region: "newmarket",
    silks,
  });
  const option = startingOwners(base, createRng("o"))[0];
  if (!option) throw new Error("no owner");
  return chooseFirstOwner(base, option);
}

/** The first owner made poor and sour, so they are late most months. */
function sourOwner(world: World): World {
  const mine = world.horses.filter((h) => h.stable_id === world.player_stable_id);
  const ownerId = mine[0]?.owner_id;
  return {
    ...world,
    people: world.people.map((p) =>
      p.id === ownerId && p.role === "owner"
        ? { ...p, relationship_to_player: -60, attributes: { ...p.attributes, wealth: 5 } }
        : p,
    ),
  };
}

function theOwner(world: World): Owner {
  const mine = world.horses.filter((h) => h.stable_id === world.player_stable_id);
  const owner = world.people.find(
    (p): p is Owner => p.role === "owner" && p.id === mine[0]?.owner_id,
  );
  if (!owner) throw new Error("no owner");
  return owner;
}

/** A month-end rng under which the owner's late draw (and optionally the withdrawal draw) comes up. */
function seedWhere(owner: Owner, wantWithdraw: boolean): string {
  for (let i = 0; i < 500; i++) {
    const seed = `owners-${i}`;
    const late = paysLate(owner, createRng(seed).fork(`late:${owner.id}`));
    const withdraw = createRng(seed).fork(`withdraw:${owner.id}`).next() < OWNERS.withdrawChance;
    if (late && (!wantWithdraw || withdraw)) return seed;
  }
  throw new Error("no seed");
}

describe("owners who pay late", () => {
  it("the chance follows wealth and the relationship", () => {
    const owner = theOwner(careerWorld());
    const rich = {
      ...owner,
      relationship_to_player: 50,
      attributes: { ...owner.attributes, wealth: 80 },
    };
    const poor = {
      ...owner,
      relationship_to_player: 0,
      attributes: { ...owner.attributes, wealth: 5 },
    };
    const sour = { ...poor, relationship_to_player: -60 };
    expect(lateChance(rich)).toBe(OWNERS.lateBase);
    expect(lateChance(poor)).toBeGreaterThan(lateChance(rich));
    expect(lateChance(sour)).toBeGreaterThan(lateChance(poor));
    expect(lateChance(sour)).toBeLessThanOrEqual(0.9);
    let late = 0;
    for (let i = 0; i < 200; i++) if (paysLate(sour, createRng(`s${i}`))) late++;
    expect(late).toBeGreaterThan(120);
  });

  it("a late owner's invoice goes into arrears, is chased, and lands after the grace period", () => {
    const world = sourOwner(careerWorld());
    const owner = theOwner(world);
    const first = `${world.current_date.slice(0, 5)}05-01`;
    const flow = emptyFlow();
    const { world: after, lines } = monthEnd(
      world,
      first,
      flow,
      createRng(seedWhere(owner, false)),
    );
    if (!lines) throw new Error("no lines");
    expect(lines.late_owners).toEqual([`${owner.first_name} ${owner.last_name}`]);
    expect(lines.fees_in).toBe(0);
    const o = theOwner(after);
    expect(o.late_months).toBe(1);
    expect(o.arrears).toBe(
      2 * 4 * (world.stables.find((s) => s.id === world.player_stable_id)?.fee_per_day ?? 0),
    );
    expect(o.arrears_due).toBe(addDays(first, OWNERS.graceDays));
    const chase = after.messages.find((m) => m.kind === "owner_late");
    expect(chase?.subject).toContain("has not paid");
    // Nothing moved into the account for the fees; the bills still went out.
    expect(after.transactions.some((t) => t.category === "training_fee")).toBe(false);
    expect(after.transactions.some((t) => t.category === "rent")).toBe(true);
    expect(conservationGap(world, after, flow)).toBe(0);
    // A fortnight on, the money lands.
    const flow2 = emptyFlow();
    const settled = settleArrears(after, addDays(first, OWNERS.graceDays), flow2);
    expect(theOwner(settled).arrears).toBe(0);
    const row = settled.transactions.find((t) => t.note.endsWith("late payment received"));
    expect(row?.amount).toBe(o.arrears);
    expect(conservationGap(after, settled, flow2)).toBe(0);
    // Not on any other day.
    expect(settleArrears(after, addDays(first, 3), emptyFlow())).toEqual(after);
  });

  it("two late months running can cost the yard a horse", () => {
    const world = sourOwner(careerWorld());
    const owner = theOwner(world);
    const alreadyLate: World = {
      ...world,
      people: world.people.map((p) => (p.id === owner.id ? { ...p, late_months: 1 } : p)),
    };
    const first = `${world.current_date.slice(0, 5)}05-01`;
    const { world: after } = monthEnd(
      alreadyLate,
      first,
      emptyFlow(),
      createRng(seedWhere(owner, true)),
    );
    const mine = after.horses.filter((h) => h.stable_id === after.player_stable_id);
    expect(mine).toHaveLength(1);
    expect(theOwner(after).late_months).toBe(2);
    const note = after.messages.find((m) => m.subject.endsWith("is leaving the yard"));
    expect(note?.kind).toBe("owner_note");
    const gone = after.horses.find((h) => h.id === note?.horse_id);
    expect(gone?.stable_id).not.toBe(after.player_stable_id);
    expect(gone?.stable_id).not.toBeNull();
    expect(after.horses).toHaveLength(world.horses.length);
  });

  it("paying on time resets the count, and a tick with arrears still balances", () => {
    const world = sourOwner(careerWorld());
    const owner = theOwner(world);
    const wasLate: World = {
      ...world,
      people: world.people.map((p) => (p.id === owner.id ? { ...p, late_months: 1 } : p)),
    };
    const first = `${world.current_date.slice(0, 5)}05-01`;
    let seed = "";
    for (let i = 0; i < 500 && !seed; i++) {
      if (!paysLate(owner, createRng(`on-time-${i}`).fork(`late:${owner.id}`)))
        seed = `on-time-${i}`;
    }
    const { world: after } = monthEnd(wasLate, first, emptyFlow(), createRng(seed));
    expect(theOwner(after).late_months).toBe(0);
    const before = world;
    const tick = tickDay(before);
    expect(conservationGap(before, tick.world, tick.flow)).toBe(0);
  });
});
