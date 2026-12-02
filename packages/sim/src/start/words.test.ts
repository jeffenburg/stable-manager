import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { pressEstimate } from "../perception";
import { createRng } from "../rng";
import { startingSales } from "./sales";
import {
  isUnracedLot,
  lotGoing,
  lotReading,
  lotSubtitle,
  lotTags,
  lotTitle,
  lotTrip,
  pressCaption,
} from "./words";

describe("lot words", () => {
  const world = startPlayerStable(generateWorld("42"));
  const sale = startingSales(world, createRng("w"));
  const date = world.current_date;

  it("titles, subtitles and tags every lot from public information", () => {
    for (const lot of sale.lots) {
      const p = pressEstimate(lot.horse, []);
      if (isUnracedLot(lot)) {
        expect(lotTitle(lot)).toMatch(
          /^(Bay|Chestnut|Grey|Brown|Black) (colt|filly|gelding) by .+$/,
        );
        expect(lotSubtitle(lot, date)).toMatch(/^out of .+ · foaled \d{1,2} [A-Z][a-z]{2} · .+$/);
        expect(lotTags(lot, date)[0]).toBe("Unraced 2yo");
        expect(pressCaption(lot)).toContain("very little");
        expect(lotTrip(p)).toMatch(/^\d(m\d?f?|f)–\d?m?\d?f?\?$|^\d+f–\d+f\?$|^.+\?$/);
        expect(lotGoing(p)).toBe("Unknown");
        expect(lotReading(lot, p)).toMatch(/^Sire gets .+; the dam .+\. .+\.$/);
      } else {
        expect(lotTitle(lot)).toBe(lot.horse.name);
        expect(lotSubtitle(lot, date)).toMatch(
          /^\dyo (gelding|horse|mare|colt|filly) · \d+ runs?, \d+ wins? · .+$/,
        );
        expect(lotTags(lot, date)[0]).toMatch(/^\dyo [cfghm] · OR \d+$/);
        expect(lotReading(lot, p)).toMatch(/; .+\. .+\.$/);
      }
      expect(lotTags(lot, date)[1]).toMatch(/^Est £\d+–\d+k$/);
      expect(lotReading(lot, p)).toBe(lotReading(lot, p));
    }
  });
});
