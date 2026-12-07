import {
  catalogue,
  choosePlayerStable,
  generateWorld,
  makeCrop,
  type SilksSpec,
  toggleShortlist,
} from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  currentSale,
  DEFAULT_SALE_FILTERS,
  estimateWords,
  filterLots,
  fitCountWords,
  lotOutcome,
  saleCard,
  saleMoney,
  siresIn,
} from "./sale";

const generated = generateWorld("42");
const player = choosePlayerStable(generated);
const base = {
  ...makeCrop({ ...generated, player_stable_id: player.id }, 2026, "2026-09-01"),
  player: {
    name: "Test",
    stable_name: player.name,
    region: "newmarket" as const,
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
    tier: "licensed" as const,
    vacancy: null,
    applicants: [],
    poach: null,
    renewal: null,
    race_orders: [],
    following_jockeys: [],
  },
};
const lots = catalogue(base, 2026);

describe("the sale in the app", () => {
  it("knows the sale's weeks", () => {
    expect(currentSale({ ...base, current_date: "2026-09-14" })).toBeNull();
    expect(currentSale({ ...base, current_date: "2026-09-15" })?.year).toBe(2026);
    expect(currentSale({ ...base, current_date: "2026-10-16" })).toBeNull();
  });

  it("filters by day, sex, price, sire and the stars", () => {
    expect(filterLots(lots, DEFAULT_SALE_FILTERS, [])).toHaveLength(lots.length);
    const day2 = filterLots(lots, { ...DEFAULT_SALE_FILTERS, book: 2 }, []);
    expect(day2.every((l) => l.book === 2)).toBe(true);
    const fillies = filterLots(lots, { ...DEFAULT_SALE_FILTERS, sex: "filly" }, []);
    expect(fillies.every((l) => l.horse.sex === "filly")).toBe(true);
    const cheap = filterLots(lots, { ...DEFAULT_SALE_FILTERS, band: "u10" }, []);
    expect(cheap.every((l) => l.estimate_low < 10_000)).toBe(true);
    const sires = siresIn(lots);
    expect(sires[0]?.fee).toBeGreaterThanOrEqual(sires[sires.length - 1]?.fee ?? 0);
    const bySire = filterLots(lots, { ...DEFAULT_SALE_FILTERS, sire: sires[0]?.sire ?? "" }, []);
    expect(bySire).toHaveLength(sires[0]?.lots ?? -1);
    const one = lots[3]?.horse.id ?? "";
    expect(filterLots(lots, { ...DEFAULT_SALE_FILTERS, starred: true }, [one])).toHaveLength(1);
  });

  it("words money, estimates and outcomes", () => {
    expect(saleMoney(12_500)).toBe("£12,500");
    expect(saleMoney(1_250_000)).toBe("£1.3m");
    const lot = lots[0];
    if (!lot) throw new Error("no lot");
    expect(estimateWords(lot)).toMatch(/^£[0-9.]+–[0-9.]+k$/);
    expect(lotOutcome(lot, player.name)).toBeNull();
    const sold = {
      ...lot,
      horse: {
        ...lot.horse,
        sale: { year: 2026, lot: 1, price: 40_000, buyer: "Smith Bloodstock (agent)", vendor: "x" },
      },
    };
    expect(lotOutcome(sold, player.name)).toBe("£40,000 · Smith Bloodstock");
  });

  it("puts the sale on Home from the catalogue to the last day", () => {
    expect(saleCard({ ...base, current_date: "2026-09-01" })).toBeNull();
    const before = saleCard({ ...base, current_date: "2026-09-20" });
    expect(before?.subtitle).toMatch(/Catalogue out · \d+ lots/);
    const pick = lots.find((l) => l.book === 1);
    if (!pick) throw new Error("no lot");
    const starred = toggleShortlist({ ...base, current_date: pick.day }, pick.horse.id);
    const on = saleCard(starred);
    expect(on?.urgent).toBe(true);
    expect(on?.subtitle).toMatch(/1 of your starred lot is in the ring/);
  });
});

describe("the brief's words", () => {
  it("counts what fits in the stand-in's voice", () => {
    const brief = {
      trip: "staying",
      sex: "colt",
      maturity: "any",
      experience: "any",
      max_price: 30_000,
    } as const;
    expect(fitCountWords("Lucy", null, 0, 10)).toBe("Lucy marks the lots that fit");
    expect(fitCountWords("Lucy", brief, 0, 10)).toMatch(/nothing fits/);
    expect(fitCountWords("Lucy", brief, 4, 9)).toBe("Lucy: 4 of the 9 fit");
    expect(fitCountWords("Lucy", brief, 14, 524, 3)).toBe("Lucy: 14 fit, 3 of them on day one");
  });
});
