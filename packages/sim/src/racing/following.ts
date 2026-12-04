import type { Horse, IsoDate, Message, Race, RaceLog, Run, World } from "../schema";
import { nextMessageId } from "./messages";

/**
 * Horses to follow (DESIGN.md §12 "Following", brief 6.3b §4; built 4 Dec 2026): the one
 * that thrashed you. The list lives on the player's registration, so it is the player's
 * alone and costs no table. The office writes when a followed horse is declared and when
 * it runs; the paper notes when one it writes about is on the player's list. Pure.
 */

export const FOLLOWING = {
  /** A rival that beat one of ours by this many lengths is offered as one to follow. */
  beatUsByLengths: 3,
  /** A winner by this much in a race we ran in is offered too. */
  wonByLengths: 5,
} as const;

export interface Follow {
  horse_id: string;
  since: IsoDate;
  /** The player's own line: "beat us 8L at Kempton, looked a machine". */
  note: string;
  /** Why it was offered, when it was: "beat us by 8 lengths at Kempton". */
  reason: string | null;
}

export function followingOf(world: World): readonly Follow[] {
  return world.player?.following ?? [];
}

export function isFollowed(world: World, horseId: string): boolean {
  return followingOf(world).some((f) => f.horse_id === horseId);
}

/** Follow a horse; following one already followed updates its note and reason. */
export function follow(
  world: World,
  horseId: string,
  date: IsoDate,
  note = "",
  reason: string | null = null,
): World {
  if (!world.player) return world;
  const rest = followingOf(world).filter((f) => f.horse_id !== horseId);
  const existing = followingOf(world).find((f) => f.horse_id === horseId);
  const entry: Follow = {
    horse_id: horseId,
    since: existing?.since ?? date,
    note: note || existing?.note || "",
    reason: reason ?? existing?.reason ?? null,
  };
  return { ...world, player: { ...world.player, following: [...rest, entry] } };
}

export function unfollow(world: World, horseId: string): World {
  if (!world.player) return world;
  return {
    ...world,
    player: {
      ...world.player,
      following: followingOf(world).filter((f) => f.horse_id !== horseId),
    },
  };
}

export function setFollowNote(world: World, horseId: string, note: string): World {
  if (!world.player || !isFollowed(world, horseId)) return world;
  return {
    ...world,
    player: {
      ...world.player,
      following: followingOf(world).map((f) => (f.horse_id === horseId ? { ...f, note } : f)),
    },
  };
}

export interface FollowOffer {
  horse_id: string;
  name: string;
  reason: string;
}

/**
 * Why you might follow one: after a race we ran in, the rivals that beat one of ours by
 * three lengths or more, or won by five or more, with the reason written for the note.
 */
export function followOffers(
  world: World,
  _race: Race,
  log: RaceLog,
  trackName: string,
): FollowOffer[] {
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const ourIds = new Set(
    log.runners.filter((id) => horses.get(id)?.stable_id === world.player_stable_id),
  );
  if (ourIds.size === 0) return [];
  const order = log.result.order;
  const behind = log.result.lengths_behind;
  const ourBest = order.findIndex((idx) => ourIds.has(log.runners[idx] ?? ""));
  if (ourBest < 0) return [];
  const ourBehind = behind[ourBest] ?? 0;
  const offers: FollowOffer[] = [];
  for (const [place, idx] of order.entries()) {
    const id = log.runners[idx];
    if (!id || ourIds.has(id) || isFollowed(world, id)) continue;
    const horse = horses.get(id);
    if (!horse) continue;
    const gap = ourBehind - (behind[place] ?? 0);
    const winningMargin = place === 0 ? (behind[1] ?? 0) : 0;
    if (gap >= FOLLOWING.beatUsByLengths) {
      offers.push({
        horse_id: id,
        name: horse.name,
        reason: `beat us by ${lengthsShort(gap)} at ${trackName}`,
      });
    } else if (place === 0 && winningMargin >= FOLLOWING.wonByLengths) {
      offers.push({
        horse_id: id,
        name: horse.name,
        reason: `won by ${lengthsShort(winningMargin)} at ${trackName} with us behind`,
      });
    }
  }
  return offers;
}

function lengthsShort(l: number): string {
  const r = Math.round(l * 2) / 2;
  return `${r % 1 === 0 ? r : r.toFixed(1)}L`;
}

export interface FollowingRow {
  follow: Follow;
  horse: Horse;
  trainer: string;
  mark: number | null;
  lastRun: Run | null;
  /** The next race it is entered or declared in, with the fixture's date. */
  next: { race: Race; date: IsoDate } | null;
}

/** The Following list: the ones about to run float up, then the rest by name. */
export function followingRows(world: World): FollowingRow[] {
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const stables = new Map(world.stables.map((s) => [s.id, s]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  const races = new Map(world.races.map((r) => [r.id, r]));
  const fixtureDate = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const rows: FollowingRow[] = [];
  for (const f of followingOf(world)) {
    const horse = horses.get(f.horse_id);
    if (!horse) continue;
    const stable = horse.stable_id ? stables.get(horse.stable_id) : undefined;
    const trainer = stable ? people.get(stable.trainer_person) : undefined;
    const runs = world.runs
      .filter((r) => r.horse_id === horse.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const next =
      world.entries
        .filter((e) => e.horse_id === horse.id && e.withdrawn_reason === null)
        .map((e) => races.get(e.race_id))
        .filter((r): r is Race => r !== undefined && r.status !== "run" && r.status !== "abandoned")
        .map((race) => ({ race, date: fixtureDate.get(race.fixture_id) ?? "" }))
        .filter((x) => x.date >= world.current_date)
        .sort(
          (a, b) => a.date.localeCompare(b.date) || a.race.off_time.localeCompare(b.race.off_time),
        )[0] ?? null;
    rows.push({
      follow: f,
      horse,
      trainer: trainer
        ? `${trainer.first_name.charAt(0)}. ${trainer.last_name}`
        : (stable?.name ?? "—"),
      mark: horse.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null,
      lastRun: runs[0] ?? null,
      next,
    });
  }
  rows.sort((a, b) => {
    if (a.next && b.next)
      return a.next.date.localeCompare(b.next.date) || a.horse.name.localeCompare(b.horse.name);
    if (a.next) return -1;
    if (b.next) return 1;
    return a.horse.name.localeCompare(b.horse.name);
  });
  return rows;
}

/** The office's note when a followed horse is declared to run: one line, the race linked. */
export function followedDeclared(world: World, raceId: string, date: IsoDate): World {
  if (!world.player || world.player_stable_id === null) return world;
  const followed = new Set(followingOf(world).map((f) => f.horse_id));
  if (followed.size === 0) return world;
  const race = world.races.find((r) => r.id === raceId);
  if (!race) return world;
  const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
  const track = world.tracks.find((t) => t.id === race.track_id);
  const runners = world.entries.filter(
    (e) =>
      e.race_id === raceId && e.declared && e.withdrawn_reason === null && followed.has(e.horse_id),
  );
  if (runners.length === 0) return world;
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const messages: Message[] = [];
  for (const e of runners) {
    const horse = horses.get(e.horse_id);
    if (!horse) continue;
    messages.push({
      id: nextMessageId({ ...world, messages: [...world.messages, ...messages] }),
      stable_id: world.player_stable_id,
      date,
      kind: "following",
      from_person: null,
      subject: `${horse.name} runs ${fixture ? dayWords(fixture.date, date) : "soon"}`,
      body: `${horse.name}, on your list, is declared for the ${race.name} at ${track?.name ?? "the races"}${fixture ? ` ${dayWords(fixture.date, date)}` : ""}, ${race.distance_f % 1 === 0 ? race.distance_f : race.distance_f.toFixed(1)}f.`,
      race_id: race.id,
      horse_id: horse.id,
      actions: [],
      read_at: null,
    });
  }
  return { ...world, messages: [...world.messages, ...messages] };
}

/** The office's line when a followed horse has run: its placing and the form book's comment. */
export function followedRan(
  world: World,
  race: Race,
  runs: readonly Run[],
  trackName: string,
  date: IsoDate,
): Message[] {
  if (!world.player || world.player_stable_id === null) return [];
  const followed = new Set(followingOf(world).map((f) => f.horse_id));
  if (followed.size === 0) return [];
  const horses = new Map(world.horses.map((h) => [h.id, h]));
  const winner = runs.find((r) => r.position === 1);
  const messages: Message[] = [];
  for (const run of runs) {
    if (!followed.has(run.horse_id)) continue;
    const horse = horses.get(run.horse_id);
    if (!horse) continue;
    const won = run.position === 1;
    const placing = won
      ? `won the ${race.name} at ${trackName}`
      : `was ${ordinal(run.position)} of ${run.runners} in the ${race.name} at ${trackName}, ${run.lengths_behind.toFixed(1)}L behind ${winner ? (horses.get(winner.horse_id)?.name ?? "the winner") : "the winner"}`;
    messages.push({
      id: nextMessageId({ ...world, messages: [...world.messages, ...messages] }),
      stable_id: world.player_stable_id,
      date,
      kind: "following",
      from_person: null,
      subject: `${horse.name}: ${won ? "won" : ordinal(run.position)} at ${trackName}`,
      body: `${horse.name}, on your list, ${placing}.${run.phrase ? ` "${run.phrase}"` : ""}${run.sp ? ` Returned at ${spWords(run.sp)}.` : ""}`,
      race_id: race.id,
      horse_id: horse.id,
      actions: [],
      read_at: null,
    });
  }
  return messages;
}

function spWords(decimal: number): string {
  // The ladder lives in odds.ts; a plain fraction is enough for a note.
  const n = decimal - 1;
  if (Math.abs(n - 1) < 1e-9) return "evens";
  if (n >= 1)
    return `${Math.round(n * 2) / 2 === Math.round(n) ? Math.round(n) : (Math.round(n * 2) / 2).toFixed(1)}/1`;
  return `${Math.round(n * 4)}/4`;
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** "today", "tomorrow", "on Saturday 12 Jun". */
function dayWords(date: IsoDate, today: IsoDate): string {
  if (date === today) return "today";
  const d = new Date(`${date}T00:00:00Z`);
  const t = new Date(`${today}T00:00:00Z`);
  const days = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  if (days === 1) return "tomorrow";
  return `on ${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" })}`;
}
