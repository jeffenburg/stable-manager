import { createRng } from "../rng";
import {
  type IsoDate,
  type Jockey,
  type Message,
  RACE_EVENT,
  type RaceLog,
  type Run,
  type World,
} from "../schema";
import { type JockeyRecord, jockeyRecords } from "./jockeys";
import { nextMessageId } from "./messages";

/**
 * The jockeys in the news (DESIGN.md §9 "The jockeys"; brief 6.8 §5–6, 5 Dec 2026): the
 * championship by winners, following a rider, and the ride in the debrief: what the jockey did,
 * in the assistant's words, and a line from the jockey. Every line from a large pool. Pure.
 */

/** The jockeys' championship for a year: winners first, then prize money. */
export function jockeysTable(
  world: World,
  year: number,
): Array<{ jockey: Jockey; record: JockeyRecord }> {
  const records = jockeyRecords(world, year);
  return world.people
    .filter((p): p is Jockey => p.role === "jockey")
    .map((jockey) => ({
      jockey,
      record: records.get(jockey.id) ?? {
        rides: 0,
        wins: 0,
        places: 0,
        strike_rate: 0,
        prize: 0,
        pattern_wins: 0,
      },
    }))
    .filter((r) => r.record.rides > 0)
    .sort(
      (a, b) =>
        b.record.wins - a.record.wins ||
        b.record.prize - a.record.prize ||
        (a.jockey.id < b.jockey.id ? -1 : 1),
    );
}

/** Follow a rider, or stop. */
export function toggleFollowJockey(world: World, jockeyId: string): World {
  if (!world.player) return world;
  const list = world.player.following_jockeys ?? [];
  const following = list.includes(jockeyId)
    ? list.filter((x) => x !== jockeyId)
    : [...list, jockeyId].sort();
  return { ...world, player: { ...world.player, following_jockeys: following } };
}

function fill(line: string, f: Record<string, string>): string {
  return line.replace(/\{(\w+)\}/g, (m, k: string) => f[k] ?? m);
}

const BIG_WIN = [
  "{rider}, whom you follow, won {race} at {track} on {horse}.",
  "A big one for {rider}: {race} at {track}, on {horse}.",
  "{rider} has landed {race} on {horse}. One for the scrapbook.",
  "{race} goes to {horse}, and {rider} rode it.",
  "{rider} on top in {race} at {track}: {horse} the winner.",
  "Group success for {rider}: {horse} in {race}.",
] as const;
const BOOKED = [
  "{rider} rides {horse} for us in {race} at {track}.",
  "Declared: {horse}, ridden by {rider}, in {race}.",
  "{rider}'s on {horse} at {track} in {race}.",
  "You'll see {rider} in our colours on {horse}, {race} at {track}.",
  "{horse} runs in {race}; {rider} has the ride.",
  "{rider} partners {horse} in {race}.",
] as const;

/**
 * Each day: a followed rider's big win (Group or Listed) today, and a followed rider declared
 * today on one of ours.
 */
export function followedJockeyNews(world: World, date: IsoDate): World {
  const followed = new Set(world.player?.following_jockeys ?? []);
  const playerId = world.player_stable_id;
  if (followed.size === 0 || !playerId) return world;
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t.name.replace(/ \(.*\)$/, "")]));
  const horses = new Map(world.horses.map((h) => [h.id, h.name]));
  const people = new Map(world.people.map((p) => [p.id, p]));
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  let w = world;
  const say = (kind: "big" | "booked", jockeyId: string, horseId: string, raceId: string) => {
    const j = people.get(jockeyId);
    const race = races.get(raceId);
    if (j?.role !== "jockey" || !race) return;
    const rng = createRng(`${world.seed}/jnews:${kind}:${jockeyId}:${raceId}`);
    const pool = kind === "big" ? BIG_WIN : BOOKED;
    const body = fill(pool[rng.int(0, pool.length - 1)] ?? pool[0], {
      rider: `${j.first_name} ${j.last_name}`,
      horse: horses.get(horseId) ?? "",
      race: `the ${race.name}`,
      track: tracks.get(race.track_id) ?? "",
    });
    const m: Message = {
      id: nextMessageId(w),
      stable_id: playerId,
      date,
      kind: "following",
      from_person: null,
      subject:
        kind === "big"
          ? `${j.last_name} wins the ${race.name}`
          : `${j.last_name} rides ${horses.get(horseId) ?? "ours"}`,
      body,
      race_id: race.id,
      horse_id: horseId,
      actions: [],
      read_at: null,
    };
    w = { ...w, messages: [...w.messages, m] };
  };
  for (const r of world.runs) {
    if (r.date !== date || r.position !== 1 || !r.pattern_level || !followed.has(r.jockey_person))
      continue;
    say("big", r.jockey_person, r.horse_id, r.race_id);
  }
  for (const e of world.entries) {
    if (
      e.stable_id !== playerId ||
      !e.declared ||
      !e.jockey_person ||
      !followed.has(e.jockey_person)
    )
      continue;
    const race = races.get(e.race_id);
    if (!race || race.decs_close_at !== date || (fixtures.get(race.fixture_id) ?? "") < date)
      continue;
    say("booked", e.jockey_person, e.horse_id, e.race_id);
  }
  return w;
}

/** What the jockey did, in the assistant's words, from the ride's events. */
const DID: Record<string, readonly string[]> = {
  pace_error: [
    "{rider} got the pace wrong, and that cost us.",
    "I didn't like the fractions {rider} rode to.",
    "{rider} misjudged the gallop early on.",
    "The pace {rider} set (or didn't) was the race lost.",
    "{rider} was caught out by the pace.",
    "Tactically {rider} got it wrong today.",
  ],
  kicked_early: [
    "{rider} got there far too soon. Should have waited.",
    "Went for home too early; {rider} had nothing left for the last furlong.",
    "{rider} pressed the button a furlong too soon.",
    "Too keen to go, {rider}. We'd have been closer waiting.",
    "{rider} committed early and paid for it.",
    "I'd have liked {rider} to sit another furlong.",
  ],
  left_late: [
    "{rider} left it far too late.",
    "Finished like a train, but {rider} gave {him} too much to do.",
    "{rider} waited and waited, and the race was gone.",
    "Should have been asked sooner. {rider} got that one wrong.",
    "{rider} sat too long.",
    "Never seen {him} finish so fast, from so far back. Too late, {rider}.",
  ],
  pulled_hard: [
    "{rider} couldn't get {him} to settle.",
    "{He} fought {rider} for the first half, and that was that.",
    "{rider} never got {him} switched off.",
    "Too free early, and {rider} couldn't hold {him}.",
    "{rider} lost the battle to settle {him}.",
    "Pulled {rider}'s arms out early on.",
  ],
  ran_green: [
    "{rider} did well to keep {him} straight; {he} was green as grass.",
    "{rider} gave {him} a kind education.",
    "{He} didn't know what was going on, and {rider} was patient with {him}.",
    "{rider} let {him} learn. Exactly what I wanted.",
    "Green, but {rider} got {him} home without a hard race.",
    "{rider} nursed {him} round.",
  ],
  blocked: [
    "{rider} got boxed in at the crucial time.",
    "No luck in running for {rider}: shut in when it mattered.",
    "{rider} picked the wrong gap.",
    "Stuck behind a wall of horses, and {rider} couldn't find a way out.",
    "{rider} rode for luck and didn't get any.",
    "If {rider} had gone round we'd have been closer.",
  ],
  slow_start: [
    "{rider} was slow away, and that's not the first time.",
    "Missed the break, and {rider} was chasing the race from there.",
    "Poor start from {rider}.",
    "{rider} lost lengths at the gate.",
    "Fluffed the start: {rider} will be annoyed with that.",
    "The race was lost at the stalls, frankly.",
  ],
  good_win: [
    "{rider} got {him} beautifully settled and timed it to perfection.",
    "A lovely ride from {rider}.",
    "{rider} did everything right.",
    "That was a jockey's race, and {rider} rode it brilliantly.",
    "Textbook from {rider}: in the right place, asked at the right time.",
    "Couldn't fault {rider}. Not a thing.",
    "{rider} was cool as you like.",
    "Give {rider} the credit: a peach of a ride.",
  ],
  good_loss: [
    "Nothing wrong with {rider}'s ride.",
    "{rider} got all there was to get.",
    "Can't blame {rider} for that.",
    "{rider} rode {him} well; {he} just wasn't good enough today.",
    "Faultless from {rider}. The horse is the question.",
    "{rider} gave {him} every chance.",
  ],
};

/** A line from the jockey, by what happened. */
const SAID: Record<string, readonly string[]> = {
  won: [
    "Won with a bit in hand, boss.",
    "Lovely horse. Put me up again.",
    "{He} travelled like a dream.",
    "Never in doubt once we straightened.",
    "That's a nice horse you've got there.",
    "{He} did it all himself, really.",
    "I'd like to keep the ride, if that's all right.",
    "Plenty more to come from {him}.",
  ].map((s) => s.replace("himself", "{himself}")),
  green: [
    "{He}'s still a bit green, boss.",
    "{He} learned a lot today.",
    "Babyish, but there's an engine in there.",
    "{He}'ll come on a ton for that.",
    "Didn't know what to do in the straight. Next time.",
    "Very green. Don't judge {him} on that.",
  ],
  pulled: [
    "Too keen, boss. Cover {him} up next time.",
    "{He} wouldn't settle for me.",
    "Pulled my arms out for six furlongs.",
    "Drop {him} in behind horses next time.",
    "{He} was fresh as anything. Too fresh.",
    "Needs to learn to relax.",
  ],
  blocked: [
    "No luck in running, sorry boss.",
    "I had nowhere to go two out.",
    "Would have been closer with a clear run.",
    "Got stuck. My fault, maybe.",
    "The gap shut on me just when I needed it.",
    "{He} had plenty left; I just couldn't use it.",
  ],
  beaten: [
    "{He} just wasn't good enough today.",
    "Never travelling, boss.",
    "Didn't handle the ground, I'd say.",
    "{He} gave me what {he} had.",
    "I'd try {him} over a different trip.",
    "Something not right today. Get {him} checked.",
    "Bit one-paced when it mattered.",
    "{He} might want some headgear.",
  ],
  close: [
    "So close. Another stride and we'd have had it.",
    "Gutted for you, boss.",
    "{He} ran a blinder. Just touched off.",
    "Nearly. {He} deserves to win one.",
    "That one hurts.",
    "{He} gave everything. Unlucky.",
  ],
};

/**
 * The ride in the debrief (DESIGN.md §9 "The jockeys"): a paragraph from the assistant on what
 * the jockey did, good or bad, and a line from the jockey. Empty without a rider.
 */
export function rideText(world: World, run: Run, log: RaceLog, runner: number): string {
  const j = world.people.find(
    (p): p is Jockey => p.role === "jockey" && p.id === run.jockey_person,
  );
  const horse = world.horses.find((h) => h.id === run.horse_id);
  if (!j || !horse) return "";
  const she = horse.sex === "filly" || horse.sex === "mare";
  const f: Record<string, string> = {
    rider: j.last_name,
    He: she ? "She" : "He",
    he: she ? "she" : "he",
    him: she ? "her" : "him",
    himself: she ? "herself" : "himself",
  };
  const S = log.segments.length;
  const events = new Set(log.event.slice(runner * S, runner * S + S));
  const key = events.has(RACE_EVENT.ran_green)
    ? "ran_green"
    : events.has(RACE_EVENT.kicked_early)
      ? "kicked_early"
      : events.has(RACE_EVENT.left_late)
        ? "left_late"
        : events.has(RACE_EVENT.pulled_hard)
          ? "pulled_hard"
          : events.has(RACE_EVENT.pace_error)
            ? "pace_error"
            : events.has(RACE_EVENT.blocked)
              ? "blocked"
              : events.has(RACE_EVENT.slow_start)
                ? "slow_start"
                : run.position === 1
                  ? "good_win"
                  : "good_loss";
  const rng = createRng(`${world.seed}/ride:${run.id}`);
  const did = DID[key] ?? DID.good_loss ?? [];
  const saidKey =
    run.position === 1
      ? "won"
      : key === "ran_green"
        ? "green"
        : key === "pulled_hard"
          ? "pulled"
          : key === "blocked"
            ? "blocked"
            : run.lengths_behind <= 1
              ? "close"
              : "beaten";
  const said = SAID[saidKey] ?? SAID.beaten ?? [];
  const a = fill(did[rng.fork("did").int(0, did.length - 1)] ?? "", f);
  const b = fill(said[rng.fork("said").int(0, said.length - 1)] ?? "", f);
  // "…," says the jockey: a shape of its own, apart from the owner's Name: "…" line.
  const quote = b.replace(/[.!?]$/, "");
  return `\n\n${a} "${quote}," says ${j.last_name}.`;
}
