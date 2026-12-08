import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { conservationGap, emptyFlow } from "../money/money";
import type { Horse, World } from "../schema";
import { saleDays } from "../season/october";
import { registerPlayer } from "../start/player";
import { addDays } from "../time/date";
import {
  ACCEPT_OFFER,
  acceptCounter,
  answerOffers,
  boughtToKeep,
  counterOf,
  makeOffer,
  OFFERS,
  offerBlocked,
  offerGuide,
  ownerPrice,
  POST_SALE,
  postSaleUntil,
} from "./offers";

const g = startPlayerStable(generateWorld("42", { horses: 600, stables: 20 }));
const owner = g.people.find((p) => p.role === "owner") as unknown as { silks: never };
const start: World = registerPlayer(g, {
  name: "Test Trainer",
  stable_name: "Test Lodge",
  region: "newmarket",
  silks: owner.silks,
});
const playerId = start.player_stable_id as string;
// Plenty of money and room, so only the owner's mind decides.
const rich: World = {
  ...start,
  stables: start.stables.map((s) =>
    s.id === playerId ? { ...s, balance: 5_000_000, box_count: 60 } : s,
  ),
};
const rival = rich.horses.find(
  (h) => h.stable_id && h.stable_id !== playerId && h.status === "in_training" && h.value > 2_000,
) as Horse;
const tomorrow = addDays(rich.current_date, 1);

describe("offers on any horse", () => {
  it("guides from the record and refuses an offer it cannot make", () => {
    expect(offerGuide(rich, rival)).toBeGreaterThanOrEqual(500);
    expect(offerBlocked(rich, rival.id, 0)).toMatch(/price/);
    const ours = rich.horses.find((h) => h.stable_id === playerId);
    if (ours) expect(offerBlocked(rich, ours.id, 1000)).toBe("already yours");
    const broke: World = {
      ...rich,
      stables: rich.stables.map((s) =>
        s.id === playerId ? { ...s, balance: 0, overdraft_limit: 0 } : s,
      ),
    };
    expect(offerBlocked(broke, rival.id, 10_000)).toMatch(/bank/);
    const made = makeOffer(rich, rival.id, 1000);
    if (!made.ok) throw new Error(made.reason);
    expect(offerBlocked(made.world, rival.id, 2000)).toMatch(/already/);
  });

  it("answers in the morning: a big offer is accepted and the horse moves, the money conserved", () => {
    const { price } = ownerPrice(rich, rival, rich.current_date);
    const made = makeOffer(rich, rival.id, Math.ceil(price) + 1000);
    if (!made.ok) throw new Error(made.reason);
    // Nothing happens the same day.
    expect(answerOffers(made.world, rich.current_date)).toEqual(made.world);
    const flow = emptyFlow();
    const after = answerOffers({ ...made.world, current_date: tomorrow }, tomorrow, flow);
    expect(after.horses.find((h) => h.id === rival.id)?.stable_id).toBe(playerId);
    expect(after.player?.offers[0]?.outcome).toBe("accepted");
    expect(after.messages.at(-1)?.subject).toMatch(/accepted/);
    expect(conservationGap({ ...made.world, current_date: tomorrow }, after, flow)).toBe(0);
    // Deterministic.
    expect(answerOffers({ ...made.world, current_date: tomorrow }, tomorrow, emptyFlow())).toEqual(
      after,
    );
  });

  it("counters a near offer, and the counter can be taken from the message", () => {
    const { price } = ownerPrice(rich, rival, rich.current_date);
    const made = makeOffer(rich, rival.id, Math.floor(price * 0.9));
    if (!made.ok) throw new Error(made.reason);
    const after = answerOffers({ ...made.world, current_date: tomorrow }, tomorrow);
    const note = after.messages.at(-1);
    expect(after.player?.offers[0]?.outcome).toBe("countered");
    expect(note?.actions.some((a) => a.startsWith(ACCEPT_OFFER))).toBe(true);
    const counter = note ? counterOf(note) : null;
    expect(counter).toBeGreaterThan(Math.floor(price * 0.9));
    const taken = acceptCounter(after, note?.id ?? "");
    if (!taken.ok) throw new Error(taken.reason);
    expect(taken.world.horses.find((h) => h.id === rival.id)?.stable_id).toBe(playerId);
    expect(taken.world.messages.find((m) => m.id === note?.id)?.actions).toEqual([]);
    // A week and more later it has lapsed.
    const late = acceptCounter(
      { ...after, current_date: addDays(tomorrow, OFFERS.counterDays + 1) },
      note?.id ?? "",
    );
    if (!late.ok) throw new Error(late.reason);
    expect(late.world.horses.find((h) => h.id === rival.id)?.stable_id).not.toBe(playerId);
  });

  it("says no to a low offer, and won't hear another that week", () => {
    const made = makeOffer(rich, rival.id, 500);
    if (!made.ok) throw new Error(made.reason);
    const after = answerOffers({ ...made.world, current_date: tomorrow }, tomorrow);
    expect(after.player?.offers[0]?.outcome).toBe("refused");
    expect(after.messages.at(-1)?.subject).toMatch(/not for sale/);
    expect(offerBlocked(after, rival.id, 1_000_000)).toMatch(/said no/);
    const later = { ...after, current_date: addDays(tomorrow, OFFERS.cooldownDays) };
    expect(offerBlocked(later, rival.id, 1_000_000)).toBeNull();
  });

  it("an owner never sells below the floor, and holds a recent winner for more", () => {
    const cheap: Horse = { ...rival, value: 200 };
    const w0: World = { ...rich, horses: rich.horses.map((h) => (h.id === rival.id ? cheap : h)) };
    expect(ownerPrice(w0, cheap, rich.current_date).price).toBeGreaterThanOrEqual(OFFERS.minPrice);
    const race = rich.races[0];
    if (!race) throw new Error("race");
    const won = {
      id: "run_won",
      race_id: race.id,
      horse_id: rival.id,
      stable_id: rival.stable_id as string,
      jockey_person: "person_000001",
      date: addDays(rich.current_date, -10),
      track_id: race.track_id,
      course_id: race.course_id,
      distance_f: race.distance_f,
      going: 4,
      surface: "turf" as const,
      class: race.class,
      race_type: race.race_type,
      pattern_level: race.pattern_level,
      position: 1,
      runners: 8,
      lengths_behind: 0,
      weight_lb: 126,
      phrase: "",
      fatigue_added: 25,
      fitness_change: 0,
      staff_note: null,
      stewards_flag: false,
    };
    const withWin: World = { ...rich, runs: [...rich.runs, won] };
    const after = ownerPrice(withWin, rival, rich.current_date);
    expect(after.reasons).toContain("recent_winner");
    expect(after.price).toBeGreaterThan(ownerPrice(rich, rival, rich.current_date).price);
  });

  it("an owner asks far more for a horse with a target or a big mark", () => {
    const base = ownerPrice(rich, rival, rich.current_date).price;
    const race = rich.races.find((r) => r.status === "scheduled");
    const aimed: Horse = {
      ...rival,
      state: { ...rival.state, plan: { mode: "assistant", target_race_id: race?.id ?? null } },
    };
    const w: World = { ...rich, horses: rich.horses.map((h) => (h.id === rival.id ? aimed : h)) };
    const withTarget = ownerPrice(w, aimed, rich.current_date);
    expect(withTarget.reasons).toContain("target");
    expect(withTarget.price).toBeGreaterThan(base * 1.2);
  });
});

describe("buying a yearling off the buyer after the sale (7 Dec 2026)", () => {
  // A yearling the room bought at the 2026 sale, in a rival yard, on the day after the sale.
  const lastDay = saleDays(2026)[2] as string;
  const day = addDays(lastDay, 1);
  const yearling = (price: number, i: number): Horse => ({
    ...rival,
    id: `${rival.id}_y${i}`,
    status: "yearling",
    sale: { year: 2026, lot: 10 + i, price, buyer: "A Rival Yard", vendor: "A Stud" },
  });
  const withYearlings = (hs: Horse[]): World => ({
    ...rich,
    current_date: day,
    horses: [...rich.horses, ...hs],
  });

  it("can be offered for within three weeks of the sale, not after, nor if bought back", () => {
    const y = yearling(80_000, 0);
    const w = withYearlings([y]);
    expect(postSaleUntil(y)).toBe(addDays(lastDay, POST_SALE.days));
    expect(offerBlocked(w, y.id, 90_000)).toBeNull();
    const late = { ...w, current_date: addDays(lastDay, POST_SALE.days + 1) };
    expect(offerBlocked(late, y.id, 90_000)).toMatch(/time to buy it off the buyer has gone/);
    const back = { ...y, sale: { ...y.sale, price: null } } as Horse;
    expect(offerBlocked(withYearlings([back]), back.id, 90_000)).toMatch(/at the sales/);
    expect(offerGuide(w, y)).toBe(80_000);
  });

  it("the buyer wants a premium, more for a dearer lot, and some will not sell at all", () => {
    const hs = Array.from({ length: 40 }, (_, i) => yearling(i % 2 === 0 ? 40_000 : 300_000, i));
    const w = withYearlings(hs);
    const cheap = hs.filter((h, i) => i % 2 === 0 && !boughtToKeep(w, h));
    const dear = hs.filter((h, i) => i % 2 === 1 && !boughtToKeep(w, h));
    const keptCheap = 20 - cheap.length;
    const keptDear = 20 - dear.length;
    expect(keptCheap + keptDear).toBeGreaterThan(0);
    expect(keptDear).toBeGreaterThanOrEqual(keptCheap);
    const premium = (h: Horse) => ownerPrice(w, h, day).price / (h.sale?.price ?? 1) - 1;
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    expect(avg(cheap.map(premium))).toBeGreaterThan(0.1);
    expect(avg(dear.map(premium))).toBeGreaterThan(avg(cheap.map(premium)));
    const kept = hs.find((h) => boughtToKeep(w, h));
    if (kept) expect(ownerPrice(w, kept, day).price).toBe(Number.POSITIVE_INFINITY);
  });

  it("an offer over the buyer's price buys it; one it will not sell refuses outright", () => {
    const hs = Array.from({ length: 20 }, (_, i) => yearling(60_000, 100 + i));
    const w = withYearlings(hs);
    const sells = hs.find((h) => !boughtToKeep(w, h)) as Horse;
    const offered = makeOffer(w, sells.id, 100_000);
    if (!offered.ok) throw new Error(offered.reason);
    const after = answerOffers(offered.world, addDays(day, 1), emptyFlow());
    expect(after.horses.find((h) => h.id === sells.id)?.stable_id).toBe(playerId);
    const keeps = hs.find((h) => boughtToKeep(w, h));
    if (keeps) {
      const o = makeOffer(w, keeps.id, 1_000_000);
      if (!o.ok) throw new Error(o.reason);
      const no = answerOffers(o.world, addDays(day, 1), emptyFlow());
      expect(no.horses.find((h) => h.id === keeps.id)?.stable_id).not.toBe(playerId);
      expect(no.messages.at(-1)?.body).toContain("not for sale at any price");
    }
  });
});
