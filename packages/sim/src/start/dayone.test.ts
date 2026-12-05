import { describe, expect, it } from "vitest";
import { generateWorld, startPlayerStable } from "../generate";
import { pedigreeName } from "../generate/names";
import { yardVoice } from "../racing/messages";
import { createRng } from "../rng";
import { WorldSchema, worldOrderingViolations } from "../schema";
import { DAY_ONE, dayOne, distanceKm, localMeetings } from "./dayone";
import { chooseFirstOwner, startingOwners } from "./owners";
import { registerPlayer } from "./player";
import { bidOnLot, finishSales, lotInRing, settleLot, startingSales } from "./sales";

const silks = {
  body: "sash",
  body_colour: "royal blue",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
} as const;
const base = registerPlayer(startPlayerStable(generateWorld("42")), {
  name: "Mark Knight",
  stable_name: "Knight Lodge",
  region: "newmarket",
  silks,
});

describe("day one", () => {
  it("measures distance and finds local meetings", () => {
    expect(distanceKm({ lat: 52.245, lng: 0.405 }, { lat: 52.245, lng: 0.405 })).toBe(0);
    const newmarketToYork = distanceKm({ lat: 52.245, lng: 0.405 }, { lat: 53.96, lng: -1.08 });
    expect(newmarketToYork).toBeGreaterThan(200);
    expect(newmarketToYork).toBeLessThan(230);
    const meetings = localMeetings(base);
    for (const m of meetings) {
      expect(m.km).toBeLessThanOrEqual(DAY_ONE.localKm);
      expect(m.fixture.date >= base.current_date).toBe(true);
      expect(m.races).toBeGreaterThan(0);
    }
    const dates = meetings.map((m) => m.fixture.date);
    expect([...dates].sort()).toEqual(dates);
    expect(localMeetings(base, 1).every((m) => m.fixture.date === base.current_date)).toBe(true);
  });

  it("writes the welcome and the owner's note for a first-owner start", () => {
    const option = startingOwners(base, createRng("o"))[0];
    if (!option) throw new Error("no option");
    const world = dayOne(chooseFirstOwner(base, option), option.origin);
    expect(world.messages).toHaveLength(2);
    const [welcome, note] = world.messages;
    expect(welcome?.kind).toBe("welcome");
    expect(welcome?.subject).toBe("Welcome to Knight Lodge");
    expect(welcome?.body).toContain(option.horses[0].name);
    expect(welcome?.from_person).toBe(yardVoice(world)?.id ?? null);
    expect(note?.kind).toBe("owner_note");
    expect(note?.from_person).toBe(option.owner.id);
    expect(note?.body).toContain(`£${option.fee_per_day} a day`);
    expect(WorldSchema.safeParse(world).success).toBe(true);
    expect(worldOrderingViolations(world)).toEqual([]);
    expect(dayOne(chooseFirstOwner(base, option), option.origin)).toEqual(world);
  });

  it("writes only the welcome after the sales, naming what was bought", () => {
    let sale = startingSales(base, createRng("s"));
    const lot = lotInRing(sale);
    if (!lot) throw new Error("no lot");
    sale = settleLot(sale, bidOnLot(lot, 10_000_000, base, createRng("r")));
    const world = dayOne(finishSales(base, sale));
    expect(world.messages).toHaveLength(1);
    const body = world.messages[0]?.body ?? "";
    expect(body).toContain("yours");
    // One horse is one horse, spoken of by its sex (5 Dec 2026).
    expect(body).not.toContain("canter them all");
    expect(body).not.toContain("a month each");
    const she = lot.horse.sex === "filly" || lot.horse.sex === "mare";
    expect(body).toContain(she ? "her keep" : "his keep");
    if (lot.horse.unnamed) {
      // Unnamed: called by its sire, and the player is asked to name it.
      expect(body).toContain(pedigreeName(lot.horse.sire_text));
      expect(body).toContain("hasn't a name yet");
      expect(body).not.toContain(lot.horse.name);
    } else {
      expect(body).toContain(lot.horse.name);
    }
    const empty = dayOne(finishSales(base, startingSales(base, createRng("s"))));
    expect(empty.messages[0]?.body).toContain("empty");
  });
});
