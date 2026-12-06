import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import { emptyFlow } from "../money/money";
import type { Jockey, World } from "../schema";
import { registerPlayer } from "../start/player";
import { standingOf } from "./booking";
import {
  acceptRetainerCounter,
  monthsLeft,
  offerRetainer,
  releaseRetainer,
  retainedBy,
  retainerBand,
  retainerMonth,
  retainerOptions,
  retainersYearEnd,
} from "./retainers";

const base: World = registerPlayer(startPlayerStable(generateWorld("42")), {
  name: "Mark Knight",
  stable_name: "Knight Lodge",
  region: "newmarket",
  silks: {
    body: "sash",
    body_colour: "royal blue",
    body_colour_2: "white",
    sleeves: "plain",
    sleeve_colour: "royal blue",
    cap: "plain",
    cap_colour: "white",
  },
});
const playerId = base.player_stable_id as string;
const jockeys = base.people.filter((p): p is Jockey => p.role === "jockey");
const journeyman = jockeys.find(
  (j) => standingOf(j) === "journeyman" && (j.retainers ?? []).length === 0,
) as Jockey;
const elite = jockeys.filter((j) => standingOf(j) === "elite");

describe("retainers (DESIGN.md §7, brief 6.8 §4, 5 Dec 2026)", () => {
  it("the AI's best yards hold first call on most of the elite riders", () => {
    const held = elite.filter((j) => (j.retainers ?? []).some((r) => r.call === "first"));
    expect(held.length).toBeGreaterThanOrEqual(elite.length - 1);
    // So the player can offer them only second call, and a Licensed yard no elite first call at all.
    for (const j of held) expect(retainerOptions(base, j.id).calls).toEqual(["second"]);
  });

  it("one round: yes at the asking price, a counter within the band, no below it", () => {
    const [lo, ask] = retainerBand(journeyman, "first");
    expect(offerRetainer(base, journeyman.id, "first", lo - 100).kind).toBe("declined");
    const counter = offerRetainer(base, journeyman.id, "first", lo);
    expect(counter.kind).toBe("counter");
    if (counter.kind === "counter") expect(counter.fee).toBe(ask);
    const flow = emptyFlow();
    const yes = offerRetainer(base, journeyman.id, "first", ask, base.current_date, flow);
    if (yes.kind !== "accepted") throw new Error("not accepted");
    expect(retainedBy(yes.world, playerId, "first")?.id).toBe(journeyman.id);
    expect(yes.world.transactions.at(-1)?.category).toBe("retainer");
    expect(flow.out).toBeGreaterThan(0);
    expect(yes.world.messages.at(-1)?.subject).toMatch(/signs/);
    // Taking a counter signs at the asking price.
    const taken = acceptRetainerCounter(base, journeyman.id, "first");
    expect(retainedBy(taken, playerId, "first")?.id).toBe(journeyman.id);
  });

  it("charges a twelfth a month to December, tips a horse, and ends on 31 December", () => {
    const [, ask] = retainerBand(journeyman, "first");
    const yes = offerRetainer(base, journeyman.id, "first", ask);
    if (yes.kind !== "accepted") throw new Error("not accepted");
    const year = base.current_date.slice(0, 4);
    expect(monthsLeft(`${year}-06-10`)).toBe(7);
    const flow = emptyFlow();
    const month = retainerMonth(yes.world, `${year}-06-01`, flow);
    expect(month.transactions.at(-1)?.amount).toBe(-Math.round(ask / 12 / 100) * 100);
    const end = retainersYearEnd(month, `${year}-12-31`);
    expect(retainedBy(end, playerId, "first", `${Number(year) + 1}-01-01`)).toBeNull();
    expect(end.messages.at(-1)?.subject).toMatch(/retainer ends today/);
    // The AI yards renew.
    const aiHeld = end.people.filter(
      (p) =>
        p.role === "jockey" &&
        (p.retainers ?? []).some((r) => r.ends === `${Number(year) + 1}-12-31`),
    );
    expect(aiHeld.length).toBeGreaterThan(0);
  });

  it("a release ends it, with a note from the agent", () => {
    const [, ask] = retainerBand(journeyman, "first");
    const yes = offerRetainer(base, journeyman.id, "first", ask);
    if (yes.kind !== "accepted") throw new Error("not accepted");
    const gone = releaseRetainer(yes.world, journeyman.id, base.current_date, "released");
    expect(retainedBy(gone, playerId, "first")).toBeNull();
    expect(gone.messages.at(-1)?.kind).toBe("booking");
  });
});
