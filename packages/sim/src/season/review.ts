import { horsesTable, trainersTable } from "../racing/market";
import { nextMessageId, yardVoice } from "../racing/messages";
import { perceivedMark } from "../racing/placing";
import type { Horse, IsoDate, Message, Run, SeasonReview, World, YearNumbers } from "../schema";
import { addDays, racingAge } from "../time/date";
import { saleDays } from "./october";
import { applyTier, tierStanding } from "./tier";

/**
 * The turf season's review and the year end note (DESIGN.md §14 "Brief 6.4 screens", brief 6.4
 * step 6; 5 Dec 2026). The review is worked out once, the day after the year's last turf
 * meeting, and kept with the player; the note is a message on 31 December. Pure.
 */
export const REVIEW = {
  /** The review is looked for from this day of the year; turf ends in early November. */
  from: "10-15",
  /** Classic hopes: turning three and rated this or more on the yard's view. */
  classicMark: 90,
  /** Most improved: risen at least this much on the ratings this year. */
  improvedLb: 5,
  /** A near miss: second, beaten this far or less. */
  nearMissLengths: 0.5,
  /** A lesson: run this many times this year without a win. */
  lessonRuns: 4,
  /** A short-priced favourite well beaten: sent off at this decimal or shorter, out of the first this many. */
  shortPrice: 3,
  wellBeaten: 5,
  /** The year end note's day. */
  yearEnd: "12-31",
} as const;

export const REVIEW_ACTION = "review";

/** The last turf meeting of a year: the latest fixture with a race on turf. */
export function turfEndDate(world: World, year: number): IsoDate | null {
  const prefix = `${year}-`;
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  let last: IsoDate | null = null;
  for (const race of world.races) {
    const date = fixtures.get(race.fixture_id);
    if (!date?.startsWith(prefix) || (last !== null && date <= last)) continue;
    const course = tracks.get(race.track_id)?.courses.find((c) => c.id === race.course_id);
    if (course?.surface === "turf") last = date;
  }
  return last;
}

/** A yard's runs, winners, places and prize money in a year, up to and including `upTo`. */
export function yearNumbers(
  world: World,
  stableId: string,
  year: number,
  upTo: IsoDate,
): YearNumbers {
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const rules = new Map(world.jurisdictions.map((j) => [j.code, j.rules.prize_distribution]));
  const prefix = `${year}-`;
  let runs = 0;
  let wins = 0;
  let places = 0;
  let prize = 0;
  for (const run of world.runs) {
    if (run.stable_id !== stableId || !run.date.startsWith(prefix) || run.date > upTo) continue;
    runs++;
    if (run.position === 1) wins++;
    else if (run.position <= 3) places++;
    const race = races.get(run.race_id);
    const track = tracks.get(run.track_id);
    const share = track ? (rules.get(track.jurisdiction)?.[run.position - 1] ?? 0) : 0;
    prize += Math.round((race?.prize_fund ?? 0) * share);
  }
  return {
    runs,
    wins,
    places,
    strike_rate: runs > 0 ? Math.round((wins / runs) * 100) : 0,
    prize,
  };
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

/** "a short head", "half a length": a winning or losing distance in the form book's words. */
export function marginWords(lengths: number): string {
  if (lengths <= 0.05) return "a nose";
  if (lengths <= 0.1) return "a short head";
  if (lengths <= 0.2) return "a head";
  if (lengths <= 0.3) return "a neck";
  if (lengths <= 0.5) return "half a length";
  if (lengths <= 0.75) return "three parts of a length";
  if (lengths <= 1) return "a length";
  return `${Math.round(lengths * 2) / 2} lengths`;
}

function trackName(world: World, id: string): string {
  return (world.tracks.find((t) => t.id === id)?.name ?? "").replace(/ \(.*\)$/, "");
}

/** Up to three things the season said about the yard: improvement, a near miss, a lesson. */
function storylines(world: World, ours: Run[], horses: Map<string, Horse>, year: number): string[] {
  const out: string[] = [];
  const races = new Map(world.races.map((r) => [r.id, r]));
  // The horse that improved most on the ratings this year.
  let improved: { h: Horse; from: number; to: number } | null = null;
  for (const h of horses.values()) {
    const record = h.state.handicap_marks.find((m) => m.code === "flat");
    const changes = (record?.history ?? []).filter((c) => c.date.startsWith(`${year}-`));
    const first = changes.find((c) => c.from !== null);
    const last = changes[changes.length - 1];
    if (!first || first.from === null || !last) continue;
    const rise = last.to - first.from;
    if (rise >= REVIEW.improvedLb && (!improved || rise > improved.to - improved.from))
      improved = { h, from: first.from, to: last.to };
  }
  if (improved) {
    out.push(
      `${improved.h.name} came on ${improved.to - improved.from} lb, rated ${improved.from} in the spring and ${improved.to} now.`,
    );
  }
  // The narrowest defeat in the richest race.
  const near = ours
    .filter((r) => r.position === 2 && r.lengths_behind <= REVIEW.nearMissLengths)
    .sort(
      (a, b) =>
        (races.get(b.race_id)?.prize_fund ?? 0) - (races.get(a.race_id)?.prize_fund ?? 0) ||
        a.lengths_behind - b.lengths_behind,
    )[0];
  if (near) {
    const h = horses.get(near.horse_id);
    const race = races.get(near.race_id);
    if (h && race)
      out.push(
        `${h.name} was beaten ${marginWords(near.lengths_behind)} in the ${race.name} at ${trackName(world, near.track_id)}. So close.`,
      );
  }
  // A lesson: the horse that ran most without winning, else a short-priced favourite well beaten.
  const byHorse = new Map<string, Run[]>();
  for (const r of ours) byHorse.set(r.horse_id, [...(byHorse.get(r.horse_id) ?? []), r]);
  const maiden = [...byHorse.entries()]
    .filter(([, rs]) => rs.length >= REVIEW.lessonRuns && rs.every((r) => r.position > 1))
    .sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))[0];
  if (maiden) {
    const h = horses.get(maiden[0]);
    const best = Math.min(...maiden[1].map((r) => r.position));
    if (h)
      out.push(
        `${h.name} ran ${maiden[1].length} times without winning, ${ordinal(best)} the best of it. Worth a fresh look at the trip and the ground.`,
      );
  } else {
    const beaten = ours
      .filter((r) => (r.sp ?? 99) <= REVIEW.shortPrice && r.position > REVIEW.wellBeaten)
      .sort((a, b) => (a.sp ?? 99) - (b.sp ?? 99))[0];
    const h = beaten ? horses.get(beaten.horse_id) : undefined;
    const race = beaten ? races.get(beaten.race_id) : undefined;
    if (beaten && h && race)
      out.push(
        `${h.name} went off favourite for the ${race.name} and finished ${ordinal(beaten.position)}. We never quite found out why.`,
      );
  }
  return out.slice(0, 3);
}

/** An owner's verdict on the year, in their own voice, from their horses' runs and their patience. */
function ownerLine(wins: number, places: number, runs: number, patience: number): string {
  if (runs === 0) return "I'd like to see my horse on a racecourse next year.";
  if (wins >= 2) return "A cracking year. Same again next season, please.";
  if (wins === 1) return "A winner, and that's what we're in it for. More next year, I hope.";
  if (places > 0)
    return patience >= 60
      ? "Placed, not quite winning. There's promise there; I'm happy to wait."
      : "Placed is all very well. I'd hoped for a winner by now.";
  return patience >= 60
    ? "A quiet year. I trust you've learned something about them."
    : "Not much to show for the fees. Next year needs to be better.";
}

/** The review of `year`, worked out on `date` (DESIGN.md §14). */
export function seasonReview(world: World, year: number, date: IsoDate): SeasonReview | null {
  const playerId = world.player_stable_id;
  const stable = world.stables.find((s) => s.id === playerId);
  if (!playerId || !stable || !world.player) return null;
  const numbers = yearNumbers(world, playerId, year, date);
  const lastYear = yearNumbers(world, playerId, year - 1, `${year - 1}${date.slice(4)}`);
  const hadLastYear =
    lastYear.runs > 0 || (world.player.reviews ?? []).some((r) => r.year === year - 1);
  const ours = world.runs.filter((r) => r.stable_id === playerId && r.date.startsWith(`${year}-`));
  const horses = new Map(
    world.horses
      .filter((h) => ours.some((r) => r.horse_id === h.id) || h.stable_id === playerId)
      .map((h) => [h.id, h]),
  );
  // The best horse: most prize money this year.
  const top = horsesTable(world, String(year)).find(
    (row) => horses.get(row.horse_id) && ours.some((r) => r.horse_id === row.horse_id),
  );
  const best_horse = top
    ? {
        horse_id: top.horse_id,
        name: top.name,
        line: `${top.wins} ${top.wins === 1 ? "win" : "wins"} from ${top.runs} ${top.runs === 1 ? "run" : "runs"}, £${top.prize.toLocaleString("en-GB")}`,
      }
    : null;
  // The best day: the heaviest moment of the year.
  const races = new Map(world.races.map((r) => [r.id, r]));
  const day = ours
    .filter((r) => r.moment)
    .sort(
      (a, b) => (b.moment?.weight ?? 0) - (a.moment?.weight ?? 0) || (a.date < b.date ? -1 : 1),
    )[0];
  const dayRace = day ? races.get(day.race_id) : undefined;
  const dayHorse = day ? world.horses.find((h) => h.id === day.horse_id) : undefined;
  const best_day =
    day && dayRace && dayHorse && day.moment
      ? {
          horse_id: dayHorse.id,
          race_id: dayRace.id,
          words: `${dayHorse.name} ${day.position === 1 ? "won" : `was ${ordinal(day.position)} in`} the ${dayRace.name} at ${trackName(world, day.track_id)}`,
          tier: day.moment.tier,
        }
      : null;
  // The trainers' table.
  const table = trainersTable(world, String(year)).filter((r) => r.runs > 0 || r.is_player);
  const position = Math.max(1, table.findIndex((r) => r.is_player) + 1);
  const leader = table[0];
  // Owners of ours, not the yard itself.
  const owners: SeasonReview["owners"] = [];
  const ownerIds = [
    ...new Set(
      [...horses.values()]
        .filter((h) => h.stable_id === playerId && h.owner_id !== stable.trainer_person)
        .map((h) => h.owner_id),
    ),
  ].sort();
  for (const id of ownerIds) {
    const owner = world.people.find((p) => p.id === id);
    if (owner?.role !== "owner") continue;
    const theirs = ours.filter((r) => horses.get(r.horse_id)?.owner_id === id);
    owners.push({
      owner_id: id,
      name: `${owner.first_name} ${owner.last_name}`,
      line: ownerLine(
        theirs.filter((r) => r.position === 1).length,
        theirs.filter((r) => r.position > 1 && r.position <= 3).length,
        theirs.length,
        owner.attributes.patience,
      ),
    });
  }
  // Next season.
  const mine = world.horses.filter((h) => h.stable_id === playerId && h.status !== "retired");
  const turning = mine
    .filter((h) => h.status !== "yearling" && racingAge(h.dob, date) === 2)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const targets = world.races
    .filter((r) => {
      const d = fixtures.get(r.fixture_id) ?? "";
      return (
        r.pattern_level === "group1" &&
        r.conditions.age === "3yo" &&
        d.startsWith(`${year + 1}-`) &&
        d < `${year + 1}-08-01`
      );
    })
    .sort((a, b) =>
      (fixtures.get(a.fixture_id) ?? "").localeCompare(fixtures.get(b.fixture_id) ?? ""),
    )
    .map((r) => r.id);
  const previous = [...(world.player.reviews ?? [])].sort((a, b) => b.year - a.year)[0];
  const tier = tierStanding(world, date);
  return {
    year,
    date,
    numbers,
    last: hadLastYear ? lastYear : null,
    best_horse,
    best_day,
    table: {
      position,
      of: table.length,
      leader: leader?.name ?? stable.name,
      leader_prize: leader?.prize ?? 0,
    },
    reputation: Math.round(stable.reputation),
    reputation_before: previous ? previous.reputation : null,
    ...(tier ? { tier } : {}),
    owners,
    stories: storylines(world, ours, horses, year),
    next: {
      turning_three: turning.map((h) => h.id),
      classic_hopes: turning.filter((h) => perceivedMark(h) >= REVIEW.classicMark).map((h) => h.id),
      yearlings: mine.filter((h) => h.status === "yearling").length,
      targets,
      sale_date: saleDays(year + 1)[0] ?? `${year + 1}-10-07`,
    },
  };
}

/** "Winners 12 · Prize money £84,300", for the message. */
function numbersLine(n: YearNumbers): string {
  return `${n.wins} ${n.wins === 1 ? "winner" : "winners"} from ${n.runs} ${n.runs === 1 ? "run" : "runs"}, ${n.places} placed, £${n.prize.toLocaleString("en-GB")} in prize money`;
}

/**
 * The day after the year's last turf meeting (or the first day after it for a save that
 * missed it): the review is worked out and kept, and the stand-in's message brings it.
 */
export function seasonReviewDay(world: World, date: IsoDate): World {
  if (!world.player || !world.player_stable_id) return world;
  if (date.slice(5) < REVIEW.from) return world;
  const year = Number(date.slice(0, 4));
  if ((world.player.reviews ?? []).some((r) => r.year === year)) return world;
  const end = turfEndDate(world, year);
  if (!end || date <= end) return world;
  const review = seasonReview(world, year, date);
  if (!review) return world;
  const voice = yardVoice(world);
  const body = [
    `That's the turf done for ${year}. ${numbersLine(review.numbers)}.`,
    review.best_day ? `The day we'll remember: ${review.best_day.words}.` : null,
    `We finished ${ordinal(review.table.position)} of ${review.table.of} in the trainers' table. It's all in the review.`,
  ].filter((p): p is string => p !== null);
  const message: Message = {
    id: nextMessageId(world),
    stable_id: world.player_stable_id,
    date,
    kind: "season_review",
    from_person: voice?.id ?? null,
    subject: `The ${year} turf season`,
    body: `${body.join("\n\n")}${voice ? `\n\n— ${voice.first_name}` : ""}`,
    race_id: null,
    horse_id: null,
    actions: [REVIEW_ACTION],
    read_at: null,
  };
  const w: World = {
    ...world,
    player: { ...world.player, reviews: [...(world.player.reviews ?? []), review] },
    messages: [...world.messages, message],
  };
  // The tier and the overdraft limit it brings (DESIGN.md §9).
  return review.tier ? applyTier(w, review.tier, date) : w;
}

/** The review of a year, if the yard has had it. */
export function reviewOf(world: World, year: number): SeasonReview | null {
  return (world.player?.reviews ?? []).find((r) => r.year === year) ?? null;
}

/** The review worked out today, if any: Continue opens it. */
export function reviewToday(world: World): SeasonReview | null {
  return (world.player?.reviews ?? []).find((r) => r.date === world.current_date) ?? null;
}

/**
 * 31 December: the year end note from the office: the year's numbers, the balance, the yard
 * and what its horses turn into tomorrow, and the coming year's first big meeting.
 */
export function yearEndNote(world: World, date: IsoDate): World {
  if (date.slice(5) !== REVIEW.yearEnd || !world.player || !world.player_stable_id) return world;
  const playerId = world.player_stable_id;
  const stable = world.stables.find((s) => s.id === playerId);
  if (!stable) return world;
  const year = Number(date.slice(0, 4));
  const n = yearNumbers(world, playerId, year, date);
  const mine = world.horses.filter((h) => h.stable_id === playerId && h.status !== "retired");
  const tomorrow = addDays(date, 1);
  const ages = new Map<number, number>();
  for (const h of mine) {
    const a = racingAge(h.dob, tomorrow);
    ages.set(a, (ages.get(a) ?? 0) + 1);
  }
  const ageWords = [...ages.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([a, c]) => `${c} ${a === 1 ? "yearling" : `${a}-year-old`}${c === 1 ? "" : "s"}`)
    .join(", ");
  // The coming year's first named meeting.
  const first = world.fixtures
    .filter((f) => f.date.startsWith(`${year + 1}-`) && f.meeting_name)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1))[0];
  const paragraphs = [
    `${year} in one line: ${numbersLine(n)}.`,
    `The balance stands at £${Math.round(stable.balance).toLocaleString("en-GB")}.`,
    mine.length > 0
      ? `In the yard tomorrow, when every horse is a year older: ${ageWords}.`
      : "The yard is empty going into the new year.",
    first?.meeting_name
      ? `First big date of ${year + 1}: ${first.meeting_name}, ${trackName(world, first.track_id)}, ${first.date.slice(8, 10).replace(/^0/, "")} ${MONTHS[Number(first.date.slice(5, 7)) - 1]}.`
      : null,
    "Happy new year from the office.",
  ].filter((p): p is string => p !== null);
  const message: Message = {
    id: nextMessageId(world),
    stable_id: playerId,
    date,
    kind: "year_end",
    from_person: null,
    subject: `${year}: the year end`,
    body: paragraphs.join("\n\n"),
    race_id: null,
    horse_id: null,
    actions: [],
    read_at: null,
  };
  return { ...world, messages: [...world.messages, message] };
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
