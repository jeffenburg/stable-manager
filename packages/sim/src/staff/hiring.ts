import { generatePerson } from "../generate/person";
import { type MoneyFlow, move } from "../money/money";
import { nextMessageId } from "../racing/messages";
import { createRng, type Rng } from "../rng";
import type {
  Applicant,
  Band,
  IsoDate,
  Message,
  Person,
  Staff,
  Trainer,
  Vacancy,
  World,
} from "../schema";
import { sortById } from "../schema/ordering";
import { TIER_ORDER } from "../season/tier";
import { ID_PAD } from "../start/ids";
import { addDays, yearsOld } from "../time/date";
import {
  expectedWage,
  fillIn,
  pickLineFrom,
  pounds,
  STAFF,
  STAFF_STARRED,
  staffAttr,
  voiceOf,
} from "./read";
import {
  ACCEPT,
  ANSWER_CLOSE,
  ANSWER_OPEN,
  ANSWERS,
  APPLY_CLOSE,
  APPLY_EXPERIENCE,
  APPLY_OPEN,
  APPLY_SUBJECT,
  APPLY_WHY,
  APPROACH_SUBJECT,
  APPROACHED_REPLY,
  CLOSED,
  CLOSED_NONE,
  COUNTER,
  DECLINE,
  type Grade,
  QUESTIONS,
  REF_CAVEAT,
  REF_FLATTERING,
  REF_GOOD,
  WELCOME,
  WELCOME_SUBJECT,
} from "./words";

/**
 * Hiring an assistant trainer (DESIGN.md §9 "The staff page, hiring…"; brief 6.8 part B §8,
 * 5 Dec 2026): a vacancy at a wage, applicants writing in over a week, each with a CV and a
 * reference; an interview of three questions that narrows the bands and shows the voice; an
 * offer accepted, declined or countered once. Another yard's assistant can be approached, at a
 * cost with their trainer. Pure: every draw is seeded by the vacancy, the person and the attempt.
 */
export const HIRING = {
  /** The wages a month the player can advertise at. */
  wages: [2400, 3200, 4200, 5500] as const,
  /** The applicants' mean by the yard's tier, and the step per wage above or below £3,200. */
  tierMean: { licensed: 45, established: 52, leading: 58, champion: 64 } as Record<string, number>,
  wageStep: 5,
  sd: 11,
  applicants: [3, 5] as const,
  arrivalDays: 7,
  openDays: 14,
  /** Other yards' assistants: at most this many apply, with this ambition at least. */
  movers: 2,
  moverAmbition: 55,
  moverChance: 0.3,
  /** An approach: they expect this much over their wage; it costs this with their trainer. */
  approachPremium: 1.2,
  approachRelationship: -10,
  hireRelationship: -10,
  /** Acceptance: logistic in wage / expectation. */
  acceptPivot: 0.97,
  acceptSlope: 12,
  /** Below this share of the expectation there is no counter, only a no. */
  counterFloor: 0.85,
  questions: 3,
} as const;

/** The player's yard's assistant trainer, if any. */
export function ourAssistant(world: World): Staff | null {
  return (
    world.people.find(
      (p): p is Staff =>
        p.role === "staff" &&
        p.stable_id === world.player_stable_id &&
        p.attributes.staff_role === "assistant_trainer",
    ) ?? null
  );
}

function maxPersonNumber(world: World): number {
  return world.people.reduce((m, p) => Math.max(m, Number(p.id.replace(/\D/g, "")) || 0), 0);
}

function clampPoints(x: number): number {
  return Math.max(1, Math.min(100, Math.round(x * 10) / 10));
}

function stableName(world: World, id: string | null | undefined): string {
  return world.stables.find((s) => s.id === id)?.name ?? "a yard";
}

function trainerOf(world: World, stableId: string | null | undefined): Trainer | null {
  const s = world.stables.find((x) => x.id === stableId);
  return (
    (world.people.find((p) => p.id === s?.trainer_person && p.role === "trainer") as
      | Trainer
      | undefined) ?? null
  );
}

function fullName(p: Person): string {
  return `${p.first_name} ${p.last_name}`;
}

function staffMessage(
  world: World,
  date: IsoDate,
  from: string | null,
  subject: string,
  body: string,
  actions: string[] = [],
): { world: World; id: string } {
  const id = nextMessageId(world);
  const m: Message = {
    id,
    stable_id: world.player_stable_id as string,
    date,
    kind: "staff",
    from_person: from,
    subject,
    body,
    race_id: null,
    horse_id: null,
    actions,
    read_at: null,
  };
  return { world: { ...world, messages: [...world.messages, m] }, id };
}

/** Open the message's CV: the app routes this action to the applicant's page. */
export const CV_ACTION = "cv";

/** The CV's read: wide bands, a little off the truth, lifted by a flattering reference. */
function cvRead(p: Staff, rng: Rng, flattering: boolean): Record<string, Band> {
  const out: Record<string, Band> = {};
  for (const key of STAFF_STARRED.assistant_trainer) {
    const lift = flattering ? STAFF.flatterLift : 0;
    out[key] = {
      mid: clampPoints(staffAttr(p, key) + rng.fork(key).normal(0, STAFF.cvNoise) + lift),
      sd: STAFF.applicantSd,
    };
  }
  return out;
}

/** The reference: honest from an honest trainer (the best and the worst), else flattering. */
function referenceFor(
  p: Staff,
  referee: Trainer | null,
  rng: Rng,
): { text: string; flattering: boolean } {
  const honest = (referee?.attributes.honesty ?? 50) >= 50;
  const fill = { name: p.first_name, them: "them", their: "their" };
  if (!honest) return { text: pickLineFrom(rng, REF_FLATTERING, fill), flattering: true };
  const keys = STAFF_STARRED.assistant_trainer;
  const sorted = [...keys].sort((a, b) => staffAttr(p, b) - staffAttr(p, a));
  const best = sorted[0] as string;
  const worst = sorted[sorted.length - 1] as string;
  const good = pickLineFrom(rng.fork("good"), REF_GOOD[best] ?? [], fill);
  const caveat =
    staffAttr(p, worst) < 45
      ? ` ${pickLineFrom(rng.fork("bad"), REF_CAVEAT[worst] ?? [], fill)}`
      : "";
  return { text: `${good}${caveat}`, flattering: false };
}

/** A fresh applicant: a generated assistant of the vacancy's quality, free of any yard. */
function freshApplicant(world: World, id: string, mean: number, rng: Rng): Staff {
  const year = Number(world.current_date.slice(0, 4));
  const p = generatePerson(rng.fork("person"), "staff", {
    id,
    season_year: year,
    stable_id: null,
    staff_role: "assistant_trainer",
  }) as Staff;
  const q = rng.fork("quality");
  const draw = (k: string) => clampPoints(q.fork(k).normal(mean, HIRING.sd));
  const a = p.attributes;
  if (a.staff_role !== "assistant_trainer") return p;
  // An assistant is at least 24.
  const age = yearsOld(p.dob, world.current_date);
  const dob = age < 24 ? `${year - 24 - q.int(0, 12)}${p.dob.slice(4)}` : p.dob;
  return {
    ...p,
    dob,
    contract: null,
    attributes: {
      ...a,
      judgement: draw("judgement"),
      management: draw("management"),
      horsemanship: draw("horsemanship"),
    },
  };
}

/** The CV's yards: the last one theirs if they have one, else one to three of the world's. */
function cvYards(world: World, p: Staff, rng: Rng): string[] {
  const others = world.stables.filter((s) => s.id !== world.player_stable_id);
  const n = rng.int(1, 3);
  const out: string[] = p.stable_id ? [p.stable_id] : [];
  for (let i = 0; out.length < n && i < 10; i++) {
    const s = others[rng.fork(`yard:${i}`).int(0, others.length - 1)];
    if (s && !out.includes(s.id)) out.push(s.id);
  }
  return out;
}

function buildApplicant(
  world: World,
  p: Staff,
  arrives_on: IsoDate,
  rng: Rng,
  opts: { approached: boolean },
): Applicant {
  const yards = cvYards(world, p, rng.fork("yards"));
  const referee = trainerOf(world, yards[0]);
  const ref = referenceFor(p, referee, rng.fork("reference"));
  // Whole years: the schema holds an integer, and a fraction here broke every save (7 Dec 2026).
  const years = Math.max(
    2,
    Math.min(30, Math.floor(yearsOld(p.dob, arrives_on)) - 20 - rng.int(0, 3)),
  );
  const wanted = expectedWage(p);
  const expects = opts.approached
    ? Math.round(
        (Math.max(wanted, p.contract?.wage_per_month ?? 0) * HIRING.approachPremium) / 50,
      ) * 50
    : wanted;
  return {
    person_id: p.id,
    arrives_on,
    from_stable: p.stable_id,
    approached: opts.approached,
    expects,
    cv: {
      yards,
      years,
      referee: referee?.id ?? null,
      reference: ref.text,
      flattering: ref.flattering,
    },
    read: cvRead(p, rng.fork("read"), ref.flattering),
    asked: [],
    answers: [],
    status: "coming",
    counter: null,
    message_id: null,
  };
}

/** Open a vacancy for an assistant trainer at a wage; the applicants are drawn now, arriving over the week. */
export function openVacancy(world: World, wage: number, date: IsoDate = world.current_date): World {
  const player = world.player;
  if (!player || player.vacancy || !world.player_stable_id) return world;
  const rng = createRng(`${world.seed}/vacancy:${date}`);
  const stepIdx = HIRING.wages.findIndex((w) => w >= wage);
  const step = (stepIdx < 0 ? HIRING.wages.length - 1 : stepIdx) - 1;
  const mean = (HIRING.tierMean[player.tier] ?? 45) + step * HIRING.wageStep;
  const count = rng.int(HIRING.applicants[0], HIRING.applicants[1]);
  const ours = world.stables.find((s) => s.id === world.player_stable_id);

  // Other yards' assistants wanting to move up: ambitious, earning less than we offer.
  const movers = world.people
    .filter(
      (p): p is Staff =>
        p.role === "staff" &&
        p.stable_id !== null &&
        p.stable_id !== world.player_stable_id &&
        p.attributes.staff_role === "assistant_trainer" &&
        p.ambition >= HIRING.moverAmbition &&
        (p.contract?.wage_per_month ?? 0) < wage * 0.95 &&
        (world.stables.find((s) => s.id === p.stable_id)?.box_count ?? 0) <=
          Math.max(ours?.box_count ?? 0, 30),
    )
    .filter((p) => rng.fork(`mover:${p.id}`).next() < HIRING.moverChance)
    .slice(0, HIRING.movers);

  let next = maxPersonNumber(world);
  const fresh: Staff[] = [];
  const applicants: Applicant[] = [];
  for (let i = 0; i < count; i++) {
    const r = rng.fork(`applicant:${i}`);
    const arrives = addDays(date, 1 + r.int(0, HIRING.arrivalDays - 1));
    const mover = movers[i];
    let p: Staff;
    if (mover && i < movers.length) p = mover;
    else {
      p = freshApplicant(world, `person_${String(++next).padStart(ID_PAD, "0")}`, mean, r);
      fresh.push(p);
    }
    applicants.push(buildApplicant(world, p, arrives, r, { approached: false }));
  }
  const vacancy: Vacancy = {
    role: "assistant_trainer",
    opened_on: date,
    closes_on: addDays(date, HIRING.openDays),
    wage,
  };
  return {
    ...world,
    people: sortById([...world.people, ...fresh]),
    player: {
      ...player,
      vacancy,
      applicants: applicants.sort((a, b) => a.arrives_on.localeCompare(b.arrives_on)),
    },
  };
}

/** Take the advert down: anyone not hired withdraws. */
export function closeVacancy(world: World, date: IsoDate = world.current_date): World {
  const player = world.player;
  if (!player?.vacancy) return world;
  const hired = player.applicants.some((a) => a.status === "hired");
  const n = player.applicants.filter((a) => a.status !== "coming" && a.status !== "hired").length;
  let w: World = {
    ...world,
    player: {
      ...player,
      vacancy: null,
      applicants: player.applicants.map((a) =>
        a.status === "hired" ? a : { ...a, status: "withdrawn" as const },
      ),
    },
  };
  if (!hired) {
    const rng = createRng(`${world.seed}/vacancy-closed:${date}`);
    const body =
      n > 0
        ? `${pickLineFrom(rng.fork("n"), CLOSED, { n: String(n) })} ${pickLineFrom(rng, CLOSED_NONE, {})}`
        : pickLineFrom(rng, CLOSED_NONE, {});
    w = staffMessage(w, date, null, "The assistant's vacancy has closed", body).world;
  }
  return w;
}

/** The day: applicants due write in; the vacancy closes on its day. */
export function vacancyDay(world: World, date: IsoDate): World {
  const player = world.player;
  if (!player?.vacancy) return world;
  let w = world;
  for (const a of player.applicants) {
    if (a.status !== "coming" || a.arrives_on > date) continue;
    const p = w.people.find((x): x is Staff => x.id === a.person_id && x.role === "staff");
    if (!p) continue;
    const rng = createRng(`${w.seed}/apply:${a.person_id}:${player.vacancy.opened_on}`);
    const voice = voiceOf(p);
    const fill = {
      name: p.first_name,
      full: fullName(p),
      stable: w.player?.stable_name ?? "the yard",
      yard: stableName(w, a.cv.yards[0]),
      years: String(a.cv.years),
      trainer: (() => {
        const t = trainerOf(w, a.from_stable);
        return t ? fullName(t) : "my guv'nor";
      })(),
    };
    const body = a.approached
      ? pickLineFrom(rng.fork("reply"), APPROACHED_REPLY[voice], fill)
      : [
          pickLineFrom(rng.fork("open"), APPLY_OPEN[voice], fill),
          `${pickLineFrom(rng.fork("exp"), APPLY_EXPERIENCE, fill)} ${pickLineFrom(rng.fork("why"), APPLY_WHY, fill)}`,
          pickLineFrom(rng.fork("close"), APPLY_CLOSE[voice], fill),
        ].join("\n\n");
    const subject = pickLineFrom(
      rng.fork("subject"),
      a.approached ? APPROACH_SUBJECT : APPLY_SUBJECT,
      fill,
    );
    const sent = staffMessage(w, date, p.id, subject, body, [CV_ACTION]);
    w = sent.world;
    w = setApplicant(w, a.person_id, { status: "waiting", message_id: sent.id });
  }
  if (date >= player.vacancy.closes_on) w = closeVacancy(w, date);
  return w;
}

function setApplicant(world: World, personId: string, patch: Partial<Applicant>): World {
  const player = world.player;
  if (!player) return world;
  return {
    ...world,
    player: {
      ...player,
      applicants: player.applicants.map((a) => (a.person_id === personId ? { ...a, ...patch } : a)),
    },
  };
}

export function applicantOf(world: World, personId: string): Applicant | null {
  return world.player?.applicants.find((a) => a.person_id === personId) ?? null;
}

function gradeOf(points: number): Grade {
  return points >= 62 ? "good" : points >= 40 ? "fair" : "poor";
}

/**
 * Ask one interview question: the applicant answers in their voice, the band on that attribute
 * narrows and its middle moves toward the truth, and the voice is known. Three at most.
 */
export function askQuestion(world: World, personId: string, key: string): World {
  const a = applicantOf(world, personId);
  const q = QUESTIONS.find((x) => x.key === key);
  const p = world.people.find((x): x is Staff => x.id === personId && x.role === "staff");
  if (!a || !q || !p || a.status !== "waiting" || a.asked.includes(key)) return world;
  if (a.asked.length >= HIRING.questions) return world;
  const rng = createRng(`${world.seed}/interview:${personId}:${key}`);
  const voice = voiceOf(p);
  // The answer: a little noise on the truth, so a fair one now and then answers well.
  const shown = staffAttr(p, q.attr) + rng.fork("grade").normal(0, 6);
  const content = pickLineFrom(rng.fork("answer"), ANSWERS[key]?.[gradeOf(shown)] ?? [], {});
  const open = pickLineFrom(rng.fork("open"), ANSWER_OPEN[voice], {});
  const close = pickLineFrom(rng.fork("close"), ANSWER_CLOSE[voice], {});
  const answer = [open, content, close].filter((s) => s.length > 0).join(" ");
  const band = a.read[q.attr];
  const truth = staffAttr(p, q.attr);
  const read = band
    ? {
        ...a.read,
        [q.attr]: {
          mid: clampPoints(truth + (band.mid - truth) * STAFF.interviewShrink),
          sd: Math.max(STAFF.minSd, band.sd * STAFF.interviewShrink),
        },
      }
    : a.read;
  return setApplicant(world, personId, {
    asked: [...a.asked, key],
    answers: [...a.answers, answer],
    read,
  });
}

export type JobAnswer =
  | { kind: "accepted"; line: string }
  | { kind: "declined"; line: string }
  | { kind: "countered"; line: string; wage: number; years: number };

/** The chance an applicant takes an offer. */
export function acceptChanceOf(world: World, a: Applicant, wage: number, years: number): number {
  const p = world.people.find((x): x is Staff => x.id === a.person_id && x.role === "staff");
  const ambition = p?.ambition ?? 50;
  const ratio = wage / Math.max(1, a.expects);
  const tier = TIER_ORDER.indexOf(world.player?.tier ?? "licensed");
  const length = years >= 2 ? (ambition < 50 ? 0.4 : -0.2) : ambition >= 60 ? 0.3 : 0;
  const x =
    (ratio - HIRING.acceptPivot) * HIRING.acceptSlope + length + tier * 0.3 - (ambition - 50) / 60;
  return 1 / (1 + Math.exp(-x));
}

function termWords(years: number): string {
  return years === 1 ? "one year" : `${years} years`;
}

/**
 * Make an offer. Accepted: they are hired at once. Declined: they withdraw. Countered (once):
 * their terms wait for the player to take or leave.
 */
export function offerJob(
  world: World,
  personId: string,
  wage: number,
  years: number,
  flow: MoneyFlow,
  date: IsoDate = world.current_date,
): { world: World; answer: JobAnswer | null } {
  const a = applicantOf(world, personId);
  const p = world.people.find((x): x is Staff => x.id === personId && x.role === "staff");
  if (!a || !p || a.status !== "waiting") return { world, answer: null };
  const rng = createRng(`${world.seed}/offer:${personId}:${wage}:${years}:${a.asked.length}`);
  const voice = voiceOf(p);
  const chance = acceptChanceOf(world, a, wage, years);
  if (rng.next() < chance) {
    const line = pickLineFrom(rng.fork("yes"), ACCEPT[voice], {});
    return {
      world: hire(world, personId, wage, years, flow, date),
      answer: { kind: "accepted", line },
    };
  }
  if (wage >= a.expects * HIRING.counterFloor) {
    const cWage = Math.round(Math.max(a.expects * 1.03, wage * 1.08) / 50) * 50;
    const cYears = p.ambition >= 55 ? 1 : 2;
    const line = pickLineFrom(rng.fork("counter"), COUNTER[voice], {
      wage: pounds(cWage),
      term: termWords(cYears),
    });
    return {
      world: setApplicant(world, personId, {
        status: "countered",
        counter: { wage: cWage, years: cYears },
      }),
      answer: { kind: "countered", line, wage: cWage, years: cYears },
    };
  }
  const line = pickLineFrom(rng.fork("no"), DECLINE[voice], {});
  return {
    world: setApplicant(world, personId, { status: "declined" }),
    answer: { kind: "declined", line },
  };
}

/** Take the counter: hired on their terms. */
export function acceptStaffCounter(
  world: World,
  personId: string,
  flow: MoneyFlow,
  date: IsoDate = world.current_date,
): World {
  const a = applicantOf(world, personId);
  if (a?.status !== "countered" || !a.counter) return world;
  return hire(
    setApplicant(world, personId, { status: "waiting" }),
    personId,
    a.counter.wage,
    a.counter.years,
    flow,
    date,
  );
}

/** Walk away from the counter. */
export function rejectStaffCounter(world: World, personId: string): World {
  const a = applicantOf(world, personId);
  if (a?.status !== "countered") return world;
  return setApplicant(world, personId, { status: "withdrawn", counter: null });
}

/** The day a contract signed on `date` for `years` ends: the last day of that month, years on. */
export function contractEnd(date: IsoDate, years: number): IsoDate {
  const y = Number(date.slice(0, 4)) + years;
  const m = Number(date.slice(5, 7));
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

/** A month's notice for an assistant let go: through the ledger. */
export function payNotice(world: World, p: Staff, flow: MoneyFlow, date: IsoDate): World {
  const wage = p.contract?.wage_per_month ?? 0;
  if (wage <= 0 || !world.player_stable_id) return world;
  return move(
    world,
    {
      stable_id: world.player_stable_id,
      date,
      category: "wages",
      amount: -wage,
      counterparty: p.id,
      reference: null,
      note: `A month's notice: ${p.first_name} ${p.last_name}`,
    },
    flow,
  );
}

/** Someone leaving our yard: free, no contract, the yard's read of them gone. */
export function letGoOf(p: Person): Person {
  if (p.role !== "staff") return p;
  const { read: _read, ...rest } = p;
  return { ...rest, stable_id: null, contract: null };
}

/** Hire: the person joins on these terms, carrying the band the yard had; the vacancy closes. */
function hire(
  world: World,
  personId: string,
  wage: number,
  years: number,
  flow: MoneyFlow,
  date: IsoDate,
): World {
  const a = applicantOf(world, personId);
  const playerId = world.player_stable_id;
  if (!a || !playerId) return world;
  let w = world;
  // The assistant we had goes, on a month's notice.
  const old = ourAssistant(w);
  if (old && old.id !== personId) {
    w = payNotice(w, old, flow, date);
    w = { ...w, people: w.people.map((p) => (p.id === old.id ? letGoOf(p) : p)) };
  }
  // An assistant we went after: their trainer takes it badly.
  if (a.from_stable && a.approached) {
    const t = trainerOf(w, a.from_stable);
    if (t)
      w = {
        ...w,
        people: w.people.map((p) =>
          p.id === t.id
            ? {
                ...p,
                relationship_to_player: Math.max(
                  -100,
                  p.relationship_to_player + HIRING.hireRelationship,
                ),
              }
            : p,
        ),
      };
  }
  w = {
    ...w,
    people: w.people.map((p) =>
      p.id === personId && p.role === "staff"
        ? {
            ...p,
            stable_id: playerId,
            contract: { wage_per_month: wage, ends: contractEnd(date, years) },
            morale: Math.max(p.morale, 75),
            relationship_to_player: Math.max(p.relationship_to_player, 20),
            read: { on: date, attrs: a.read, voice_known: a.asked.length > 0 },
          }
        : p,
    ),
  };
  w = setApplicant(w, personId, { status: "hired", counter: null });
  w = closeVacancy(w, date);
  // The first note: from the new assistant, in their voice.
  const p = w.people.find((x): x is Staff => x.id === personId && x.role === "staff");
  if (p) {
    const rng = createRng(`${w.seed}/welcome:${personId}:${date}`);
    const head = w.people.find(
      (x): x is Staff =>
        x.role === "staff" && x.stable_id === playerId && x.attributes.staff_role === "head_lad",
    );
    const fill = { name: p.first_name, head: head ? head.first_name : "the head lad" };
    w = staffMessage(
      w,
      date,
      p.id,
      pickLineFrom(rng.fork("subject"), WELCOME_SUBJECT, fill),
      pickLineFrom(rng.fork("body"), WELCOME[voiceOf(p)], fill),
    ).world;
  }
  return w;
}

export interface OtherAssistant {
  person: Staff;
  stable_id: string;
  stable: string;
  trainer: string;
  wage: number;
  /** The yard's distant read: wide bands. */
  read: Record<string, Band>;
}

/** Other yards' assistants, for an approach: what the yard hears about them, wide bands. */
export function otherAssistants(world: World): OtherAssistant[] {
  return world.people
    .filter(
      (p): p is Staff =>
        p.role === "staff" &&
        p.stable_id !== null &&
        p.stable_id !== world.player_stable_id &&
        p.attributes.staff_role === "assistant_trainer",
    )
    .map((p) => {
      const t = trainerOf(world, p.stable_id);
      return {
        person: p,
        stable_id: p.stable_id as string,
        stable: stableName(world, p.stable_id),
        trainer: t ? fullName(t) : "",
        wage: p.contract?.wage_per_month ?? 0,
        read: cvRead(p, createRng(`${world.seed}/rumour:${p.id}`), false),
      };
    })
    .sort((a, b) => a.stable.localeCompare(b.stable));
}

/** Approach another yard's assistant while a vacancy is open: they reply tomorrow; their trainer cools. */
export function approachAssistant(
  world: World,
  personId: string,
  date: IsoDate = world.current_date,
): World {
  const player = world.player;
  const p = world.people.find((x): x is Staff => x.id === personId && x.role === "staff");
  if (!player?.vacancy || !p || !p.stable_id || p.stable_id === world.player_stable_id)
    return world;
  if (player.applicants.some((a) => a.person_id === personId && a.status !== "withdrawn"))
    return world;
  const rng = createRng(`${world.seed}/approach:${personId}:${date}`);
  const built = buildApplicant(world, p, addDays(date, 1), rng, { approached: true });
  // What the yard has heard of them stands as the CV's read.
  const heard = otherAssistants(world).find((o) => o.person.id === personId)?.read;
  const applicant = heard ? { ...built, read: heard } : built;
  const t = trainerOf(world, p.stable_id);
  return {
    ...world,
    people: world.people.map((x) =>
      t && x.id === t.id
        ? {
            ...x,
            relationship_to_player: Math.max(
              -100,
              x.relationship_to_player + HIRING.approachRelationship,
            ),
          }
        : x,
    ),
    player: {
      ...player,
      applicants: [...player.applicants.filter((a) => a.person_id !== personId), applicant],
    },
  };
}

/** The applicants the player can see: written in and not gone. */
export function visibleApplicants(world: World): Applicant[] {
  return (world.player?.applicants ?? []).filter(
    (a) => a.status === "waiting" || a.status === "countered",
  );
}

export { fillIn };
