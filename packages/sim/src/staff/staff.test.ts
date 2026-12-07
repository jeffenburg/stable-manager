import { describe, expect, it } from "vitest";
import { startPlayerStable } from "../generate/player";
import { generateWorld } from "../generate/world";
import { conservationGap, emptyFlow } from "../money/money";
import { createRng } from "../rng";
import { type Staff, type World, WorldSchema } from "../schema";
import { chooseFirstOwner, registerPlayer, startingOwners } from "../start";
import { tickDay } from "../tick/day";
import { addDays } from "../time/date";
import { yardAssistant } from "../training/assistant-effects";
import {
  answerPoach,
  answerRenewal,
  CONTRACTS,
  contractsDay,
  fireAssistant,
  poachMonth,
  restingMorale,
} from "./contracts";
import {
  acceptStaffCounter,
  applicantOf,
  approachAssistant,
  askQuestion,
  CV_ACTION,
  HIRING,
  offerJob,
  openVacancy,
  otherAssistants,
  ourAssistant,
  vacancyDay,
} from "./hiring";
import { ageOf, ourStaff, STAFF, staffAbout, staffRead } from "./read";

describe("ageOf", () => {
  it("gives a person's age in whole years, never a fraction", () => {
    const p = { dob: "1968-06-15" } as Staff;
    expect(ageOf(p, "2026-04-27")).toBe(57);
    expect(ageOf(p, "2026-06-16")).toBe(58);
    expect(Number.isInteger(ageOf(p, "2026-12-06"))).toBe(true);
  });
});

const silks = {
  body: "plain",
  body_colour: "red",
  body_colour_2: "white",
  sleeves: "plain",
  sleeve_colour: "royal blue",
  cap: "plain",
  cap_colour: "white",
} as const;

function careerWorld(seed = "42"): World {
  const base = registerPlayer(startPlayerStable(generateWorld(seed)), {
    name: "Test Trainer",
    stable_name: "Test Lodge",
    region: "newmarket",
    silks,
  });
  const option = startingOwners(base, createRng("o"))[0];
  if (!option) throw new Error("no owner");
  return chooseFirstOwner(base, option);
}

const start = careerWorld();
const date = start.current_date;

/** Open a vacancy and let the week pass, so every applicant has written in. */
function withApplicants(world: World, wage = 3200): World {
  let w = openVacancy(world, wage, date);
  for (let d = 1; d <= HIRING.arrivalDays; d++) w = vacancyDay(w, addDays(date, d));
  return w;
}

/** Hire the first applicant outright, at well over their expectation. */
function hired(world: World = start): World {
  const w = withApplicants(world);
  const a = w.player?.applicants.find((x) => x.status === "waiting");
  if (!a) throw new Error("no applicant");
  let r = offerJob(w, a.person_id, a.expects * 3, 2, emptyFlow(), date);
  if (r.answer?.kind === "countered")
    return acceptStaffCounter(r.world, a.person_id, emptyFlow(), date);
  if (r.answer?.kind !== "accepted")
    r = offerJob(w, a.person_id, a.expects * 5, 1, emptyFlow(), date);
  return r.world;
}

describe("the staff page (brief 6.8 part B, 5 Dec 2026)", () => {
  it("reads the yard's people as bands that narrow with time in the yard", () => {
    const staff = ourStaff(start);
    expect(staff.length).toBeGreaterThan(0);
    const lad = staff.find((p) => p.attributes.staff_role === "head_lad") as Staff;
    const now = staffRead(start, lad);
    const later = staffRead(start, lad, addDays(date, 365));
    expect(now.length).toBe(2);
    for (const [i, b] of now.entries()) {
      const l = later[i];
      if (!l) throw new Error("band");
      expect(l.hi - l.lo).toBeLessThan(b.hi - b.lo);
      expect(b.starsLo).toBeLessThanOrEqual(b.starsHi);
    }
    // Never under the floor.
    const forever = staffRead(start, lad, addDays(date, 5000));
    for (const b of forever) expect(b.hi - b.lo).toBeGreaterThanOrEqual(2 * STAFF.minSd - 1);
    expect(staffAbout(start, lad).line.length).toBeGreaterThan(3);
  });
});

describe("hiring an assistant", () => {
  it("opens a vacancy; three to five applicants write in over the week, each with a CV", () => {
    const opened = openVacancy(start, 3200, date);
    const n = opened.player?.applicants.length ?? 0;
    expect(n).toBeGreaterThanOrEqual(HIRING.applicants[0]);
    expect(n).toBeLessThanOrEqual(HIRING.applicants[1]);
    expect(openVacancy(start, 3200, date)).toEqual(opened);
    const w = withApplicants(start);
    const letters = w.messages.filter((m) => m.kind === "staff" && m.actions.includes(CV_ACTION));
    expect(letters.length).toBe(n);
    for (const a of w.player?.applicants ?? []) {
      expect(a.status).toBe("waiting");
      expect(a.cv.reference.length).toBeGreaterThan(5);
      for (const b of Object.values(a.read)) expect(b.sd).toBe(STAFF.applicantSd);
    }
    // A CV's years in racing are whole, and a world with applicants survives a save
    // (7 Dec 2026: a fraction here made every save with a vacancy fail to open).
    for (const a of w.player?.applicants ?? []) expect(Number.isInteger(a.cv.years)).toBe(true);
    expect(WorldSchema.safeParse(JSON.parse(JSON.stringify(w))).success).toBe(true);
    // The vacancy closes after a fortnight; nobody hired, they withdraw.
    const closed = vacancyDay(w, addDays(date, HIRING.openDays));
    expect(closed.player?.vacancy).toBeNull();
    expect(closed.player?.applicants.every((a) => a.status === "withdrawn")).toBe(true);
  });

  it("draws better applicants for a bigger wage and a higher tier", () => {
    const mean = (world: World, wage: number) => {
      let sum = 0;
      let n = 0;
      for (let i = 0; i < 12; i++) {
        const w = openVacancy(
          { ...world, current_date: addDays(date, i * 20) },
          wage,
          addDays(date, i * 20),
        );
        for (const a of w.player?.applicants ?? []) {
          const p = w.people.find((x) => x.id === a.person_id) as Staff;
          if (a.from_stable) continue;
          if (p.attributes.staff_role !== "assistant_trainer") continue;
          sum += (p.attributes.judgement + p.attributes.management + p.attributes.horsemanship) / 3;
          n++;
        }
      }
      return sum / n;
    };
    const player = start.player;
    if (!player) throw new Error("player");
    const champion: World = { ...start, player: { ...player, tier: "champion" } };
    expect(mean(start, 5500)).toBeGreaterThan(mean(start, 2400) + 5);
    expect(mean(champion, 3200)).toBeGreaterThan(mean(start, 3200) + 8);
  });

  it("an interview question narrows a band and moves it toward the truth; three at most", () => {
    const w = withApplicants(start);
    const a = w.player?.applicants[0];
    if (!a) throw new Error("applicant");
    const p = w.people.find((x) => x.id === a.person_id) as Staff;
    const truth = p.attributes.staff_role === "assistant_trainer" ? p.attributes.judgement : 0;
    const before = a.read.judgement;
    let x = askQuestion(w, a.person_id, "j1");
    const after = applicantOf(x, a.person_id)?.read.judgement;
    if (!before || !after) throw new Error("band");
    expect(after.sd).toBeLessThan(before.sd);
    expect(Math.abs(after.mid - truth)).toBeLessThanOrEqual(Math.abs(before.mid - truth) + 0.1);
    expect(applicantOf(x, a.person_id)?.answers[0]?.length ?? 0).toBeGreaterThan(5);
    x = askQuestion(
      askQuestion(askQuestion(x, a.person_id, "m1"), a.person_id, "h1"),
      a.person_id,
      "h2",
    );
    expect(applicantOf(x, a.person_id)?.asked.length).toBe(HIRING.questions);
  });

  it("an offer well over the expectation is taken: they join, carrying the yard's read", () => {
    const w = hired();
    const asst = ourAssistant(w);
    expect(asst).not.toBeNull();
    expect(asst?.read?.on).toBe(date);
    expect(w.player?.vacancy).toBeNull();
    expect(yardAssistant(w)?.standIn).toBe(false);
    expect(w.messages.at(-1)?.from_person).toBe(asst?.id);
  });

  it("an offer well under the expectation is turned down", () => {
    const w = withApplicants(start);
    const a = w.player?.applicants[0];
    if (!a) throw new Error("applicant");
    const r = offerJob(w, a.person_id, Math.round(a.expects * 0.5), 1, emptyFlow(), date);
    expect(r.answer?.kind).toBe("declined");
    expect(ourAssistant(r.world)).toBeNull();
  });

  it("near the expectation, some counter, and the counter can be taken", () => {
    let countered = 0;
    for (const seed of ["42", "7", "99", "1234"]) {
      const w = withApplicants(careerWorld(seed));
      for (const a of w.player?.applicants ?? []) {
        const r = offerJob(w, a.person_id, Math.round(a.expects * 0.9), 1, emptyFlow(), date);
        if (r.answer?.kind !== "countered") continue;
        countered++;
        const taken = acceptStaffCounter(r.world, a.person_id, emptyFlow(), date);
        expect(ourAssistant(taken)?.contract?.wage_per_month).toBe(r.answer.wage);
      }
    }
    expect(countered).toBeGreaterThan(0);
  });

  it("another yard's assistant can be approached, at a cost with their trainer", () => {
    const opened = openVacancy(start, 3200, date);
    const other = otherAssistants(opened)[0];
    if (!other) throw new Error("no other assistant");
    const stable = opened.stables.find((s) => s.id === other.stable_id);
    const before =
      opened.people.find((p) => p.id === stable?.trainer_person)?.relationship_to_player ?? 0;
    const w = approachAssistant(opened, other.person.id, date);
    const after =
      w.people.find((p) => p.id === stable?.trainer_person)?.relationship_to_player ?? 0;
    expect(after).toBe(before + HIRING.approachRelationship);
    const a = applicantOf(w, other.person.id);
    expect(a?.approached).toBe(true);
    expect(a?.expects).toBeGreaterThan(other.wage);
    const replied = vacancyDay(w, addDays(date, 1));
    expect(applicantOf(replied, other.person.id)?.status).toBe("waiting");
  });
});

describe("firing, poaching, contracts, morale", () => {
  it("firing pays a month's notice through the ledger and the head lad stands in", () => {
    const w = hired();
    const asst = ourAssistant(w) as Staff;
    const flow = emptyFlow();
    const fired = fireAssistant(w, flow, date);
    expect(ourAssistant(fired)).toBeNull();
    expect(yardAssistant(fired)?.standIn).toBe(true);
    expect(conservationGap(w, fired, flow)).toBe(0);
    expect(flow.out).toBe(asst.contract?.wage_per_month);
    const lad = ourStaff(fired)[0] as Staff;
    const ladBefore = ourStaff(w).find((p) => p.id === lad.id) as Staff;
    expect(lad.morale).toBeLessThan(ladBefore.morale);
  });

  it("a good assistant draws a bigger yard's offer: match keeps them, letting go loses them", () => {
    const w = hired();
    const asst = ourAssistant(w) as Staff;
    const star: World = {
      ...w,
      people: w.people.map((p) =>
        p.id === asst.id && p.role === "staff" && p.attributes.staff_role === "assistant_trainer"
          ? {
              ...p,
              ambition: 90,
              attributes: { ...p.attributes, judgement: 95, management: 95, horsemanship: 95 },
            }
          : p,
      ),
    };
    let approached: World | null = null;
    for (let m = 1; m <= 36 && !approached; m++) {
      const day = `${2027 + Math.floor((m - 1) / 12)}-${String(((m - 1) % 12) + 1).padStart(2, "0")}-01`;
      const x = poachMonth(star, day);
      if (x.player?.poach) approached = x;
    }
    if (!approached) throw new Error("never approached");
    const poach = approached.player?.poach;
    if (!poach) throw new Error("poach");
    const matched = answerPoach(approached, "match");
    expect(ourAssistant(matched)?.contract?.wage_per_month).toBe(poach.keep);
    const gone = answerPoach(approached, "let_go");
    expect(ourAssistant(gone)).toBeNull();
    expect(gone.people.find((p) => p.id === asst.id)?.stable_id).toBe(poach.stable_id);
    // Unanswered past the deadline: they go.
    const late = contractsDay(approached, addDays(poach.decide_by, 1));
    expect(ourAssistant(late)).toBeNull();
  });

  it("thirty days out the assistant writes about the contract; renewed, they stay; not, they go", () => {
    const w = hired();
    const asst = ourAssistant(w) as Staff;
    const ends = asst.contract?.ends as string;
    const letter = contractsDay(w, addDays(ends, -CONTRACTS.renewDays));
    const r = letter.player?.renewal;
    expect(r).not.toBeNull();
    if (r && !r.leaving) {
      const renewed = answerRenewal(letter, "renew");
      expect((ourAssistant(renewed)?.contract?.ends ?? "") > ends).toBe(true);
      const let_ = answerRenewal(letter, "let_go");
      expect(ourAssistant(contractsDay(let_, ends))).toBeNull();
    } else {
      expect(ourAssistant(contractsDay(letter, ends))).toBeNull();
    }
  });

  it("morale rests higher for a better wage", () => {
    const w = hired();
    const asst = ourAssistant(w) as Staff;
    const cheap = { ...asst, contract: { wage_per_month: 1000, ends: "2030-01-01" } };
    const dear = { ...asst, contract: { wage_per_month: 9000, ends: "2030-01-01" } };
    expect(restingMorale(w, dear)).toBeGreaterThan(restingMorale(w, cheap));
  });
});

describe("the staff messages read differently (the user, 5 Dec 2026)", () => {
  it("a run of vacancies barely repeats an application", () => {
    const bodies = new Set<string>();
    const openings = new Set<string>();
    let n = 0;
    for (let i = 0; i < 8; i++) {
      const d = addDays(date, i * 30);
      let w = openVacancy({ ...start, current_date: d }, 3200, d);
      for (let k = 1; k <= HIRING.arrivalDays; k++) w = vacancyDay(w, addDays(d, k));
      for (const m of w.messages.filter(
        (x) => x.kind === "staff" && x.actions.includes(CV_ACTION),
      )) {
        bodies.add(m.body);
        openings.add(m.body.split("\n\n")[0] ?? "");
        n++;
      }
    }
    expect(n).toBeGreaterThan(20);
    expect(bodies.size).toBe(n);
    expect(openings.size).toBeGreaterThan(n * 0.55);
  });
});

describe("the tick", () => {
  it("runs the vacancy deterministically", () => {
    const opened = openVacancy(start, 3200, date);
    let a = opened;
    let b = opened;
    for (let i = 0; i < 8; i++) {
      a = tickDay(a).world;
      b = tickDay(b).world;
    }
    expect(a).toEqual(b);
    expect(a.messages.filter((m) => m.kind === "staff").length).toBeGreaterThanOrEqual(3);
  });
});
