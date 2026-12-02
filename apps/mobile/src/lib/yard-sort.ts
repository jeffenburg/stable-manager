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
}

/**
 * Stable sorts for the Yard. "Next run" has nothing to order by until
 * entries exist, so it falls back to name. Ties always break by name then id.
 */
export function sortHorses(
  horses: readonly Horse[],
  sort: YardSort,
  ctx: YardSortContext,
): Horse[] {
  const byName = (a: Horse, b: Horse) => a.name.localeCompare(b.name) || compareIds(a.id, b.id);
  const sorted = [...horses];
  switch (sort) {
    case "next":
      return sorted.sort(byName);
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
