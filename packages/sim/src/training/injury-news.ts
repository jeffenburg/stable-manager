import { nextMessageId } from "../racing/messages";
import type { Horse, Injury, IsoDate, Message, Person, Race, World } from "../schema";
import { addDays, daysBetween } from "../time/date";

/**
 * What the yard says about an injury beyond the vet's diagnosis (DESIGN.md §6 "Injuries";
 * built 4 Dec 2026): the assistant on the entries and the target the horse will miss, the
 * head lad when it is back in work, and how much the staff mind. Pure.
 */

export const INJURY_NEWS = {
  /** A race this many days past the expected return is named as tight: back, but short of work. */
  tightAfterDays: 21,
  /** Staff morale: by severity, and by the biggest race the horse will miss. */
  moraleBySeverity: { 1: 0, 2: -1, 3: -2, 4: -3, 5: -4 } as Record<number, number>,
  missedGroup1: -5,
  missedPattern: -3,
  missedValuable: -3,
  missedTarget: -3,
  valuablePrize: 50_000,
  moraleFloor: -8,
} as const;

interface Missed {
  race: Race;
  date: IsoDate;
  /** Inside the time off; otherwise just after it, short of work. */
  out: boolean;
  target: boolean;
}

/** The entries (and the target) an injury puts in doubt, soonest first. */
export function racesMissed(world: World, horse: Horse, injury: Injury, date: IsoDate): Missed[] {
  const back = addDays(date, injury.days_out);
  const tightUntil = addDays(back, INJURY_NEWS.tightAfterDays);
  const fixtureDate = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const races = new Map(world.races.map((r) => [r.id, r]));
  const target = horse.state.plan?.target_race_id ?? null;
  const ids = new Set(
    world.entries
      .filter((e) => e.horse_id === horse.id && e.withdrawn_reason === null)
      .map((e) => e.race_id),
  );
  if (target) ids.add(target);
  const out: Missed[] = [];
  for (const id of ids) {
    const race = races.get(id);
    if (!race || race.status === "run" || race.status === "abandoned") continue;
    const d = fixtureDate.get(race.fixture_id);
    if (!d || d < date || d > tightUntil) continue;
    out.push({ race, date: d, out: d <= back, target: id === target });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.race.id.localeCompare(b.race.id));
}

function staffMember(world: World, role: "assistant_trainer" | "head_lad"): Person | undefined {
  return world.people.find(
    (p) =>
      p.role === "staff" &&
      p.stable_id === world.player_stable_id &&
      p.attributes.staff_role === role,
  );
}

function pronouns(horse: Horse) {
  const she = horse.sex === "filly" || horse.sex === "mare";
  return { he: she ? "she" : "he", him: she ? "her" : "him", He: she ? "She" : "He" };
}

function dayWords(d: IsoDate): string {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/**
 * The assistant's note on an injured horse's entries: which it will miss, which it might
 * just make short of work, and whether the target is gone. Null when nothing is affected.
 */
export function injuryEntriesNote(
  world: World,
  horse: Horse,
  injury: Injury,
  date: IsoDate,
): Message | null {
  if (world.player_stable_id === null) return null;
  const missed = racesMissed(world, horse, injury, date);
  if (missed.length === 0) return null;
  const tracks = new Map(world.tracks.map((t) => [t.id, t.name]));
  const p = pronouns(horse);
  const speaker = staffMember(world, "assistant_trainer") ?? staffMember(world, "head_lad");
  const where = (m: Missed) =>
    `the ${m.race.name} at ${tracks.get(m.race.track_id) ?? "the races"} on ${dayWords(m.date)}`;
  const gone = missed.filter((m) => m.out);
  const tight = missed.filter((m) => !m.out);
  const paragraphs: string[] = [];
  if (gone.length > 0) {
    paragraphs.push(
      `${horse.name} won't make ${gone.map(where).join(", or ")}. ${
        gone.length === 1 ? "Do you want to take" : "Do you want to take"
      } ${p.him} out now? The fee's gone either way, but I'd rather the entry wasn't sitting there.`,
    );
  }
  if (tight.length > 0) {
    paragraphs.push(
      `${p.He} might be back in time for ${tight.map(where).join(" or ")}, but ${p.he}'d be short of work. We'll see how ${p.he} comes back.`,
    );
  }
  const target = missed.find((m) => m.target);
  if (target) {
    paragraphs.push(
      target.out
        ? `The aim at the ${target.race.name} looks beyond us now. I'll keep it on until you say otherwise.`
        : `The ${target.race.name} is still the aim, just about. It depends how quickly ${p.he} heals.`,
    );
  }
  const first = gone[0] ?? missed[0];
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id,
    date,
    kind: "yard_note",
    from_person: speaker?.id ?? null,
    subject:
      gone.length > 0
        ? `${horse.name} won't make ${gone.length === 1 ? (tracks.get(gone[0]?.race.track_id ?? "") ?? "the entry") : `${gone.length} entries`}`
        : `${horse.name}: the entries`,
    body: paragraphs.join("\n\n"),
    race_id: first?.race.id ?? null,
    horse_id: horse.id,
    actions: [],
    read_at: null,
  };
}

/** The head lad when a horse is back in work after an injury. */
export function backInTrainingNote(world: World, horse: Horse, date: IsoDate): Message | null {
  if (world.player_stable_id === null) return null;
  const p = pronouns(horse);
  const healed = (horse.state.injury_history ?? []).filter((i) => i.healed === date);
  const started = healed.reduce<IsoDate | null>(
    (s, i) => (s === null || i.started < s ? i.started : s),
    null,
  );
  const weeks = started ? Math.max(1, Math.round(daysBetween(started, date) / 7)) : null;
  const fitness = Math.round(horse.state.fitness);
  const speaker = staffMember(world, "head_lad") ?? staffMember(world, "assistant_trainer");
  const ready =
    fitness >= 75
      ? `${p.He} hasn't lost much; a couple of weeks of work and ${p.he}'s ready to run.`
      : fitness >= 55
        ? `Fitness is down to ${fitness}, so give ${p.him} three or four weeks of work before ${p.he} runs.`
        : `Fitness is down to ${fitness}. It'll be a month or more of work before ${p.he}'s ready to run.`;
  const target = horse.state.plan?.target_race_id
    ? world.races.find((r) => r.id === horse.state.plan?.target_race_id)
    : undefined;
  const paragraphs = [
    `${horse.name} is back in training${weeks ? ` after ${weeks} week${weeks === 1 ? "" : "s"} off` : ""}. The vet's happy and ${p.he} trotted up sound this morning.`,
    ready,
  ];
  if (target) paragraphs.push(`The ${target.name} is still the aim.`);
  return {
    id: nextMessageId(world),
    stable_id: world.player_stable_id,
    date,
    kind: "yard_note",
    from_person: speaker?.id ?? null,
    subject: `${horse.name} is back in training`,
    body: paragraphs.join("\n\n"),
    race_id: null,
    horse_id: horse.id,
    actions: [],
    read_at: null,
  };
}

/** How much an injury flattens the staff: its severity, and the biggest race it costs. */
export function injuryMoraleDelta(
  world: World,
  horse: Horse,
  injury: Injury,
  date: IsoDate,
): number {
  let delta = INJURY_NEWS.moraleBySeverity[injury.severity] ?? 0;
  let worst = 0;
  for (const m of racesMissed(world, horse, injury, date)) {
    if (!m.out) continue;
    let hit = 0;
    if (m.race.pattern_level === "group1") hit = INJURY_NEWS.missedGroup1;
    else if (m.race.pattern_level !== null) hit = INJURY_NEWS.missedPattern;
    else if (m.race.prize_fund >= INJURY_NEWS.valuablePrize) hit = INJURY_NEWS.missedValuable;
    if (m.target) hit = Math.min(hit, INJURY_NEWS.missedTarget);
    worst = Math.min(worst, hit);
  }
  delta += worst;
  return Math.max(INJURY_NEWS.moraleFloor, delta);
}
