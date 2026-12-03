import { feeBand, setFee } from "../money/fees";
import { isEligible } from "../racing/eligibility";
import { enterHorse } from "../racing/entries";
import { pendingRaces, startRace } from "../racing/instructions";
import { formFor } from "../racing/results";
import type { Rng } from "../rng";
import type { Horse, Race, World } from "../schema";
import { distanceKm } from "../start/dayone";
import { daysBetween } from "../time/date";
import { regimeOf, setRegime } from "../training/regimes";

/**
 * Scripted policies in the player's seat (DESIGN.md §17 "Method"): the
 * harness runs them to measure survival and balance. Each acts once a day
 * before the tick, through the same functions the app calls, and never reads
 * a hidden attribute. Naive runs everything everywhere; sensible places horses
 * the way a careful trainer would.
 */

export type PolicyName = "naive" | "sensible";

export interface Policy {
  name: PolicyName;
  /** The day's decisions, before the tick. */
  act: (world: World, rng: Rng) => World;
}

export const POLICY = {
  /** Entries are made for races between these many days ahead. */
  minLeadDays: 3,
  lookaheadDays: 14,
  /** Sensible: fit enough to run, fresh enough to run. */
  minFitness: 65,
  maxFatigue: 45,
  /** Sensible: a local meeting is within this many km of the yard. */
  localKm: 150,
  /** Sensible: work until fitness reaches this, then tick over; easy for this many days after a run. */
  workBelowFitness: 70,
  easyDaysAfterRun: 5,
} as const;

function ourHorses(world: World): Horse[] {
  return world.horses.filter(
    (h) => h.stable_id === world.player_stable_id && h.status === "in_training",
  );
}

/** An entry that still has a race to come: run races keep their entries, so look at the race. */
function hasActiveEntry(world: World, horseId: string): boolean {
  const status = new Map(world.races.map((r) => [r.id, r.status]));
  return world.entries.some(
    (e) =>
      e.horse_id === horseId &&
      e.withdrawn_reason === null &&
      status.get(e.race_id) !== "run" &&
      status.get(e.race_id) !== "abandoned",
  );
}

/** Races the horse could be entered for in the window, soonest first. */
function candidates(world: World, horse: Horse): Array<{ race: Race; date: string }> {
  const today = world.current_date;
  const fixtureDate = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const out: Array<{ race: Race; date: string }> = [];
  for (const race of world.races) {
    if (race.status !== "scheduled" && race.status !== "entries_open") continue;
    const date = fixtureDate.get(race.fixture_id);
    if (!date) continue;
    const lead = daysBetween(today, date);
    if (lead < POLICY.minLeadDays || lead > POLICY.lookaheadDays) continue;
    if (today > race.entries_close_at) continue;
    if (!isEligible(horse, race, { raceDate: date }).eligible) continue;
    out.push({ race, date });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.race.id.localeCompare(b.race.id));
}

/** Run every horse that can run, in the first race that will have it. */
export const naive: Policy = {
  name: "naive",
  act: (world) => {
    let w = world;
    for (const horse of ourHorses(w)) {
      if (hasActiveEntry(w, horse.id)) continue;
      for (const c of candidates(w, horse)) {
        const r = enterHorse(w, horse.id, c.race.id);
        if (r.ok) {
          w = r.world;
          break;
        }
      }
    }
    return w;
  },
};

/**
 * Place horses the way a careful trainer would: fit and fresh before a run,
 * local meetings first, handicaps where the mark fits, work until fit and
 * easy after a run, the fee at the going rate.
 */
export const sensible: Policy = {
  name: "sensible",
  act: (world) => {
    let w = world;
    const stable = w.stables.find((s) => s.id === w.player_stable_id);
    if (!stable) return w;
    const typical = feeBand(stable.reputation).typical;
    w = setFee(w, typical);
    const tracks = new Map(w.tracks.map((t) => [t.id, t]));
    for (const horse of ourHorses(w)) {
      // Regime from where the horse is.
      const last = formFor(w, horse.id)[0];
      const current = regimeOf(horse);
      const wanted =
        last && daysBetween(last.date, w.current_date) <= POLICY.easyDaysAfterRun
          ? { kind: "easy" as const, gallop: null }
          : horse.state.fitness < POLICY.workBelowFitness
            ? { kind: "work" as const, gallop: "sustained" as const }
            : { kind: "routine" as const, gallop: null };
      if (current.kind !== wanted.kind) w = setRegime(w, horse.id, wanted);
      // An entry when fit and fresh and not already in.
      if (hasActiveEntry(w, horse.id)) continue;
      if (horse.state.fitness < POLICY.minFitness || horse.state.fatigue > POLICY.maxFatigue)
        continue;
      const mark = horse.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null;
      const scored = candidates(w, horse).map((c) => {
        const track = tracks.get(c.race.track_id);
        const km = track ? distanceKm(stable.yard.location, track.location) : 999;
        let score = 0;
        if (km <= POLICY.localKm) score += 2;
        const band = c.race.conditions.rating_band;
        if (band && mark !== null && mark >= band.min && mark <= band.max) score += 2;
        if (c.race.class >= 5) score += 1;
        return { ...c, score, km };
      });
      scored.sort(
        (a, b) =>
          b.score - a.score ||
          a.km - b.km ||
          a.date.localeCompare(b.date) ||
          a.race.id.localeCompare(b.race.id),
      );
      for (const c of scored) {
        const r = enterHorse(w, horse.id, c.race.id);
        if (r.ok) {
          w = r.world;
          break;
        }
      }
    }
    return w;
  },
};

export const POLICIES: Record<PolicyName, Policy> = { naive, sensible };

/** After the tick: start every race left waiting for the player, as the pre-race screen would. */
export function runPending(world: World): World {
  let w = world;
  for (const race of pendingRaces(w)) {
    const started = startRace(w, race.id);
    if (started) w = started.world;
  }
  return w;
}
