import { loadWfa } from "./content";
import { overallAbility, ratingFromAbility } from "./generate/ability";
import { legacyValueFromAbility, valueFromAbility } from "./generate/horse";
import { MONEY } from "./money/money";
import { allotWeights } from "./racing/weights";
import type { Horse, World } from "./schema";
import { racingAge } from "./time/date";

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

export function upgradeWorld(world: World): World {
  return upgradeEconomy(upgradeRatings(world));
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
