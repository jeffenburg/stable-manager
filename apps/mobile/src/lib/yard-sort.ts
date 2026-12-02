import { compareIds, type Horse, racingAge } from "@stable/sim";
import { flatMark } from "./horse";

export const YARD_SORTS = [
  { key: "next", label: "Next run" },
  { key: "fitness", label: "Fitness" },
  { key: "mark", label: "Mark" },
  { key: "age", label: "Age" },
  { key: "owner", label: "Owner" },
] as const;
export type YardSort = (typeof YARD_SORTS)[number]["key"];

export interface YardSortContext {
  currentDate: string;
  ownerName: (horse: Horse) => string;
  /** Smaller sorts first: today's runners, then entries by date, then recent runs. */
  nextRunKey?: (horse: Horse) => string;
}

/**
 * Stable sorts for the Yard. "Next run" puts today's runners first, then entries by
 * date, then horses that ran in the last two days. Ties always break by name then id.
 */
export function sortHorses(
  horses: readonly Horse[],
  sort: YardSort,
  ctx: YardSortContext,
): Horse[] {
  const byName = (a: Horse, b: Horse) => a.name.localeCompare(b.name) || compareIds(a.id, b.id);
  const sorted = [...horses];
  switch (sort) {
    case "next": {
      const key = ctx.nextRunKey;
      if (!key) return sorted.sort(byName);
      return sorted.sort((a, b) => key(a).localeCompare(key(b)) || byName(a, b));
    }
    case "fitness":
      return sorted.sort((a, b) => b.state.fitness - a.state.fitness || byName(a, b));
    case "mark":
      return sorted.sort((a, b) => {
        const ma = flatMark(a);
        const mb = flatMark(b);
        if (ma === null && mb === null) return byName(a, b);
        if (ma === null) return 1;
        if (mb === null) return -1;
        return mb - ma || byName(a, b);
      });
    case "age":
      return sorted.sort(
        (a, b) =>
          racingAge(b.dob, ctx.currentDate) - racingAge(a.dob, ctx.currentDate) || byName(a, b),
      );
    case "owner":
      return sorted.sort(
        (a, b) => ctx.ownerName(a).localeCompare(ctx.ownerName(b)) || byName(a, b),
      );
  }
}
