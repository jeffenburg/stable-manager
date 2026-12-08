import { loadWfa } from "./content";
import { overallAbility, ratingFromAbility } from "./generate/ability";
import { legacyValueFromAbility, valueFromAbility } from "./generate/horse";
import { MONEY } from "./money/money";
import { EFFORT } from "./perception/learn";
import { nextMessageId } from "./racing/messages";
import { allotWeights } from "./racing/weights";
import { createRng } from "./rng";
import type { Horse, Injury, Message, World } from "./schema";
import { sortById } from "./schema/ordering";
import { addSpringTurf } from "./season/roll";
import { PADDOCK_SUBJECT } from "./season/winter";
import { addDays, racingAge } from "./time/date";
import { INJURY_CARE } from "./training/injuries";
import { PADDOCK_DIAGNOSES, REGIMES, rollInjury } from "./training/regimes";

/**
 * Upgrading an older save (DESIGN.md §15 "Local saves"; written 4 Dec 2026 for the ratings
 * pass, §7). A save carries the rating scale it was built on; one without it is on the old
 * straight line (mark ≈ 0.9 × ability + 25) with the old cheap values. Upgrading puts every
 * mark (and its history) on the new scale, where marks of 70 and below are unchanged and the
 * top stretches; rescales every value by the ratio of the new value to the old for the
 * horse's ability and age, so whatever it has gained or lost by its results is kept; and
 * re-weights the declared races not yet run, the only weights allotted on the old marks.
 * Pure and idempotent: a world on the current scale comes back as it went in.
 */

export const RATING_SCALE = 2;
export const ECONOMY_VERSION = 2;

/** An old mark on the new scale: back to ability on the old line, forward on the new. */
export function rescaleMark(mark: number): number {
  return Math.round(ratingFromAbility((mark - 25) / 0.9));
}

function rescaleHorse(horse: Horse, onDate: string): Horse {
  const ability = overallAbility(horse.true_attributes);
  const age = racingAge(horse.dob, onDate);
  const ratio = valueFromAbility(ability, age) / Math.max(1, legacyValueFromAbility(ability, age));
  return {
    ...horse,
    value: Math.max(500, Math.round((horse.value * ratio) / 100) * 100),
    state: {
      ...horse.state,
      handicap_marks: horse.state.handicap_marks.map((m) => ({
        ...m,
        mark: m.mark === null ? null : rescaleMark(m.mark),
        history: m.history.map((c) => ({
          ...c,
          from: c.from === null ? null : rescaleMark(c.from),
          to: rescaleMark(c.to),
        })),
      })),
    },
  };
}

/**
 * Repairs to a saved World's raw JSON before it is parsed, for values an earlier build wrote
 * that the schema never allowed. Each is a known bug, fixed at its source; this lets the saves
 * it touched open. Pure; returns the input untouched when there is nothing to mend.
 *
 * - 7 Dec 2026: an applicant's CV years were a fraction (from an exact age), where the schema
 *   holds whole years, so every save with a vacancy failed to open. Rounded down.
 */
export function repairSaved(json: unknown): unknown {
  if (!isRecord(json) || !isRecord(json.player) || !Array.isArray(json.player.applicants)) {
    return json;
  }
  let mended = false;
  const applicants = json.player.applicants.map((a: unknown) => {
    if (!isRecord(a) || !isRecord(a.cv)) return a;
    const years = a.cv.years;
    if (typeof years !== "number" || Number.isInteger(years)) return a;
    mended = true;
    return { ...a, cv: { ...a.cv, years: Math.max(0, Math.floor(years)) } };
  });
  return mended ? { ...json, player: { ...json.player, applicants } } : json;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Every upgrade, in order; each is idempotent, so a current save comes back as it went in. */
export function upgradeWorld(world: World): World {
  // The spring turf (7 Dec 2026): a year whose spring weeks have no turf yet gets them.
  return uniqueMessageIds(
    retellEffort(regradePaddockInjuries(addSpringTurf(upgradeEconomy(upgradeRatings(world))))),
  );
}

/**
 * A save whose messages share ids (7 Dec 2026, from the count-based ids and the rolling notes):
 * each repeat after the first takes a new id past the highest, and the list is sorted by id
 * again. Idempotent; the same world back when the ids are unique. Pure.
 */
function uniqueMessageIds(world: World): World {
  const seen = new Set<string>();
  let max = 0;
  for (const m of world.messages) {
    const n = Number(m.id.slice(4));
    if (Number.isFinite(n) && n > max) max = n;
  }
  let changed = false;
  const messages = world.messages.map((m) => {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      return m;
    }
    changed = true;
    max += 1;
    return { ...m, id: `msg_${String(max).padStart(6, "0")}` };
  });
  return changed ? { ...world, messages: sortById(messages) } : world;
}

/**
 * The effort words in earlier runs' notes (7 Dec 2026, the user: "that's a lot of 'hard
 * races'"): "a hard race" off a run that added under `EFFORT.hard`, and "hardly blew" off one
 * that added `EFFORT.easy` or more, as the notes now say. A note left with nothing goes.
 * Idempotent; the same world back when nothing needs it. Pure.
 */
function retellEffort(world: World): World {
  let changed = false;
  const runs = world.runs.map((r) => {
    const note = r.staff_note;
    if (!note) return r;
    let parts = note.replace(/.$/, "").split("; ");
    const was = parts.length;
    parts = parts.filter(
      (p) =>
        !(/^a hard race$/i.test(p) && r.fatigue_added < EFFORT.hard) &&
        !(/^hardly blew$/i.test(p) && r.fatigue_added >= EFFORT.easy),
    );
    if (parts.length === was) return r;
    changed = true;
    const text = parts.join("; ");
    return {
      ...r,
      staff_note: text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}.` : null,
    };
  });
  return changed ? { ...world, runs } : world;
}

/**
 * A one-off correction (7 Dec 2026, agreed with the user): before then a horse out in the
 * paddock could draw a fast-work injury (the user's filly, turned out and doing no work, drew "a
 * strained suspensory" and 109 days). A current injury of ours that is not on the paddock's list,
 * started in the winter (November to February), on a horse that was out in the paddock when it
 * happened (named in that week's "In the paddock" note, or, on the day itself, at the paddock's
 * fitness the morning before), is drawn again from the paddock's list: its permanent damage
 * undone, treatment's shortening kept, and a second look from the vet. Idempotent: the new
 * injury is on the paddock's list. Pure.
 */
function regradePaddockInjuries(world: World): World {
  const playerId = world.player_stable_id;
  if (!playerId) return world;
  const paddockNames = new Set(PADDOCK_DIAGNOSES.map((d) => d[1]));
  const notes = world.messages.filter(
    (m) => m.kind === "yard_note" && m.subject === PADDOCK_SUBJECT,
  );
  let w = world;
  for (const horse of world.horses) {
    if (horse.stable_id !== playerId || horse.status !== "injured") continue;
    const injury = horse.state.injuries.at(-1);
    if (!injury || paddockNames.has(injury.name ?? "")) continue;
    const md = injury.started.slice(5);
    if (md > "02-28" && md < "11-01") continue;
    const named = notes.some(
      (m) =>
        m.date <= injury.started &&
        m.date >= addDays(injury.started, -7) &&
        m.body.includes(`${horse.name}: `),
    );
    const sameDay =
      world.current_date === injury.started &&
      (horse.state.yesterday?.fitness ?? 100) <= REGIMES.turned_out.ceiling + 1;
    if (!named && !sameDay) continue;
    const vetMessage = world.messages.find(
      (m) => m.kind === "injury" && m.horse_id === horse.id && m.date === injury.started,
    );
    const treated = vetMessage?.body.includes("Treated at") ?? false;
    const drawn = rollInjury(
      createRng(`${world.seed}/paddock-regrade:${horse.id}:${injury.started}`),
      injury.started,
      { kind: "turned_out", gallop: null },
    );
    const fresh: Injury = treated
      ? {
          ...drawn,
          days_out: Math.max(1, Math.round(drawn.days_out * INJURY_CARE.treatedDaysFactor)),
          recurrence_risk:
            Math.round(drawn.recurrence_risk * INJURY_CARE.treatedRecurrenceFactor * 100) / 100,
        }
      : drawn;
    // Undo the old injury's permanent damage, and land the new one's (if any).
    const attrs = { ...horse.true_attributes } as Record<string, unknown>;
    const shift = (effects: Injury["permanent_effects"], sign: number) => {
      for (const [key, delta] of Object.entries(effects)) {
        const cur = attrs[key];
        if (typeof cur === "number" && typeof delta === "number")
          attrs[key] = Math.min(100, Math.max(1, cur + sign * delta));
      }
    };
    shift(injury.permanent_effects, -1);
    shift(fresh.permanent_effects, 1);
    const weeks = (days: number) => Math.max(1, Math.round(days / 7));
    const note: Message = {
      id: nextMessageId(w),
      stable_id: playerId,
      date: world.current_date,
      kind: "yard_note",
      from_person: vetMessage?.from_person ?? null,
      subject: `${horse.name}: a second look`,
      body: `I've had another look at ${horse.name}. It isn't ${injury.name ?? "what I thought"}: it's ${fresh.name ?? "a knock"}, picked up in the paddock. About ${weeks(fresh.days_out)} ${weeks(fresh.days_out) === 1 ? "week" : "weeks"} off, not ${weeks(injury.days_out)}.`,
      race_id: null,
      horse_id: horse.id,
      actions: [],
      read_at: null,
    };
    w = {
      ...w,
      horses: w.horses.map((h) =>
        h.id === horse.id
          ? {
              ...h,
              true_attributes: attrs as Horse["true_attributes"],
              state: { ...h.state, injuries: [...h.state.injuries.slice(0, -1), fresh] },
            }
          : h,
      ),
      messages: [...w.messages, note],
    };
  }
  return w;
}

/**
 * The AI yards' money (DESIGN.md §10; 4 Dec 2026). Before the fix they paid every entry,
 * horsebox and riding fee themselves and charged a fee below what the yard cost, so almost
 * all of them were in debt and could not buy or claim. An older save has those debts cleared
 * to nothing, once, and each AI yard's fee set straight to its costs per owner's horse plus the
 * margin, where the month-ends would otherwise take it a few pounds at a time. The player's
 * money is not touched.
 */
function upgradeEconomy(world: World): World {
  if ((world.economy_version ?? 1) >= ECONOMY_VERSION) return world;
  const stables = world.stables.map((s) => {
    if (s.id === world.player_stable_id) return s;
    const horses = world.horses.filter((h) => h.stable_id === s.id && h.status !== "retired");
    const ownerHorses = horses.filter((h) => h.owner_id !== s.trainer_person).length;
    const wages = world.people
      .filter((p) => p.role === "staff" && p.stable_id === s.id)
      .reduce((n, p) => n + (p.contract?.wage_per_month ?? 0), 0);
    const monthly =
      s.box_count * MONEY.rentPerBoxPerMonth +
      wages +
      horses.length * (30 * MONEY.feedPerHorsePerDay + MONEY.routinePerHorsePerMonth);
    const fee =
      ownerHorses > 0
        ? Math.max(
            MONEY.aiFeeMin,
            Math.min(
              MONEY.aiFeeMax,
              Math.round((monthly / (ownerHorses * 30)) * MONEY.aiFeeMargin),
            ),
          )
        : s.fee_per_day;
    return { ...s, balance: Math.max(0, s.balance), fee_per_day: fee };
  });
  return { ...world, economy_version: ECONOMY_VERSION, stables };
}

function upgradeRatings(world: World): World {
  if ((world.rating_scale ?? 1) >= RATING_SCALE) return world;
  const horses = world.horses.map((h) => rescaleHorse(h, world.current_date));
  const byId = new Map(horses.map((h) => [h.id, h]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  const fixtureDate = new Map(world.fixtures.map((f) => [f.id, f.date]));
  // Declared races not yet run: their weights came from the old marks.
  const reweighed = new Map<string, number>();
  const wfa = loadWfa();
  for (const race of world.races) {
    if (race.status !== "declared") continue;
    const declared = world.entries
      .filter((e) => e.race_id === race.id && e.declared && e.withdrawn_reason === null)
      .flatMap((e) => {
        const horse = byId.get(e.horse_id);
        return horse ? [{ entry: e, horse }] : [];
      });
    if (declared.length === 0) continue;
    const weights = allotWeights(
      race,
      fixtureDate.get(race.fixture_id) ?? world.current_date,
      declared.map(({ entry, horse }) => {
        const jockey = entry.jockey_person ? people.get(entry.jockey_person) : undefined;
        return { horse, claim: jockey?.role === "jockey" ? jockey.attributes.claim : 0 };
      }),
      wfa,
    );
    declared.forEach(({ entry }, i) => {
      const w = weights[i];
      if (w !== undefined) reweighed.set(entry.id, w);
    });
  }
  return {
    ...world,
    rating_scale: RATING_SCALE,
    horses,
    entries: world.entries.map((e) =>
      reweighed.has(e.id) ? { ...e, weight_lb: reweighed.get(e.id) as number } : e,
    ),
  };
}
