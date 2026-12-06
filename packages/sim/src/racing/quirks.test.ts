import { describe, expect, it } from "vitest";
import { drawQuirks } from "../generate/quirks";
import { generateWorld } from "../generate/world";
import { createRng } from "../rng";
import { type Horse, PLAIN_ORDERS, type RaceSetup, type RunnerSetup, type World } from "../schema";
import { quirkText } from "./debrief";
import { rideFacts, simulateRace } from "./engine";
import { syntheticField } from "./field";
import { rideReading, setUsualOrders, suggestOrders } from "./instructions";
import { quirkEffects } from "./quirks";

const world = generateWorld("42");
const race = world.races.find((r) => r.distance_f === 8) ?? world.races[0];
if (!race) throw new Error("race");
const field = syntheticField(world, race, createRng("q"), { size: 8 }) as RaceSetup;

describe("quirks (DESIGN.md §7 'More instructions', brief 6.8, 5 Dec 2026)", () => {
  it("are drawn at generation: about half the horses have one or two, hot ones more, never both hangs", () => {
    const horses = world.horses;
    const withAny = horses.filter((h) => h.true_attributes.quirks.length > 0);
    expect(withAny.length / horses.length).toBeGreaterThan(0.3);
    expect(withAny.length / horses.length).toBeLessThan(0.7);
    for (const h of horses) {
      const q = h.true_attributes.quirks;
      expect(q.length).toBeLessThanOrEqual(2);
      expect(q.includes("hangs_left") && q.includes("hangs_right")).toBe(false);
      // The yard knows none of them yet.
      expect(h.perceived_attributes.quirks).toEqual([]);
    }
    const hot = horses.filter((h) => h.true_attributes.temperament < 35);
    const cool = horses.filter((h) => h.true_attributes.temperament > 70);
    const share = (xs: Horse[]) =>
      xs.filter((h) => h.true_attributes.quirks.length > 0).length / xs.length;
    expect(share(hot)).toBeGreaterThan(share(cool));
    const t = (horses[0] as Horse).true_attributes;
    expect(drawQuirks(createRng("z"), t)).toEqual(drawQuirks(createRng("z"), t));
  });

  it("the right orders meet a quirk; the wrong ones cost", () => {
    const r = field.runners[0] as RunnerSetup;
    const idler: RunnerSetup = {
      ...r,
      true_attributes: { ...r.true_attributes, quirks: ["idles"] },
    };
    const held = quirkEffects(idler, field, { ...PLAIN_ORDERS, hold_front: true }, 0.6, 1);
    const sent = quirkEffects(idler, field, PLAIN_ORDERS, 1, 1);
    expect(held.lb).toBeGreaterThan(sent.lb + 1);
    expect(sent.shown).toEqual(["idles"]);
    expect(held.shown).toEqual([]);
    const lazy: RunnerSetup = { ...r, true_attributes: { ...r.true_attributes, quirks: ["lazy"] } };
    expect(quirkEffects({ ...lazy, effort: "all_out" }, field, PLAIN_ORDERS, 0, 1).lb).toBe(0);
    expect(quirkEffects(lazy, field, PLAIN_ORDERS, 0, 1).lb).toBeLessThan(-1);
  });

  it("the ride's facts match the race: a keen horse uncovered pulls, and the log says so", () => {
    const keenField: RaceSetup = {
      ...field,
      runners: field.runners.map((r) => ({
        ...r,
        true_attributes: { ...r.true_attributes, quirks: ["keen"] },
      })),
    };
    let pulled = 0;
    let matched = 0;
    for (let i = 0; i < 20; i++) {
      const seed = `keen:${i}`;
      const log = simulateRace(keenField, seed);
      const facts = rideFacts(keenField, seed);
      const S = log.segments.length;
      facts.forEach((f, idx) => {
        const logged = log.event.slice(idx * S, idx * S + S).includes(13);
        if (f.shown.includes("keen")) pulled++;
        if (logged === f.errors.settle) matched++;
      });
    }
    expect(matched).toBe(20 * keenField.runners.length);
    expect(pulled).toBeGreaterThan(20);
  });

  it("the assistant suggests orders from the known quirks, with a reason, and reads the jockey", () => {
    const h = world.horses.find((x) => x.status === "in_training") as Horse;
    const known: Horse = {
      ...h,
      perceived_attributes: { ...h.perceived_attributes, quirks: ["keen", "idles"] },
    };
    const jockey = world.people.find((p) => p.role === "jockey");
    if (jockey?.role !== "jockey") throw new Error("jockey");
    const s = suggestOrders(world, known, field.course, jockey);
    expect(s.more.cover).toBe("get");
    expect(s.more.hold_front).toBe(true);
    expect(s.reason).toMatch(/covered up/);
    expect(typeof rideReading(world, jockey, "make_all")).toBe("string");
    expect(quirkText(known, ["idles"])).toMatch(/idled the moment/);
    expect(quirkText(known, [])).toBe("");
  });

  it("usual instructions go on a horse and come off", () => {
    const h = world.horses[0] as Horse;
    const orders = {
      instructions: "hold_up" as const,
      effort: "normal" as const,
      position: null,
      more: PLAIN_ORDERS,
    };
    const w: World = setUsualOrders(world, h.id, orders);
    expect(w.horses.find((x) => x.id === h.id)?.state.usual?.instructions).toBe("hold_up");
    expect(
      setUsualOrders(w, h.id, null).horses.find((x) => x.id === h.id)?.state.usual,
    ).toBeUndefined();
  });
});
