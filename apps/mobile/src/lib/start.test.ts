import {
  createRng,
  generateWorld,
  registerPlayer,
  startingOwners,
  startingSales,
  startPlayerStable,
} from "@stable/sim";
import { describe, expect, it } from "vitest";
import {
  estimateWords,
  feeWords,
  lotCaption,
  lotHeadline,
  ownerHorseLine,
  saleCountWords,
  sampleLots,
  yardRecap,
} from "./start";

describe("how you start words", () => {
  const base = startPlayerStable(generateWorld("42"));
  const world = registerPlayer(base, {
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
  const player = world.player;
  if (!player) throw new Error("no player");

  it("recaps the yard", () => {
    expect(yardRecap(world, player)).toMatch(
      /^Knight Lodge, Newmarket\. Twelve boxes, (one lad|\w+ staff), £18,000 in the bank\. Pick a way in\.$/,
    );
  });

  it("writes the owner's horses and fee", () => {
    const option = startingOwners(world, createRng("o"))[0];
    if (!option) throw new Error("no option");
    expect(ownerHorseLine(option, world.current_date)).toMatch(
      /^.+ \(\d [cfghm], (unraced|OR \d+)\) · .+ \(\d [cfghm], (unraced|OR \d+)\)$/,
    );
    expect(feeWords(option)).toMatch(/^£\d+\/day for two horses, about £[\d,]+ a month$/);
  });

  it("writes the catalogue lines and counts", () => {
    const sale = startingSales(world, createRng("s"));
    for (const lot of sale.lots) {
      expect(estimateWords(lot)).toMatch(/^£\d+–\d+k$/);
      const caption = lotCaption(lot, world);
      if (lot.horse.state.handicap_marks[0]?.mark === null) {
        expect(caption).toMatch(
          /^unraced · (sprint|mile|middle-distance|staying) pedigree · dam .+$/,
        );
      } else {
        expect(caption).toMatch(/^\dyo [cfghm] · OR \d+ · [a-z? -]+ · est \d+–\d+k$/);
      }
    }
    expect(saleCountWords(sale)).toBe("0 bought · 0 outbid · 10 to come");
  });

  it("samples three lots and headlines them", () => {
    const sale = startingSales(world, createRng("s"));
    const picks = sampleLots(sale);
    expect(picks).toHaveLength(3);
    expect(new Set(picks.map((l) => l.number)).size).toBe(3);
    for (const lot of sale.lots) {
      const line = lotHeadline(lot);
      expect(line.length).toBeGreaterThan(2);
      if (lot.horse.state.handicap_marks[0]?.mark === null) expect(line).toMatch(/^[cfghm] by /);
    }
  });
});
