import {
  compareIds,
  formatDistance,
  formFor,
  type Horse,
  impliedMark,
  MONEY,
  REGIMES,
  type RegimeIndex,
  regimeToday,
  type World,
} from "@stable/sim";
import { typeColors } from "../ui/tokens";
import { ageSex, flatMark, nextRun, nextRunSortKey, typeCode } from "./horse";
import { markDelta, recentMarkChange } from "./marks";

/**
 * The Yard's views (DESIGN.md §14 "Yard views"): which columns the one-line
 * rows show, how each is rendered and sorted. Pure; the list component only
 * lays cells out. Numbers that are attributes are flagged `banded` so the
 * row colours them; a day-on-day change comes back as `delta`.
 */

export const YARD_VIEWS = [
  { key: "general", label: "General" },
  { key: "fitness", label: "Fitness" },
  { key: "attributes", label: "Attributes" },
  { key: "form", label: "Form" },
  { key: "owners", label: "Owners" },
] as const;
export type YardView = (typeof YARD_VIEWS)[number]["key"];

export interface Cell {
  text: string;
  /** Colour the number by the attribute band. */
  banded?: number;
  /** Day-on-day change, shown as a small arrow. */
  delta?: number;
  /** The arrow is green when the number falls (fatigue), not when it rises. */
  lowerIsBetter?: boolean;
  tone?: "accent" | "good" | "warn" | "bad" | "muted";
  /** A pill rather than text; `color` makes it a solid colour. */
  pill?: boolean;
  color?: string;
}

export interface Column {
  key: string;
  label: string;
  width: number;
  align: "left" | "center" | "right";
  cell: (horse: Horse, ctx: YardContext) => Cell;
  /** Sort value; null sorts last. Strings sort ascending by default, numbers descending. */
  sortValue: (horse: Horse, ctx: YardContext) => number | string | null;
  /** Direction when first tapped. */
  defaultDir: "asc" | "desc";
  /** Tapping this cell opens the profile on this tab instead of the default (the regime → Training). */
  opensTab?: "profile" | "form" | "training" | "staff" | "finance";
}

export interface YardContext {
  world: World;
  /** Career prize money by horse id, gross (one pass over the runs, built by the screen). */
  earnings: ReadonlyMap<string, number>;
  /** What the regime chooser reads, built once by the screen. */
  regimes: RegimeIndex;
  ownerName: (horse: Horse) => string;
  feePerDay: number;
  /** The player's trainer: a horse with this owner is the player's own. */
  trainerPerson: string;
}

/** What one of the yard's own horses costs a day: feed, and the month's vet and farrier spread. */
export const OWN_KEEP_PER_DAY = MONEY.feedPerHorsePerDay + MONEY.routinePerHorsePerMonth / 30;

const isOwn = (h: Horse, ctx: YardContext) => h.owner_id === ctx.trainerPerson;

export interface SortState {
  key: string;
  dir: "asc" | "desc";
}

/** The wide band at which an attribute shows "?" instead of a number. */
export const WIDE_SD = 10;

const record = (h: Horse) => h.state.handicap_marks.find((m) => m.code === "flat");

function attribute(
  key: "speed" | "acceleration" | "stamina" | "cruising" | "gate",
  label: string,
): Column {
  return {
    key,
    label,
    width: 32,
    // Centred, header and figure (7 Dec 2026).
    align: "center",
    cell: (h) => {
      const e = h.perceived_attributes[key];
      return e.sd >= WIDE_SD
        ? { text: "?", tone: "muted" }
        : { text: String(Math.round(e.mean)), banded: Math.round(e.mean) };
    },
    sortValue: (h) => h.perceived_attributes[key].mean,
    defaultDir: "desc",
  };
}

function dynamic(
  key: "fitness" | "fatigue" | "freshness" | "condition",
  label: string,
  width = 40,
): Column {
  return {
    key,
    label,
    width,
    align: "right",
    cell: (h) => {
      const value = Math.round(h.state[key]);
      const before = h.state.yesterday?.[key];
      const delta = before === undefined ? 0 : Math.round(h.state[key] - before);
      const tone =
        key === "fatigue"
          ? value >= 70
            ? "bad"
            : value >= 40
              ? "warn"
              : "good"
          : key === "fitness"
            ? undefined
            : value < 40
              ? "warn"
              : "good";
      return key === "fitness"
        ? { text: String(value), banded: value, delta }
        : { text: String(value), tone, delta, lowerIsBetter: key === "fatigue" };
    },
    sortValue: (h) => h.state[key],
    defaultDir: "desc",
  };
}

const regime: Column = {
  key: "regime",
  label: "Regime",
  width: 40,
  align: "center",
  cell: (h, ctx) => {
    const r = regimeToday(h, ctx.world, ctx.world.current_date, ctx.regimes).regime;
    return {
      text: REGIMES[r.kind].code,
      tone: REGIMES[r.kind].work ? "accent" : r.kind === "box_rest" ? "bad" : "muted",
    };
  },
  sortValue: (h, ctx) =>
    REGIMES[regimeToday(h, ctx.world, ctx.world.current_date, ctx.regimes).regime.kind].code,
  defaultDir: "asc",
  opensTab: "training",
};

export const TRACK_ABBREV: Record<string, string> = {
  track_newmarket_rowley: "Nmkt",
  track_newmarket_july: "Nmkt",
  track_ascot: "Ascot",
  track_york: "York",
  track_goodwood: "Gdwd",
  track_doncaster: "Donc",
  track_sandown: "Sand",
  track_kempton_aw: "Kemp",
  track_lingfield_aw: "Ling",
  track_wolverhampton_aw: "Wolv",
  track_chester: "Ches",
  track_haydock: "Hayd",
  track_epsom: "Epsm",
  track_newbury: "Nbry",
  track_windsor: "Wind",
  track_leicester: "Leic",
  track_nottingham: "Nott",
  track_pontefract: "Pont",
  track_beverley: "Bev",
  track_redcar: "Redc",
  track_ripon: "Ripon",
  track_yarmouth: "Yarm",
  track_bath: "Bath",
  track_brighton: "Brig",
  track_salisbury: "Salis",
  track_newcastle_aw: "Newc",
  track_southwell_aw: "Sthl",
  track_chelmsford_aw: "Chel",
};

/** "3-1-5": the last six placings, oldest first, 0 for tenth or worse. */
export function formFigures(world: World, horse: Horse): string {
  const runs = formFor(world, horse.id).slice(0, 6).reverse();
  return runs.map((r) => (r.position >= 10 ? "0" : String(r.position))).join("");
}

/** "2nd Nmkt 7f" for the latest run. */
export function lastRunWords(world: World, horse: Horse): string {
  const last = formFor(world, horse.id)[0];
  if (!last) return "—";
  const place = last.position === 1 ? "Won" : ordinal(last.position);
  return `${place} ${TRACK_ABBREV[last.track_id] ?? "?"} ${formatDistance(last.distance_f)}`;
}

/** The best rating a horse has achieved on the public record: its mark or its best implied run. */
export function bestRating(world: World, horse: Horse): number | null {
  const runs = formFor(world, horse.id);
  const best = runs.reduce<number | null>((b, r) => {
    const m = Math.round(impliedMark(r));
    return b === null || m > b ? m : b;
  }, null);
  const mark = flatMark(horse);
  if (best === null) return mark;
  return mark === null ? best : Math.max(best, mark);
}

export function ownerMood(world: World, horse: Horse): { text: string; tone: Cell["tone"] } {
  const owner = world.people.find((p) => p.id === horse.owner_id);
  const r = owner?.relationship_to_player ?? 0;
  if (r >= 30) return { text: "Happy", tone: "good" };
  if (r <= -30) return { text: "Unhappy", tone: "bad" };
  return { text: "Fine", tone: "muted" };
}

export const COLUMNS: Record<YardView, Column[]> = {
  general: [
    {
      key: "age",
      label: "Age",
      width: 30,
      align: "center",
      cell: (h, ctx) => ({ text: ageSex(h, ctx.world.current_date) }),
      sortValue: (h) => h.dob,
      defaultDir: "desc",
    },
    {
      key: "type",
      label: "Type",
      width: 36,
      align: "center",
      cell: (h) => {
        const code = typeCode(h);
        return { text: code, pill: true, color: typeColors[code] };
      },
      sortValue: (h) => typeCode(h),
      defaultDir: "asc",
    },
    {
      key: "mark",
      label: "OR",
      width: 32,
      align: "right",
      cell: (h) => ({ text: flatMark(h) === null ? "—" : String(flatMark(h)) }),
      sortValue: (h) => flatMark(h),
      defaultDir: "desc",
    },
    {
      key: "next",
      label: "Next",
      width: 64,
      align: "right",
      cell: (h, ctx) => {
        const n = nextRun(h, ctx.world);
        return {
          text: n.text,
          tone:
            n.kind === "today"
              ? "accent"
              : n.kind === "injured"
                ? "bad"
                : n.kind === "ran"
                  ? "muted"
                  : undefined,
        };
      },
      sortValue: (h, ctx) => nextRunSortKey(h, ctx.world),
      defaultDir: "asc",
    },
  ],
  fitness: [
    dynamic("fitness", "Fit"),
    dynamic("fatigue", "Ftg"),
    dynamic("freshness", "Frsh"),
    dynamic("condition", "Well"),
    regime,
  ],
  attributes: [
    attribute("speed", "Spd"),
    attribute("acceleration", "Acc"),
    attribute("stamina", "Sta"),
    attribute("cruising", "Cru"),
    attribute("gate", "Gte"),
  ],
  form: [
    {
      key: "runs",
      label: "Runs",
      width: 30,
      align: "right",
      cell: (h) => ({ text: String(record(h)?.runs_count ?? 0) }),
      sortValue: (h) => record(h)?.runs_count ?? 0,
      defaultDir: "desc",
    },
    {
      key: "wins",
      label: "Wins",
      width: 30,
      align: "right",
      cell: (h) => ({ text: String(record(h)?.wins ?? 0) }),
      sortValue: (h) => record(h)?.wins ?? 0,
      defaultDir: "desc",
    },
    {
      key: "markTrend",
      label: "OR",
      width: 44,
      align: "right",
      // The mark with the handicapper's latest move as the arrow; down is green for a handicapper.
      cell: (h, ctx) => {
        const mark = flatMark(h);
        const delta = markDelta(recentMarkChange(h, ctx.world.current_date));
        return mark === null
          ? { text: "—", tone: "muted" }
          : { text: String(mark), delta, lowerIsBetter: true };
      },
      sortValue: (h) => flatMark(h),
      defaultDir: "desc",
    },
    {
      key: "last",
      label: "Last run",
      width: 104,
      align: "left",
      cell: (h, ctx) => ({ text: lastRunWords(ctx.world, h), tone: "muted" }),
      sortValue: (h, ctx) => formFor(ctx.world, h.id)[0]?.date ?? null,
      defaultDir: "desc",
    },
    {
      key: "figures",
      label: "Form",
      width: 52,
      align: "right",
      cell: (h, ctx) => ({ text: formFigures(ctx.world, h) || "—", tone: "muted" }),
      sortValue: (h, ctx) => formFor(ctx.world, h.id)[0]?.position ?? null,
      defaultDir: "asc",
    },
    {
      key: "best",
      label: "Best",
      width: 32,
      align: "right",
      cell: (h, ctx) => {
        const b = bestRating(ctx.world, h);
        return { text: b === null ? "—" : String(b) };
      },
      sortValue: (h, ctx) => bestRating(ctx.world, h),
      defaultDir: "desc",
    },
  ],
  // The player's own horses (6 Dec 2026, "most of it makes no sense if it's my horse"): the
  // owner is You, the day's money is their keep going out rather than a fee coming in, and
  // the owner's mood is whether the horse is staying or on the market.
  owners: [
    {
      key: "owner",
      label: "Owner",
      width: 78,
      align: "left",
      cell: (h, ctx) =>
        isOwn(h, ctx) ? { text: "You", tone: "accent" } : { text: ctx.ownerName(h) },
      // Yours first, ahead of the owners in name order.
      sortValue: (h, ctx) => (isOwn(h, ctx) ? "" : ctx.ownerName(h)),
      defaultDir: "asc",
    },
    {
      key: "fee",
      label: "£/day",
      width: 40,
      align: "right",
      cell: (h, ctx) =>
        isOwn(h, ctx)
          ? { text: `−£${Math.round(OWN_KEEP_PER_DAY)}`, tone: "warn" }
          : { text: `£${Math.round(ctx.feePerDay)}` },
      sortValue: (h, ctx) => (isOwn(h, ctx) ? -OWN_KEEP_PER_DAY : ctx.feePerDay),
      defaultDir: "desc",
    },
    {
      key: "value",
      label: "Value",
      width: 42,
      align: "right",
      cell: (h) => ({ text: compactMoney(h.value) }),
      sortValue: (h) => h.value,
      defaultDir: "desc",
    },
    {
      key: "earnings",
      label: "Won",
      width: 36,
      align: "right",
      cell: (h, ctx) => {
        const won = ctx.earnings.get(h.id) ?? 0;
        return won > 0 ? { text: compactMoney(won) } : { text: "—", tone: "muted" };
      },
      sortValue: (h, ctx) => ctx.earnings.get(h.id) ?? 0,
      defaultDir: "desc",
    },
    {
      key: "mood",
      label: "Owner",
      width: 56,
      align: "right",
      cell: (h, ctx) =>
        isOwn(h, ctx)
          ? h.status === "for_sale"
            ? { text: "For sale", tone: "warn", pill: true }
            : { text: "Yours", tone: "accent", pill: true }
          : { ...ownerMood(ctx.world, h), pill: true },
      // Owners by how they feel about the yard; yours after them, the ones for sale last.
      sortValue: (h, ctx) =>
        isOwn(h, ctx)
          ? h.status === "for_sale"
            ? -1000
            : -999
          : (ctx.world.people.find((p) => p.id === h.owner_id)?.relationship_to_player ?? 0),
      defaultDir: "desc",
    },
  ],
};

/** Each view's sort when first opened. */
export const DEFAULT_SORT: Record<YardView, SortState> = {
  general: { key: "next", dir: "asc" },
  fitness: { key: "fitness", dir: "desc" },
  attributes: { key: "speed", dir: "desc" },
  form: { key: "runs", dir: "desc" },
  owners: { key: "owner", dir: "asc" },
};

/** The next sort after tapping a header: a new column at its default, the same column reversed. */
export function nextSort(current: SortState, column: Column | "name"): SortState {
  const key = column === "name" ? "name" : column.key;
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: column === "name" ? "asc" : column.defaultDir };
}

/**
 * The Fitness view's two lists (7 Dec 2026, the user: "so we know who's away for the winter"):
 * the horses in training, then those turned out on today's regime, each keeping the sort.
 */
export function splitTurnedOut(
  horses: readonly Horse[],
  ctx: YardContext,
): { here: Horse[]; away: Horse[] } {
  const here: Horse[] = [];
  const away: Horse[] = [];
  for (const h of horses) {
    const r = regimeToday(h, ctx.world, ctx.world.current_date, ctx.regimes).regime;
    (r.kind === "turned_out" ? away : here).push(h);
  }
  return { here, away };
}

/** Sort by a column (or the name), nulls last, ties by name then id. */
export function sortYard(
  horses: readonly Horse[],
  view: YardView,
  sort: SortState,
  ctx: YardContext,
): Horse[] {
  const byName = (a: Horse, b: Horse) => a.name.localeCompare(b.name) || compareIds(a.id, b.id);
  const column = COLUMNS[view].find((c) => c.key === sort.key);
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...horses].sort((a, b) => {
    if (!column) return sign * byName(a, b);
    const va = column.sortValue(a, ctx);
    const vb = column.sortValue(b, ctx);
    if (va === null && vb === null) return byName(a, b);
    if (va === null) return 1;
    if (vb === null) return -1;
    const cmp =
      typeof va === "number" && typeof vb === "number"
        ? va - vb
        : String(va).localeCompare(String(vb));
    return sign * cmp || byName(a, b);
  });
}

function compactMoney(amount: number): string {
  if (amount >= 1_000_000) return `£${(amount / 1_000_000).toFixed(1)}m`;
  if (amount >= 10_000) return `£${Math.round(amount / 1000)}k`;
  if (amount >= 1_000) return `£${(amount / 1000).toFixed(1)}k`;
  return `£${Math.round(amount)}`;
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  const s = n % 10;
  return `${n}${s === 1 ? "st" : s === 2 ? "nd" : s === 3 ? "rd" : "th"}`;
}
