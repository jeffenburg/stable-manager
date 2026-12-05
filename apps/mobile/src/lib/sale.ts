import {
  catalogue,
  type InspectionReport,
  type IsoDate,
  inspectionReport,
  lotsInRing,
  OCTOBER,
  type OctoberLot,
  type PedigreeType,
  type PedigreeWords,
  pedigreeName,
  playerBoxesFree,
  racingAge,
  roundToStep,
  type SaleBrief,
  type SaleLot,
  saleDays,
  toStep,
  valueFromAbility,
  type World,
  yearlingValue,
} from "@stable/sim";

/** The finder's price bands for the catalogue, on the low estimate. */
export const PRICE_BANDS = [
  { key: "all", label: "Any price", min: 0, max: Number.POSITIVE_INFINITY },
  { key: "u10", label: "Under £10k", min: 0, max: 10_000 },
  { key: "10to30", label: "£10–30k", min: 10_000, max: 30_000 },
  { key: "30to100", label: "£30–100k", min: 30_000, max: 100_000 },
  { key: "100up", label: "£100k+", min: 100_000, max: Number.POSITIVE_INFINITY },
] as const;
export type PriceBand = (typeof PRICE_BANDS)[number]["key"];

export interface SaleFilters {
  /** The pedigree's type: sprint, mile, middle distance, staying (DESIGN.md §11). */
  pedigree: PedigreeType | "all";
  book: number | null;
  sex: "all" | "colt" | "filly";
  band: PriceBand;
  sire: string | null;
  starred: boolean;
}

export const DEFAULT_SALE_FILTERS: SaleFilters = {
  pedigree: "all",
  book: null,
  sex: "all",
  band: "all",
  sire: null,
  starred: false,
};

/** The sale this world's date belongs to: from the catalogue note to the last day, else null. */
export function currentSale(world: World): { year: number; days: IsoDate[] } | null {
  const date = world.current_date;
  const year = Number(date.slice(0, 4));
  const days = saleDays(year);
  const from = `${year}-${OCTOBER.catalogueOn}`;
  const last = days[days.length - 1] ?? from;
  if (date < from || date > last) return null;
  return { year, days };
}

export function filterLots(
  lots: readonly OctoberLot[],
  f: SaleFilters,
  shortlist: readonly string[],
): OctoberLot[] {
  const band = PRICE_BANDS.find((b) => b.key === f.band) ?? PRICE_BANDS[0];
  const starred = new Set(shortlist);
  return lots.filter(
    (l) =>
      (f.book === null || l.book === f.book) &&
      (f.pedigree === "all" || l.pedigree?.type === f.pedigree) &&
      (f.sex === "all" || (f.sex === "filly") === (l.horse.sex === "filly")) &&
      l.estimate_low >= band.min &&
      l.estimate_low < band.max &&
      (f.sire === null || l.horse.sire_text === f.sire) &&
      (!f.starred || starred.has(l.horse.id)),
  );
}

/** The sires in a catalogue, by stud fee, with their lot counts. */
export function siresIn(
  lots: readonly OctoberLot[],
): { sire: string; fee: number; lots: number; profile: string }[] {
  const by = new Map<string, { sire: string; fee: number; lots: number; profile: string }>();
  for (const l of lots) {
    const row = by.get(l.horse.sire_text) ?? {
      sire: l.horse.sire_text,
      fee: l.sire_fee,
      lots: 0,
      profile: l.pedigree?.sire ?? "",
    };
    row.lots++;
    by.set(l.horse.sire_text, row);
  }
  return [...by.values()].sort((a, b) => b.fee - a.fee || (a.sire < b.sire ? -1 : 1));
}

/** "£12,500" / "£1.2m" */
export function saleMoney(n: number): string {
  if (n >= 1_000_000) return `£${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}m`;
  return `£${Math.round(n).toLocaleString("en-GB")}`;
}

/** "£12–15k", as the career-start catalogue has it ("£4.5–6k" below ten thousand). */
export function estimateWords(l: OctoberLot): string {
  const k = (n: number) =>
    n >= 10_000 ? String(Math.round(n / 1000)) : String(Math.round(n / 500) / 2);
  return `£${k(l.estimate_low)}–${k(l.estimate_high)}k`;
}

/** "c by Golden Harbour", as the career-start catalogue heads an unraced lot. */
export function lotHeadlineOf(l: OctoberLot): string {
  return `${l.horse.sex === "filly" ? "f" : "c"} by ${pedigreeName(l.horse.sire_text)}`;
}

/** Boxes the yard has for yearlings, counting the ones already bought. */
export function boxesFreeForYearlings(world: World): number {
  return Math.max(0, playerBoxesFree(world));
}

/** What happened to a lot, or null while it is still to sell. */
export function lotOutcome(l: OctoberLot, stableName: string | null): string | null {
  const s = l.horse.sale;
  if (!s) return null;
  if (s.price === null) return "Bought back";
  if (stableName && s.buyer === stableName) return `Ours · ${saleMoney(s.price)}`;
  return `${saleMoney(s.price)} · ${s.buyer.replace(/ \((agent|trainer|owner)\)$/, "")}`;
}

/** "Golden Harbour colt" */
export function lotShortTitle(l: OctoberLot): string {
  return `${pedigreeName(l.horse.sire_text)} ${l.horse.sex === "filly" ? "filly" : "colt"}`;
}

/** Home's line for the sale, or null outside the sale's weeks. */
export function saleCard(
  world: World,
): { title: string; subtitle: string; urgent: boolean } | null {
  const sale = currentSale(world);
  if (!sale) return null;
  const lots = catalogue(world, sale.year);
  if (lots.length === 0) return null;
  const ring = lotsInRing(world);
  const day = sale.days.indexOf(world.current_date);
  const starred = world.player?.sale_shortlist.length ?? 0;
  if (day >= 0) {
    return {
      title: `The ${OCTOBER.sale} · day ${day + 1}`,
      subtitle:
        ring.length > 0
          ? `${ring.length} of your starred ${ring.length === 1 ? "lot is" : "lots are"} in the ring today ›`
          : `Book ${day + 1} is selling · ${starred} starred ›`,
      urgent: ring.length > 0,
    };
  }
  const first = sale.days[0] ?? "";
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const when = `${Number(first.slice(8, 10))} ${m[Number(first.slice(5, 7)) - 1]}`;
  return {
    title: `The ${OCTOBER.sale}`,
    subtitle: `Catalogue out · ${lots.length} lots from ${when} · ${starred} starred ›`,
    urgent: false,
  };
}

/** Who gives the yard's view at a sale: the assistant trainer, else the head lad, else "your eye". */
export function adviserName(world: World): string {
  const staff = world.people.filter(
    (p) => p.role === "staff" && p.stable_id === world.player_stable_id,
  );
  const pick =
    staff.find((p) => p.role === "staff" && p.attributes.staff_role === "assistant_trainer") ??
    staff.find((p) => p.role === "staff" && p.attributes.staff_role === "head_lad");
  return pick ? pick.first_name : "your eye";
}

/**
 * The pedigree in a sentence, for the press card (DESIGN.md §11 "Shopping with a brief"):
 * "By Golden Harbour, who gets stayers · slow to mature. The dam won over 1m4f."
 */
export function pedigreeReading(p: PedigreeWords, sireText: string): string {
  return `By ${pedigreeName(sireText)}, who ${p.sire}. The dam ${damClause(p.dam)}.`;
}

/** The record as the end of "The dam …": "won a maiden over 1m2f", "was a Listed winner over 7f". */
function damClause(record: string): string {
  return record.startsWith("won") ? record : `was ${record}`;
}

/** "staying pedigree · dam won over 1m4f" */
export function pedigreeLine(p: PedigreeWords): string {
  return `${p.typeWords} · dam ${p.dam}`;
}

/** The pedigree's trip for the press card: "1m3f–1m5f?" */
export function pedigreeTripWords(p: PedigreeWords): string {
  return `${p.tripWords}?`;
}

/** The stand-in's count: "Lucy: 4 of the 9 to come fit" or "Lucy: 14 fit, 3 of them on day one". */
export function fitCountWords(
  adviser: string,
  brief: SaleBrief | null,
  fits: number,
  of: number,
  dayOne?: number,
): string {
  if (!brief) return `${adviser} marks the lots that fit`;
  if (fits === 0) return `${adviser}: nothing fits; loosen the brief?`;
  if (dayOne !== undefined) return `${adviser}: ${fits} fit, ${dayOne} of them on day one`;
  return `${adviser}: ${fits} of the ${of} fit`;
}

/** The trainer's look at a career-start lot: its ability now, priced as the lot is valued. */
export function startReport(world: World, lot: SaleLot): InspectionReport {
  const age = racingAge(lot.horse.dob, world.current_date);
  return inspectionReport(world, lot.horse, {
    basis: "ability",
    price: (read) => roundToStep(valueFromAbility(read, age)),
    estimateHigh: lot.estimate_high,
  });
}

/** The trainer's look at an October yearling: its potential, priced as the trade would. */
export function octoberReport(world: World, lot: OctoberLot): InspectionReport {
  return inspectionReport(world, lot.horse, {
    basis: "potential",
    price: (read) => toStep(yearlingValue(read)),
    estimateHigh: lot.estimate_high,
  });
}

/**
 * The adviser introduced, for the first screens a new player sees (5 Dec 2026, "who's
 * Megan?"): "Megan, your head lad", "Tom, your assistant trainer", or "You".
 */
export function adviserIntro(world: World): string {
  const staff = world.people.filter(
    (p) => p.role === "staff" && p.stable_id === world.player_stable_id,
  );
  const assistant = staff.find(
    (p) => p.role === "staff" && p.attributes.staff_role === "assistant_trainer",
  );
  if (assistant) return `${assistant.first_name}, your assistant trainer`;
  const headLad = staff.find((p) => p.role === "staff" && p.attributes.staff_role === "head_lad");
  if (headLad) return `${headLad.first_name}, your head lad`;
  return "You";
}
