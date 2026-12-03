import { describe, expect, it } from "vitest";
import { generateWorld } from "../generate/world";
import { conservationGap, emptyFlow } from "../money/money";
import { createRng } from "../rng";
import type { Horse, Injury, Message, World } from "../schema";
import { decideInjury, INJURY_CARE, injuryOptions, severityWords, treatmentCost } from "./injuries";
import { dailyInjuryRisk, recurrenceMultiplier, rollInjury, TRAINING } from "./regimes";

const generated = generateWorld("42", { horses: 300, stables: 10 });
const player = generated.stables[0];
if (!player) throw new Error("no stables");
const playerId: string = player.id;
const start: World = { ...generated, player_stable_id: playerId };
const mine = start.horses.find((h) => h.stable_id === playerId) as Horse;

const tendon: Injury = {
  type: "tendon",
  severity: 3,
  started: start.current_date,
  days_out: 90,
  recurrence_risk: 0.3,
  permanent_effects: {},
};

function hurt(
  world: World,
  horse: Horse,
  injury: Injury,
  actions: string[],
): { world: World; message: Message } {
  const message: Message = {
    id: `msg_${String(world.messages.length + 1).padStart(6, "0")}`,
    stable_id: playerId,
    date: world.current_date,
    kind: "injury",
    from_person: null,
    subject: `${horse.name}: ${injury.type}`,
    body: "The vet's note.",
    race_id: null,
    horse_id: horse.id,
    actions,
    read_at: null,
  };
  return {
    world: {
      ...world,
      horses: world.horses.map((h) =>
        h.id === horse.id
          ? { ...h, status: "injured", state: { ...h.state, injuries: [injury] } }
          : h,
      ),
      messages: [...world.messages, message],
    },
    message,
  };
}

describe("the vet's options", () => {
  it("prices treatment by severity and type, and offers nothing for a knock", () => {
    expect(treatmentCost(tendon)).toBe(INJURY_CARE.costPerSeverity * 3 * 2);
    expect(treatmentCost({ ...tendon, type: "muscle", severity: 2 })).toBe(
      INJURY_CARE.costPerSeverity * 2,
    );
    expect(injuryOptions({ ...tendon, severity: 1 })).toEqual([]);
    expect(injuryOptions(tendon)).toEqual(["rest", "treat", "retire"]);
    expect(severityWords(5)).toContain("career");
  });

  it("treatment is paid through the ledger, shortens the lay-off and lowers the recurrence risk", () => {
    const { world: w0, message } = hurt(start, mine, tendon, ["rest", "treat", "retire"]);
    const flow = emptyFlow();
    const w = decideInjury(w0, message.id, "treat", w0.current_date, flow);
    const horse = w.horses.find((h) => h.id === mine.id) as Horse;
    const after = horse.state.injuries[0] as Injury;
    expect(after.days_out).toBe(Math.round(90 * INJURY_CARE.treatedDaysFactor));
    expect(after.recurrence_risk).toBeCloseTo(0.3 * INJURY_CARE.treatedRecurrenceFactor, 5);
    const cost = treatmentCost(tendon);
    expect(
      w.transactions.find((t) => t.category === "vet_farrier" && t.amount === -cost),
    ).toBeTruthy();
    expect(flow.out).toBe(cost);
    expect(conservationGap(w0, w, flow)).toBe(0);
    const closed = w.messages.find((m) => m.id === message.id) as Message;
    expect(closed.actions).toEqual([]);
    expect(closed.body).toContain("Treated");
    expect(decideInjury(w0, message.id, "treat", w0.current_date)).toEqual(w);
  });

  it("retirement ends the career; rest only closes the options; a closed message is inert", () => {
    const { world: w0, message } = hurt(start, mine, tendon, ["rest", "treat", "retire"]);
    const retired = decideInjury(w0, message.id, "retire", w0.current_date);
    expect(retired.horses.find((h) => h.id === mine.id)?.status).toBe("retired");
    const rested = decideInjury(w0, message.id, "rest", w0.current_date);
    expect(rested.horses.find((h) => h.id === mine.id)?.status).toBe("injured");
    expect(rested.messages.find((m) => m.id === message.id)?.actions).toEqual([]);
    expect(decideInjury(rested, message.id, "treat", w0.current_date)).toEqual(rested);
    expect(decideInjury(w0, "msg_none", "treat", w0.current_date)).toEqual(w0);
  });
});

describe("the rolls", () => {
  it("bad injuries sometimes leave permanent damage, minor ones never", () => {
    let damaged = 0;
    let severe = 0;
    for (let i = 0; i < 400; i++) {
      const inj = rollInjury(createRng(`roll-${i}`), start.current_date, {
        kind: "strong_work",
        gallop: "sustained",
      });
      expect(inj.days_out).toBeGreaterThan(0);
      if (inj.severity >= 3) {
        severe++;
        if (Object.keys(inj.permanent_effects).length > 0) damaged++;
      } else {
        expect(inj.permanent_effects).toEqual({});
      }
    }
    expect(severe).toBeGreaterThan(20);
    expect(damaged).toBeGreaterThan(severe * 0.3);
    expect(damaged).toBeLessThan(severe);
  });

  it("a recent injury raises the daily risk by its recurrence risk, and the effect fades", () => {
    const base = dailyInjuryRisk(mine, { kind: "work", gallop: "sustained" }, start.current_date);
    const healed = {
      ...mine,
      state: {
        ...mine.state,
        injury_history: [{ ...tendon, days_out: 0, healed: start.current_date }],
      },
    } as Horse;
    const soon = dailyInjuryRisk(healed, { kind: "work", gallop: "sustained" }, start.current_date);
    expect(soon).toBeGreaterThan(base);
    expect(recurrenceMultiplier(healed, start.current_date)).toBeCloseTo(1 + 2 * 0.3, 9);
    const later = dailyInjuryRisk(healed, { kind: "work", gallop: "sustained" }, "2027-06-01");
    expect(later).toBeCloseTo(base, 12);
    expect(TRAINING.recurrenceDays).toBeGreaterThan(30);
  });
});
