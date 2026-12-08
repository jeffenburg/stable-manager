import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { emptyFlow } from "../money/money";
import { type SilksSpec, type World, WorldSchema, worldOrderingViolations } from "../schema";
import { addDays, isoWeekday } from "../time/date";
import { cropOf, makeCrop, sendYearlings } from "./crop";
import {
  bidInRing,
  catalogue,
  lotsInRing,
  lotView,
  OCTOBER,
  octoberDay,
  roomBids,
  SALE_NOTES,
  saleBidProblem,
  saleDays,
  toggleShortlist,
} from "./october";

const generated = generateWorld("42");
const playerStable = generated.stables[0];
if (!playerStable) throw new Error("no stables");
const base: World = {
  ...generated,
  player_stable_id: playerStable.id,
  stables: generated.stables.map((s) =>
    s.id === playerStable.id ? { ...s, box_count: s.box_count + 10, balance: 500_000 } : s,
  ),
  player: {
    name: "Test",
    stable_name: playerStable.name,
    region: "newmarket",
    silks: (generated.people.find((p) => p.role === "owner") as { silks: SilksSpec }).silks,
    start: null,
    months_past_limit: 0,
    game_over_on: null,
    following: [],
    offers: [],
    sale_shortlist: [],
    sale_brief: null,
    sale_inspected: [],
    reviews: [],
    tier: "licensed",
    vacancy: null,
    applicants: [],
    poach: null,
    renewal: null,
    race_orders: [],
    following_jockeys: [],
  },
};
const withCrop = makeCrop(base, 2026, "2026-09-01");
const lots = catalogue(withCrop, 2026);
const days = saleDays(2026);

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

/** Run the sale through its days with no shortlist. */
function runSale(w: World): World {
  let x = w;
  for (const d of [...days, "2026-10-10"]) x = octoberDay({ ...x, current_date: d }, d);
  return x;
}

describe("the October sale (brief 6.4 step 4)", () => {
  it("is three days from the first Tuesday on or after 7 October", () => {
    expect(days).toHaveLength(3);
    expect(isoWeekday(days[0] ?? "")).toBe(2);
    expect((days[0] ?? "") >= "2026-10-07").toBe(true);
    expect(saleDays(2027)[0]).toBe("2027-10-12");
  });

  it("catalogues every sale lot once, best first, in three books by day", () => {
    const saleLots = cropOf(withCrop, 2026).filter((h) => h.crop_route === "sale");
    expect(lots).toHaveLength(saleLots.length);
    expect(lots.map((l) => l.number)).toEqual(lots.map((_, i) => i + 1));
    for (let i = 1; i < lots.length; i++) {
      const a = lots[i - 1];
      const b = lots[i];
      if (!a || !b) continue;
      expect(a.estimate_low + a.estimate_high).toBeGreaterThanOrEqual(
        (b.estimate_low + b.estimate_high) * 0.97,
      );
      expect(a.book).toBeLessThanOrEqual(b.book);
    }
    for (const l of lots) {
      expect(l.day).toBe(days[l.book - 1]);
      expect(l.reserve).toBeLessThanOrEqual(l.estimate_low);
      expect(l.estimate_low).toBeLessThan(l.estimate_high);
      expect(l.note.length).toBeGreaterThan(10);
      expect(l.vendor).toMatch(/Stud|Farm|Bloodstock/);
    }
    expect(catalogue(withCrop, 2026)).toEqual(lots);
  });

  it("prices like a yearling sale: a modest median, a long top end", () => {
    const mids = lots.map((l) => (l.estimate_low + l.estimate_high) / 2);
    const m = median(mids);
    expect(m).toBeGreaterThan(4_000);
    expect(m).toBeLessThan(30_000);
    expect(Math.max(...mids)).toBeGreaterThan(m * 4);
    // A better sire is worth more on average.
    const byFee = [...lots].sort((a, b) => b.sire_fee - a.sire_fee);
    const top = byFee.slice(0, 50).map((l) => l.estimate_low);
    const bottom = byFee.slice(-50).map((l) => l.estimate_low);
    expect(median(top)).toBeGreaterThan(median(bottom));
  });

  it("sells the room's lots on their days, most of them, to owners with yards", () => {
    const sold = runSale(withCrop);
    const after = catalogue(sold, 2026);
    for (const l of after) expect(l.horse.sale).toBeDefined();
    const prices = after.map((l) => l.horse.sale?.price).filter((p): p is number => p !== null);
    // Most sell; some are bought back, as at a real sale.
    expect(prices.length / after.length).toBeGreaterThan(0.75);
    expect(prices.length / after.length).toBeLessThan(0.95);
    expect(Math.max(...prices)).toBeGreaterThan(median(prices) * 10);
    const people = new Map(sold.people.map((p) => [p.id, p]));
    for (const l of after) {
      expect(people.get(l.horse.owner_id)?.stable_id ?? null).not.toBeNull();
      if (l.horse.sale?.price === null) expect(l.horse.sale.buyer).toBe("bought back");
    }
    // The money stays outside the yards: no yard's balance moved.
    expect(sold.stables).toEqual(withCrop.stables);
    expect(worldOrderingViolations(sold)).toEqual([]);
    expect(WorldSchema.safeParse(sold).success).toBe(true);
    expect(runSale(withCrop)).toEqual(sold);
    // On 1 November every lot goes to its new owner's trainer.
    const sent = sendYearlings(sold, "2026-11-01");
    for (const h of cropOf(sent, 2026)) expect(h.stable_id).not.toBeNull();
  });

  it("brings the player's shortlist into the ring on its day, and the rest sells without them", () => {
    const pick = lots.find((l) => l.book === 2);
    if (!pick) throw new Error("no book two lot");
    const w = toggleShortlist(withCrop, pick.horse.id);
    expect(w.player?.sale_shortlist).toEqual([pick.horse.id]);
    expect(toggleShortlist(w, pick.horse.id).player?.sale_shortlist).toEqual([]);
    const day2 = { ...w, current_date: pick.day };
    let x = octoberDay(octoberDay({ ...w, current_date: days[0] ?? "" }, days[0] ?? ""), pick.day);
    x = { ...x, current_date: pick.day };
    expect(lotsInRing(x).map((l) => l.horse.id)).toEqual([pick.horse.id]);
    expect(catalogue(x, 2026).filter((l) => l.book === 2 && !l.horse.sale)).toHaveLength(1);
    expect(saleBidProblem(day2, lots[0]?.horse.id ?? "", 1000)).toMatch(/not in the ring/);
    // Outbid the room by a step and it is ours, paid at the hammer.
    const best = Math.max(0, ...roomBids(x, pick).map((b) => b.bid ?? 0));
    const bid = Math.max(pick.reserve, best) + 1_000;
    const flow = emptyFlow();
    const r = bidInRing(x, pick.horse.id, bid, flow);
    if ("problem" in r) throw new Error(r.problem);
    expect(r.result.winner).toBe("player");
    const horse = r.world.horses.find((h) => h.id === pick.horse.id);
    expect(horse?.owner_id).toBe(playerStable.trainer_person);
    expect(horse?.sale?.price).toBe(bid);
    const stable = r.world.stables.find((s) => s.id === playerStable.id);
    expect(stable?.balance).toBe(500_000 - bid);
    expect(flow.out).toBe(bid);
    expect(r.world.transactions.at(-1)?.category).toBe("bloodstock");
    expect(lotsInRing(r.world)).toEqual([]);
    // It comes to our yard on 1 November.
    const home = sendYearlings(octoberDay(r.world, "2026-10-10"), "2026-11-01");
    expect(home.horses.find((h) => h.id === pick.horse.id)?.stable_id).toBe(playerStable.id);
  });

  it("a shortlisted lot left in the ring goes to the room the next day", () => {
    const pick = lots.find((l) => l.book === 1);
    if (!pick) throw new Error("no lot");
    let x = toggleShortlist(withCrop, pick.horse.id);
    x = octoberDay({ ...x, current_date: pick.day }, pick.day);
    expect(x.horses.find((h) => h.id === pick.horse.id)?.sale).toBeUndefined();
    x = octoberDay({ ...x, current_date: days[1] ?? "" }, days[1] ?? "");
    expect(x.horses.find((h) => h.id === pick.horse.id)?.sale).toBeDefined();
  });

  it("refuses a bid with no box free or past the overdraft; the view gives a ceiling", () => {
    const pick = lots[0];
    if (!pick) throw new Error("no lot");
    const full = {
      ...toggleShortlist(withCrop, pick.horse.id),
      current_date: pick.day,
      stables: withCrop.stables.map((s) => (s.id === playerStable.id ? { ...s, box_count: 0 } : s)),
    };
    expect(saleBidProblem(full, pick.horse.id, pick.reserve)).toMatch(/box/);
    const broke = {
      ...toggleShortlist(withCrop, pick.horse.id),
      current_date: pick.day,
      stables: withCrop.stables.map((s) =>
        s.id === playerStable.id ? { ...s, balance: 0, overdraft_limit: 0 } : s,
      ),
    };
    expect(saleBidProblem(broke, pick.horse.id, pick.reserve)).toMatch(/bank/);
    const view = lotView(withCrop, pick);
    expect(view.ceiling).toBeGreaterThan(0);
    expect(view.words).toContain("£");
  });

  it("the secretary sends the catalogue on 15 September", () => {
    const w = octoberDay({ ...withCrop, current_date: "2026-09-15" }, "2026-09-15");
    const m = w.messages.at(-1);
    expect(m?.subject).toContain(OCTOBER.sale);
    expect(m?.body).toContain(String(lots.length));
  });
});

describe("the sale's reminders (7 Dec 2026)", () => {
  const first = days[0] as string;
  const pick = lots.find((l) => l.day === first);
  if (!pick) throw new Error("no day-one lot");
  const starred = toggleShortlist(withCrop, pick.horse.id);
  const reminderDay = addDays(first, -SALE_NOTES.reminderDays);

  it("the secretary writes three days before, naming the starred lots and their day", () => {
    const w = octoberDay({ ...starred, current_date: reminderDay }, reminderDay);
    const note = w.messages.at(-1);
    expect(note?.subject).toMatch(/^The sale starts /);
    expect(note?.body).toContain(`lot ${pick.number}`);
    expect(note?.body).toContain("Day 1");
    // Nothing starred: still a reminder, saying so.
    const none = octoberDay({ ...withCrop, current_date: reminderDay }, reminderDay);
    expect(none.messages.at(-1)?.body).toContain("Nothing is starred yet");
    // Not the day before or after.
    const before = addDays(reminderDay, -1);
    expect(octoberDay({ ...starred, current_date: before }, before).messages).toEqual(
      starred.messages,
    );
  });

  it("on a sale day with starred lots in the ring, a note that opens the sale", () => {
    const w = octoberDay({ ...starred, current_date: first }, first);
    const note = w.messages.at(-1);
    expect(note?.subject).toBe(`In the ring today: lot ${pick.number}`);
    expect(note?.actions).toContain("catalogue");
    // No note without a starred lot in the ring.
    const plain = octoberDay({ ...withCrop, current_date: first }, first);
    expect(plain.messages.some((m) => m.subject.startsWith("In the ring today"))).toBe(false);
  });
});
