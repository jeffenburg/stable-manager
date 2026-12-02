import {
  type FirstOwnerOption,
  type Player,
  REGION_LABEL,
  type SaleCatalogue,
  type SaleLot,
  type World,
} from "@stable/sim";
import { formatMoney } from "./format";
import { ageSex, flatMark } from "./horse";

/** Words for the How you start screen (DESIGN.md §14 "New career flow"). Pure. */

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six"] as const;

/** "Knight Lodge, Newmarket. Twelve boxes, one lad, £18,000 in the bank. Pick a way in." */
export function yardRecap(world: World, player: Player): string {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  const boxes = stable?.box_count ?? 12;
  const staff = world.people.filter(
    (p) => p.role === "staff" && p.stable_id === world.player_stable_id,
  ).length;
  const boxWords = boxes === 12 ? "Twelve" : String(boxes);
  const lads = staff === 1 ? "one lad" : `${COUNT_WORDS[staff] ?? String(staff)} staff`;
  return `${player.stable_name}, ${REGION_LABEL[player.region]}. ${boxWords} boxes, ${lads}, ${formatMoney(world.difficulty.starting_cash)} in the bank. Pick a way in.`;
}

/** "Velvet Ember (3 f, unraced)" / "Autumn Beacon (7 m, OR 61)" */
export function ownerHorseLine(option: FirstOwnerOption, date: string): string {
  return option.horses
    .map((h) => {
      const mark = flatMark(h);
      return `${h.name} (${ageSex(h, date)}, ${mark === null ? "unraced" : `OR ${mark}`})`;
    })
    .join(" · ");
}

/** Three lots to show on the sales card: one early, one in the middle, one late. */
export function sampleLots(catalogue: SaleCatalogue): SaleLot[] {
  const n = catalogue.lots.length;
  if (n <= 3) return catalogue.lots;
  const picks = [1, Math.floor(n / 2), n - 2].map((i) => catalogue.lots[i]);
  return picks.filter((l): l is SaleLot => l !== undefined);
}

/** "B c by Sirocco" for an unraced lot, the name for one with form. */
export function lotHeadline(lot: SaleLot): string {
  const mark = flatMark(lot.horse);
  if (mark !== null) return lot.horse.name;
  const sire = lot.horse.sire_text.replace(/\s*\(.*\)$/, "");
  const sex = { colt: "c", filly: "f", gelding: "g", horse: "h", mare: "m" }[lot.horse.sex];
  return `${sex} by ${sire}`;
}

/** "£110/day for two horses, about £3,350 a month" */
export function feeWords(option: FirstOwnerOption): string {
  const daily = option.fee_per_day * option.horses.length;
  return `${formatMoney(daily)}/day for two horses, about ${formatMoney(Math.round((daily * 365) / 12 / 50) * 50)} a month`;
}
