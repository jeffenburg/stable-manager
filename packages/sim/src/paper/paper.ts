import { formatDistance } from "../generate/calendar";
import { abandonReason } from "../racing/abandon";
import { formatLengths } from "../racing/commentary";
import { parSpeed } from "../racing/engine";
import { isFollowed } from "../racing/following";
import { jockeysTable } from "../racing/jockey-news";
import { trainersTable } from "../racing/market";
import { formatOdds } from "../racing/odds";
import { createRng, type Rng } from "../rng";
import type { IsoDate, PatternLevel, Race, Run, World } from "../schema";
import { careerLine, ofNote } from "../season/retire";
import { TIER_NAME, TIER_ORDER } from "../season/tier";
import { addDays, isoWeekday } from "../time/date";
import { previewPieces } from "./preview";

/**
 * The paper's writers (DESIGN.md §12 "The paper", brief 6.3b §1; built 4 Dec 2026). Each
 * day the paper prints two to four pieces from the day's results, ranked by what racing
 * people would read first: a pattern race, a wide-margin win, a two-year-old winning on
 * debut, and our yard only when it has earned a line. Templated, a little dry and a little
 * sly, deterministic from the world's seed and the date; nothing is stored, the paper is
 * read straight from the record, so any day's edition can be reprinted.
 */

export type PieceKind =
  | "pattern_result"
  | "wide_margin"
  | "debut_winner"
  | "our_career_day"
  | "our_big_day"
  | "our_first_winner"
  | "our_pattern_winner"
  | "fast_time"
  | "yards_in_form"
  | "handicapper_rises"
  | "big_sale"
  | "our_losing_run"
  | "shock_result"
  | "beaten_favourite"
  | "abandoned"
  | "retirement"
  | "season_end"
  | "title_race";

export interface PaperPiece {
  id: string;
  kind: PieceKind;
  /** The condensed red label: "Group 1 · Ascot". */
  kicker: string;
  headline: string;
  /** "Ascot, Saturday". */
  dateline: string;
  body: string;
  /** Who it is about, for the links. */
  horse_id: string | null;
  race_id: string | null;
  stable_id: string | null;
  /** Newsworthiness, for the order; the lead is the heaviest. */
  weight: number;
  /** The piece is about the player's yard. */
  ours: boolean;
}

export const PAPER_RULES = {
  piecesPerDay: { min: 2, max: 4, bigDay: 6 },
  wideMarginLengths: 5,
  patternWeight: { group1: 10, group2: 8, group3: 6, listed: 5 } as Record<PatternLevel, number>,
  classWeight: { 1: 3, 2: 2.5, 3: 1.5, 4: 1, 5: 0.6, 6: 0.3, 7: 0.2 } as Record<number, number>,
  /** A winner at this price or longer is a shock (20/1) in an ordinary race. */
  shockDecimal: 21,
  /** A favourite at this price or shorter (6/4) beaten out of the places is a story, odds-on out of the first two; one a day, the worst. */
  beatenFavouriteDecimal: 2.5,
} as const;

interface Day {
  world: World;
  date: IsoDate;
  races: Map<string, Race>;
  trackName: Map<string, string>;
  horseName: Map<string, string>;
  yardName: Map<string, string>;
  trainerName: Map<string, string>;
  personName: Map<string, string>;
  prizeOf: (race: Race, position: number) => number;
  weekday: string;
}

function dayOf(world: World, date: IsoDate): Day {
  const people = new Map(world.people.map((p) => [p.id, p]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const rules = new Map(world.jurisdictions.map((j) => [j.code, j.rules.prize_distribution]));
  const trainerName = new Map<string, string>();
  for (const s of world.stables) {
    const t = people.get(s.trainer_person);
    trainerName.set(s.id, t ? `${t.first_name.charAt(0)}. ${t.last_name}` : s.name);
  }
  const d = new Date(`${date}T00:00:00Z`);
  return {
    world,
    date,
    races: new Map(world.races.map((r) => [r.id, r])),
    trackName: new Map(world.tracks.map((t) => [t.id, t.name])),
    horseName: new Map(world.horses.map((h) => [h.id, h.name])),
    yardName: new Map(world.stables.map((s) => [s.id, s.name])),
    trainerName,
    personName: new Map(
      world.people.map((p) => [p.id, `${p.first_name.charAt(0)}. ${p.last_name}`]),
    ),
    prizeOf: (race, position) => {
      const track = tracks.get(race.track_id);
      const share = (track ? rules.get(track.jurisdiction) : undefined)?.[position - 1] ?? 0;
      return Math.round(race.prize_fund * share);
    },
    weekday: d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }),
  };
}

interface ResultFacts {
  race: Race;
  track: string;
  short: string;
  winner: string;
  winnerId: string;
  yard: string;
  trainer: string;
  jockey: string;
  second: string;
  margin: string;
  marginLengths: number;
  runners: number;
  distance: string;
  prize: string;
  level: string;
  ours: boolean;
  runs: Run[];
  weekdayWord: string;
  /** The winner's starting price as the ladder writes it, and " at 7/2" for a sentence; empty before the market. */
  sp: string;
  priceClause: string;
  /** The beaten favourite, when there was one: its name, price, placing and the yard. */
  fav: {
    name: string;
    id: string;
    sp: string;
    decimal: number;
    position: number;
    yard: string;
    trainer: string;
  } | null;
}

const LEVEL_WORD: Record<PatternLevel, string> = {
  group1: "Group 1",
  group2: "Group 2",
  group3: "Group 3",
  listed: "Listed",
};

function pounds(n: number): string {
  return `£${Math.round(n).toLocaleString("en-GB")}`;
}

function facts(day: Day, raceId: string, runs: Run[]): ResultFacts | null {
  const race = day.races.get(raceId);
  if (!race) return null;
  const sorted = [...runs].sort((a, b) => a.position - b.position);
  const first = sorted[0];
  if (!first) return null;
  const track = day.trackName.get(race.track_id) ?? "the races";
  const priced = sorted.filter((r) => r.sp !== undefined);
  const shortest =
    priced.length === sorted.length && priced.length > 0
      ? Math.min(...priced.map((r) => r.sp as number))
      : null;
  const favRun = shortest === null ? undefined : sorted.find((r) => r.sp === shortest);
  return {
    race,
    track,
    weekdayWord: day.weekday,
    sp: first.sp ? formatOdds(first.sp) : "",
    priceClause: first.sp ? ` at ${formatOdds(first.sp)}` : "",
    fav:
      favRun && favRun.position > 1
        ? {
            name: day.horseName.get(favRun.horse_id) ?? "the favourite",
            id: favRun.horse_id,
            sp: formatOdds(favRun.sp as number),
            decimal: favRun.sp as number,
            position: favRun.position,
            yard: day.yardName.get(favRun.stable_id) ?? "the yard",
            trainer: day.trainerName.get(favRun.stable_id) ?? "the trainer",
          }
        : null,
    short: track.replace(/ \(.*\)$/, "").replace(/ Park$/, ""),
    winner: day.horseName.get(first.horse_id) ?? "the winner",
    winnerId: first.horse_id,
    yard: day.yardName.get(first.stable_id) ?? "the yard",
    trainer: day.trainerName.get(first.stable_id) ?? "the trainer",
    jockey: day.personName.get(first.jockey_person) ?? "the jockey",
    second: sorted[1] ? (day.horseName.get(sorted[1].horse_id) ?? "the runner-up") : "",
    margin: lengthsWords(sorted[1]?.lengths_behind ?? 0),
    marginLengths: sorted[1]?.lengths_behind ?? 0,
    runners: sorted.length,
    distance: formatDistance(race.distance_f),
    prize: pounds(day.prizeOf(race, 1)),
    level: race.pattern_level ? LEVEL_WORD[race.pattern_level] : `Class ${race.class}`,
    ours: first.stable_id === day.world.player_stable_id,
    runs: sorted,
  };
}

/** "a neck", "three and a half lengths", "a distance". */
export function lengthsWords(l: number): string {
  if (l < 0.05) return "a dead-heat";
  if (l < 0.1) return "a nose";
  if (l < 0.2) return "a short head";
  if (l < 0.4) return "a head";
  if (l < 0.7) return "a neck";
  if (l < 1) return "half a length";
  if (l >= 30) return "a distance";
  const short = formatLengths(l);
  return `${short} length${l < 1.4 ? "" : "s"}`;
}

const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[rng.int(0, xs.length - 1)] as T;

type Tmpl = (f: ResultFacts) => string;

/** A shock: the winner returned at a long price (4 Dec 2026, with the market). */
const SHOCK_HEAD: readonly Tmpl[] = [
  (f) => `${f.winner} springs a ${f.sp} surprise at ${f.short}`,
  (f) => `${f.sp} shot ${f.winner} upsets the book`,
  (f) => `Nobody saw ${f.winner} coming at ${f.sp}`,
  (f) => `${f.winner} shocks ${f.short} at ${f.sp}`,
  (f) => `The bookmakers' day: ${f.winner} wins at ${f.sp}`,
  (f) => `${f.trainer}'s ${f.winner} in at ${f.sp}`,
  (f) => `${f.winner} (${f.sp}) has the ring in uproar`,
  (f) => `A ${f.sp} winner for ${f.yard} at ${f.short}`,
];
const SHOCK_BODY: readonly Tmpl[] = [
  (f) =>
    `Nobody had ${f.winner} on their list at ${f.short}, which is why the horse was ${f.sp}. ${f.jockey} had ${f.trainer}'s runner handy throughout the ${f.distance} ${f.level} and beat ${f.second} by ${f.margin}. The ring went quiet and then rather loud.`,
  (f) =>
    `At ${f.sp} the market had ${f.winner} down as one of the ${f.runners} making up the numbers in the ${f.race.name}. The market was wrong by ${f.margin}, which is the gap back to ${f.second}. ${f.yard} collects ${f.prize} and will say they always fancied it.`,
  (f) =>
    `${f.winner} was returned at ${f.sp} and won the ${f.race.name} by ${f.margin}. ${f.trainer} wore the look of a man who had backed it and the look of a man who hadn't, both at once. ${f.second} ran a fine race in defeat and nobody will remember.`,
  (f) =>
    `The result at ${f.short}: ${f.winner}, ${f.sp}, by ${f.margin} from ${f.second}. The form book will need a moment with that one. ${f.jockey} said the horse travelled like a good one from the gates, which is what jockeys say.`,
  (f) =>
    `They went off at ${f.short} with ${f.winner} friendless in the betting at ${f.sp}, and came back with ${f.winner} ${f.margin} clear of ${f.second} over ${f.distance}. ${f.prize} to ${f.yard}, and a few torn-up tickets in the grandstand.`,
  (f) =>
    `${f.sp}. That was the price about ${f.winner} as the stalls opened for the ${f.race.name}, and it was the price about a horse that beat ${f.second} by ${f.margin} without being asked a serious question. ${f.trainer} has a new favourite horse.`,
  (f) =>
    `There is a reason the market is not always right, and on ${f.weekdayWord} at ${f.short} the reason was ${f.winner}, sent off ${f.sp} and home by ${f.margin}. ${f.second} was second, and the favourite was nowhere worth describing.`,
  (f) =>
    `${f.winner} won the ${f.level} over ${f.distance} at ${f.short} by ${f.margin}, which would be unremarkable except that the horse was ${f.sp}. ${f.yard} had one runner at the meeting and this was it. ${f.prize} well spent on the petrol.`,
];
/** The favourite beaten: the market's horse let its backers down (4 Dec 2026). */
const BEATEN_FAV_HEAD: readonly Tmpl[] = [
  (f) => `${f.fav?.sp} favourite ${f.fav?.name} beaten at ${f.short}`,
  (f) => `${f.fav?.name} lets the money down`,
  (f) => `Favourite ${f.fav?.name} only ${ordinalWord(f.fav?.position ?? 4)} behind ${f.winner}`,
  (f) => `${f.winner} turns over ${f.fav?.name}`,
  (f) => `No joy for ${f.fav?.name}'s backers at ${f.short}`,
  (f) => `${f.fav?.name} fails to fire in the ${f.race.name}`,
  (f) => `${f.fav?.sp} ${f.fav?.name} well held as ${f.winner} scores`,
  (f) => `The jolly beaten: ${f.fav?.name} ${ordinalWord(f.fav?.position ?? 4)} at ${f.short}`,
];
const BEATEN_FAV_BODY: readonly Tmpl[] = [
  (f) =>
    `${f.fav?.name} went off the ${f.fav?.sp} favourite for the ${f.race.name} and finished ${ordinalWord(f.fav?.position ?? 4)} of ${f.runners}. ${f.winner}${f.priceClause} won it by ${f.margin} from ${f.second}. ${f.fav?.trainer} said the ground had gone against the horse, which is what trainers say.`,
  (f) =>
    `The market made ${f.fav?.name} a ${f.fav?.sp} chance at ${f.short} and the market was wrong: ${ordinalWord(f.fav?.position ?? 4)}, never travelling, while ${f.winner} and ${f.jockey} went about their business and won by ${f.margin}. ${f.fav?.yard} will look at the horse in the morning.`,
  (f) =>
    `A bad day for the favourite backers at ${f.short}. ${f.fav?.name}, sent off ${f.fav?.sp}, could finish only ${ordinalWord(f.fav?.position ?? 4)} in the ${f.level} over ${f.distance}; ${f.winner} beat ${f.second} by ${f.margin}, and the bookmakers went home smiling.`,
  (f) =>
    `${f.fav?.name} was ${f.fav?.sp} and looked it for most of the ${f.race.name}, then wasn't. ${ordinalWord(f.fav?.position ?? 4)} of ${f.runners} is the bare line; ${f.fav?.trainer} had no ready explanation. ${f.winner} took the race by ${f.margin}.`,
  (f) =>
    `The ${f.race.name} went to ${f.winner}${f.priceClause}, by ${f.margin} from ${f.second}, and the story in the ring was the one that didn't: ${f.fav?.name}, ${f.fav?.sp}, home ${ordinalWord(f.fav?.position ?? 4)}. Something was amiss, or the horse is not what they thought.`,
  (f) =>
    `${f.fav?.sp} is a price that says a horse should win, and ${f.fav?.name} did not. ${ordinalWord(f.fav?.position ?? 4)} at ${f.short}, behind ${f.winner} and ${f.second}, with ${f.fav?.trainer} shaking his head in the unsaddling enclosure.`,
  (f) =>
    `${f.winner} won the ${f.level} at ${f.short} by ${f.margin}, which few predicted; fewer still predicted ${f.fav?.name}, the ${f.fav?.sp} favourite, finishing ${ordinalWord(f.fav?.position ?? 4)}. The handicapper will not be asked to do anything about it.`,
  (f) =>
    `The favourite ${f.fav?.name} (${f.fav?.sp}) was beaten ${ordinalWord(f.fav?.position ?? 4)} of ${f.runners} in the ${f.race.name}, and ${f.fav?.yard} left ${f.short} a quieter yard than it arrived. ${f.winner} beat ${f.second} by ${f.margin} and took ${f.prize}.`,
];

interface LostFacts {
  short: string;
  name: string;
  races: number;
  weekday: string;
  meeting: string | null;
}
type LostTmpl = (f: LostFacts) => string;
const WATER_HEAD: readonly LostTmpl[] = [
  (f) => `${f.short} lost to the rain`,
  (f) => `Waterlogged: no racing at ${f.short}`,
  (f) => `${f.short} under water, card abandoned`,
  (f) => `The rain wins at ${f.short}`,
];
const WATER_BODY: readonly LostTmpl[] = [
  (f) =>
    `${f.name} was abandoned after a morning inspection, the course waterlogged after a night of heavy rain. The ${f.races}-race card is lost and the entry fees go back to the yards. The clerk said he had seen worse, but not recently.`,
  (f) =>
    `No racing at ${f.short} on ${f.weekday}: the stewards walked the course at eight and found standing water on the bends. ${f.races} races off${f.meeting ? `, and with them a day of the ${f.meeting}` : ""}. Fees are refunded; the horses go home unraced.`,
  (f) =>
    `The flat does not lose many days to the weather, which made the news from ${f.short} all the stranger: waterlogged, inspected, abandoned. The trainers who had travelled overnight were philosophical in the way trainers are when they cannot do anything about it.`,
  (f) =>
    `${f.short} called it off at the first inspection. The ground had taken more rain than it could drain and the ${f.races} races are not being rescheduled. Somewhere a horse that wanted it soft will be very disappointed.`,
];
const FROST_HEAD: readonly LostTmpl[] = [
  (f) => `Frost claims ${f.short}`,
  (f) => `${f.short} off: the ground is frozen`,
  (f) => `No racing at ${f.short} after a hard frost`,
  (f) => `${f.short} abandoned, frost in the ground`,
];
const FROST_BODY: readonly LostTmpl[] = [
  (f) =>
    `A hard frost overnight left the ground at ${f.short} unraceable and the ${f.races}-race card was abandoned after an inspection at first light. It is rare on the flat. The all-weather, as ever, carried on regardless.`,
  (f) =>
    `${f.name} lost its meeting to the frost. The clerk had covers down on the home straight but the bends were rock hard, and nobody was going to argue with a thermometer reading below zero. Fees go back to the yards.`,
  (f) =>
    `The season was supposed to be over before the frosts came. ${f.short} found out otherwise on ${f.weekday}: frozen at dawn, abandoned by nine, ${f.races} races lost.`,
  (f) =>
    `No racing at ${f.short}, where the ground was frozen solid at the morning inspection. The horses that had made the journey went home again; the ones that had not will be glad they stayed.`,
];

/** "second", "third", "ninth"; past twelve, "13th". */
export function ordinalWord(n: number): string {
  const words = [
    "",
    "first",
    "second",
    "third",
    "fourth",
    "fifth",
    "sixth",
    "seventh",
    "eighth",
    "ninth",
    "tenth",
    "eleventh",
    "twelfth",
  ];
  return words[n] ?? `${n}th`;
}

/** A pattern race: the day's lead when there is one. */
const PATTERN_HEAD: readonly Tmpl[] = [
  (f) => `${f.winner} lands the ${f.race.name}`,
  (f) => `${f.winner} takes ${f.short}'s ${f.level} by ${f.margin}`,
  (f) => `${f.trainer}'s ${f.winner} too good in the ${f.race.name}`,
  (f) => `${f.winner} wins the ${f.race.name} going away`,
  (f) => `${f.race.name} to ${f.winner}`,
  (f) => `${f.winner} has ${f.second} back in ${f.race.name}`,
  (f) => `No fuss from ${f.winner} in the ${f.race.name}`,
  (f) => `${f.winner} makes the ${f.race.name} look easy`,
  (f) => `${f.winner} the class act at ${f.short}`,
  (f) => `${f.jockey} steers ${f.winner} to ${f.level} glory`,
  (f) => `${f.winner} keeps ${f.yard} in the headlines`,
  (f) => `${f.winner} wins a tight one in the ${f.race.name}`,
];
const PATTERN_BODY: readonly Tmpl[] = [
  (f) =>
    `${f.winner} won the ${f.race.name} at ${f.track}${f.priceClause} by ${f.margin} from ${f.second}, ${f.jockey} in the saddle for ${f.trainer}. The ${f.level} over ${f.distance} drew ${f.runners} runners and was worth ${f.prize} to the winner. Nobody in the stands argued with the result.`,
  (f) =>
    `There was a moment, two furlongs out, when the ${f.race.name} looked open. Then ${f.winner} picked up for ${f.jockey} and that was that: ${f.margin} back to ${f.second} at the line, and ${f.prize} to ${f.yard}.`,
  (f) =>
    `${f.trainer} has not had a better afternoon this season. ${f.winner} travelled best of the ${f.runners} throughout the ${f.race.name} and beat ${f.second} by ${f.margin} with something in hand. ${f.distance} at ${f.short} suits.`,
  (f) =>
    `The ${f.level} at ${f.short} went to ${f.winner}, who made ${f.second} look ordinary over the last furlong and won by ${f.margin}. ${f.jockey} sat still for as long as he dared. ${f.prize} and a mention in the record for the winner.`,
  (f) =>
    `${f.winner} is a ${f.level} winner this evening, and a deserved one. ${f.second} chased ${f.winner} home at ${f.margin} in a ${f.race.name} that was run at a proper gallop. ${f.yard} will be making plans.`,
  (f) =>
    `Whatever ${f.trainer} has been feeding ${f.winner}, it is working. The ${f.race.name} was won by ${f.margin} over ${f.distance}, ${f.second} the only one to land a blow. ${f.jockey} said afterwards that the horse had never felt better; they always say that, but today it was true.`,
  (f) =>
    `A field of ${f.runners} for the ${f.race.name} at ${f.track}, and one of them was a class above. ${f.winner}, ridden by ${f.jockey}, beat ${f.second} by ${f.margin} and earned ${f.prize} for ${f.yard}.`,
  (f) =>
    `${f.second}'s connections will say the ground, the trip or the draw. The truth is simpler: ${f.winner} was better. The ${f.race.name} went to ${f.yard}'s runner by ${f.margin}, ${f.jockey} up.`,
  (f) =>
    `${f.winner} added the ${f.race.name} to the ${f.yard} roll of honour, beating ${f.second} by ${f.margin} over ${f.distance} at ${f.short}. The ${f.level} carried ${f.prize} to the winner. ${f.trainer} called it the plan all along.`,
  (f) =>
    `Not the most dramatic ${f.race.name} in memory, but ${f.winner} does not do drama: in front when it mattered, ${f.margin} clear of ${f.second} at the post, ${f.jockey} looking round for dangers that never came.`,
  (f) =>
    `${f.jockey} had ${f.winner} handy from the start of the ${f.race.name} and asked at the right moment. ${f.second} ran on but the gap of ${f.margin} never closed. A ${f.level} for ${f.trainer}, and ${f.prize} with it.`,
  (f) =>
    `The ${f.race.name} at ${f.track} was won by ${f.winner}. That sentence will be read out at the sales for years. ${f.second} was second, ${f.margin} away, and ${f.jockey} did not need to be hard on the winner.`,
];
const WIDE_HEAD: readonly Tmpl[] = [
  (f) => `${f.winner} wins by ${f.margin} at ${f.short}`,
  (f) => `${f.winner} runs away with it at ${f.short}`,
  (f) => `${f.margin} the margin as ${f.winner} romps home`,
  (f) => `${f.winner} leaves them standing at ${f.short}`,
  (f) => `A one-horse race: ${f.winner} by ${f.margin}`,
  (f) => `${f.winner} wide-margin winner for ${f.trainer}`,
  (f) => `${f.second} and the rest well beaten by ${f.winner}`,
  (f) => `${f.winner} wins unchallenged at ${f.short}`,
  (f) => `${f.trainer}'s ${f.winner} in a different race at ${f.short}`,
  (f) => `${f.winner} bolts up over ${f.distance}`,
  (f) => `${f.jockey} a passenger as ${f.winner} wins by ${f.margin}`,
  (f) => `${f.winner} too good by a long way`,
];
const WIDE_BODY: readonly Tmpl[] = [
  (f) =>
    `${f.winner} won the ${f.level} ${f.race.race_type} over ${f.distance} at ${f.track} by ${f.margin}, which is the sort of margin that gets a horse talked about and a handicapper reaching for a pencil. ${f.second} was second of ${f.runners}. ${f.jockey} was merely a passenger.`,
  (f) =>
    `There was no finish to speak of at ${f.short}. ${f.winner}, trained by ${f.trainer}, drew clear of ${f.second} a long way out and won by ${f.margin}. Connections will now find out what the handicapper thinks of that.`,
  (f) =>
    `${f.winner} beat ${f.runners - 1} rivals by ${f.margin} and upwards over ${f.distance}. The time was ordinary, the ground was ordinary, the horse was not. ${f.trainer} said the horse had been working like that at home, which is the kind of thing trainers say afterwards.`,
  (f) =>
    `The ${f.race.race_type} at ${f.track} will be remembered for one thing: the ${f.margin} between ${f.winner} and ${f.second} at the line. ${f.jockey} spent the last furlong looking for something to beat and found nothing.`,
  (f) =>
    `Form students will want to know what ${f.winner} beat. The answer is ${f.second} by ${f.margin} and the rest by more, in a ${f.level} contest over ${f.distance}. Whatever it was worth, it looked good.`,
  (f) =>
    `${f.trainer} does not usually win by ${f.margin}. ${f.winner} did, at ${f.short}, in a race that was over before the furlong pole. ${f.second} was best of the rest; it was not close.`,
  (f) =>
    `${f.winner} made every yard of the ${f.distance} at ${f.track} and came home ${f.margin} clear. The question of whether the field was any good will be answered next time; the margin was real either way.`,
  (f) =>
    `${f.jockey} had the easiest ride of the week on ${f.winner}, who won the ${f.level} ${f.race.race_type} at ${f.short} by ${f.margin}. ${f.second} chased in vain. ${f.yard} will be entitled to think about better things.`,
  (f) =>
    `Some wins are workmanlike. ${f.winner}'s was not: ${f.margin} clear of ${f.second} at ${f.track}, ears pricked, ${f.jockey} with a double handful. A horse to note, for the right reasons and for the handicapper's.`,
  (f) =>
    `The ${f.race.race_type} over ${f.distance} drew ${f.runners} and produced one performance of note. ${f.winner} beat ${f.second} by ${f.margin}. ${f.trainer} smiled, which is rare, and declined to name a target, which is not.`,
  (f) =>
    `${f.winner} turned a ${f.level} ${f.race.race_type} at ${f.short} into an exhibition, winning by ${f.margin} from ${f.second}. The stewards did not need to look at it. The handicapper will.`,
  (f) =>
    `By ${f.margin}. That was ${f.winner}'s winning margin at ${f.track} this afternoon, ${f.second} the nearest pursuer, ${f.jockey} never moving. The rest of the ${f.runners} were running for second a long way out.`,
];
const DEBUT_HEAD: readonly Tmpl[] = [
  (f) => `${f.winner} wins first time out at ${f.short}`,
  (f) => `Debut winner ${f.winner} catches the eye`,
  (f) => `${f.trainer}'s newcomer ${f.winner} does it first time`,
  (f) => `${f.winner} makes a winning start`,
  (f) => `First run, first win for ${f.winner}`,
  (f) => `${f.winner} the one to take out of ${f.short}`,
  (f) => `${f.winner} announces himself at ${f.short}`,
  (f) => `A debut to remember from ${f.winner}`,
  (f) => `${f.winner} green but good at ${f.short}`,
  (f) => `${f.jockey} wins on the newcomer ${f.winner}`,
  (f) => `${f.winner} wins the ${f.race.race_type} on debut`,
  (f) => `Watch ${f.winner}, says ${f.short}`,
];
const DEBUT_BODY: readonly Tmpl[] = [
  (f) =>
    `${f.winner} had never seen a racecourse before this afternoon and left ${f.short} a winner, beating ${f.second} by ${f.margin} over ${f.distance}. Two-year-olds who win first time out are not always the best of their year, but they are always the ones the paper writes about.`,
  (f) =>
    `The juvenile ${f.race.race_type} at ${f.track} went to a newcomer. ${f.winner}, trained by ${f.trainer} and ridden by ${f.jockey}, was green early and good late, getting up to beat ${f.second} by ${f.margin}. Keep the name.`,
  (f) =>
    `${f.trainer} has a nice one. ${f.winner} won on debut at ${f.short} by ${f.margin} from ${f.second}, did it without being knocked about, and will improve for the experience, as they all say. In this case it looked true.`,
  (f) =>
    `First time out, ${f.winner} beat ${f.runners - 1} others over ${f.distance} at ${f.track}. ${f.jockey} said the horse knew nothing and won anyway. That is usually the most interesting kind.`,
  (f) =>
    `A debut win for ${f.winner} at ${f.short}, by ${f.margin} from ${f.second}, in the ${f.race.race_type}. The yard had been quiet about this one; yards usually are about the good ones.`,
  (f) =>
    `${f.winner} is the newcomer to note from ${f.track}: a ${f.margin} win over ${f.distance} at the first attempt, ${f.jockey} barely moving. ${f.trainer} will find a better race now.`,
  (f) =>
    `Not many two-year-olds win on debut at ${f.short} and fewer do it like ${f.winner}, who travelled sweetly and beat ${f.second} by ${f.margin}. Expect a sharp rise in the price of any relations.`,
  (f) =>
    `The ${f.race.race_type} at ${f.track} introduced ${f.winner}, who won by ${f.margin} from ${f.second} on his first start for ${f.trainer}. The second has form in the book; the winner now has the better of it.`,
  (f) =>
    `${f.winner} won the juvenile ${f.race.race_type} at ${f.short} on debut. Green at the start, straight at the finish, ${f.margin} clear at the line. ${f.jockey} looked pleased, which he does not often.`,
  (f) =>
    `${f.trainer} unveiled ${f.winner} at ${f.track} and the horse unveiled itself: ${f.margin} too good for ${f.second} over ${f.distance}. First-time winners are a dime a dozen in May and worth a look in September; this one was worth a look.`,
  (f) =>
    `From the stalls to the line ${f.winner} looked like a horse that had done it before. He had not. A debut win by ${f.margin} at ${f.short} for ${f.trainer} and ${f.jockey}, ${f.second} the runner-up.`,
  (f) =>
    `${f.winner} ran green, hung a little and still won by ${f.margin} at ${f.track}. ${f.trainer} said there was plenty to work on. Rivals will hope there is not.`,
];

/** Our yard, when it has earned a line. */
const OUR_CAREER_HEAD: readonly Tmpl[] = [
  (f) => `${f.yard}'s big day: ${f.winner} wins the ${f.race.name}`,
  (f) => `${f.winner} gives ${f.trainer} the day of a career`,
  (f) => `The small yard and the big race: ${f.winner} at ${f.short}`,
  (f) => `${f.winner} puts ${f.yard} on the map`,
  (f) => `${f.trainer} will remember ${f.short} for a long time`,
  (f) => `${f.winner} and ${f.yard}: a story worth telling`,
];
const OUR_CAREER_BODY: readonly Tmpl[] = [
  (f) =>
    `${f.yard} is not a name that often appears on this page. It does today. ${f.winner} won the ${f.race.name} at ${f.track} by ${f.margin} from ${f.second}, ${f.jockey} riding, and ${f.trainer} stood in the winner's enclosure looking like someone who had not expected to be there. "${quote(f)}," the trainer said.`,
  (f) =>
    `Every season produces one of these and they never get old. ${f.winner}, from ${f.yard}, beat ${f.second} by ${f.margin} in the ${f.race.name} over ${f.distance}. The prize was ${f.prize}, which will matter to a yard of that size; the result will matter more. ${f.trainer}: "${quote(f)}"`,
  (f) =>
    `${f.trainer} has been sending out winners at the smaller tracks without anyone paying much attention. Attention was paid at ${f.short}. ${f.winner} won the ${f.race.name} by ${f.margin}, ${f.second} second, and the yard's name was read out in company it has not kept before. "${quote(f)}," said the trainer, and meant it.`,
  (f) =>
    `The ${f.race.name} does not usually go to yards like ${f.yard}. ${f.winner} did not read the script: in front when it counted, ${f.margin} clear of ${f.second} at the line, ${f.jockey} punching the air. ${f.trainer} said, "${quote(f)}"`,
  (f) =>
    `${f.winner} won the ${f.race.name} for ${f.yard} by ${f.margin}. That is the news. The rest is colour: a trainer who had to be told twice where the winner's enclosure was, a jockey who said it was the best horse he had sat on this year, and a crowd that enjoyed every second. "${quote(f)}," said ${f.trainer}.`,
  (f) =>
    `There was a bigger yard's horse favourite for the ${f.race.name}. ${f.second}, as it turned out, finished ${f.margin} behind ${f.yard}'s ${f.winner}, whose trainer ${f.trainer} has had the kind of day most trainers only talk about. "${quote(f)}"`,
];
const OUR_BIG_HEAD: readonly Tmpl[] = [
  (f) => `${f.winner} gives ${f.yard} a day to remember`,
  (f) => `${f.trainer}'s ${f.winner} wins well at ${f.short}`,
  (f) => `${f.winner} steps up for ${f.yard}`,
  (f) => `Good day at ${f.short} for ${f.trainer}`,
  (f) => `${f.winner} the best result yet for ${f.yard}`,
  (f) => `${f.winner} earns ${f.yard} a line in the paper`,
];
const OUR_BIG_BODY: readonly Tmpl[] = [
  (f) =>
    `${f.winner} won at ${f.track} for ${f.yard}, beating ${f.second} by ${f.margin} over ${f.distance}. ${f.prize} to the winner and a good deal of noise from a small corner of the stands. ${f.trainer} will be entitled to a quiet drink.`,
  (f) =>
    `A nice one for ${f.trainer}: ${f.winner} beat ${f.second} by ${f.margin} at ${f.short}, ridden by ${f.jockey}, in a race that carried ${f.prize} to the winner. The yard has had better-bred horses; it has not had many better days.`,
  (f) =>
    `${f.yard}'s ${f.winner} was the one they went home talking about at ${f.short}. ${f.margin} too good for ${f.second} over ${f.distance}, and the sort of win that makes an owner ring the trainer rather than the other way round.`,
  (f) =>
    `${f.winner} won the ${f.race.race_type} at ${f.track} by ${f.margin} from ${f.second}. For a yard the size of ${f.yard}, ${f.prize} is a serious afternoon's work. ${f.trainer} said the horse had been crying out for the trip.`,
  (f) =>
    `${f.trainer} does not get many of these, which is why the trainer enjoyed it. ${f.winner} beat ${f.second} by ${f.margin} at ${f.short}, ${f.jockey} up, and ${f.yard} is on the scoresheet in a race that mattered.`,
  (f) =>
    `Our man at ${f.short} reports ${f.yard}'s ${f.winner} winning by ${f.margin} from ${f.second} and a trainer, ${f.trainer}, who looked genuinely surprised to be interviewed. The horse deserved the attention.`,
];
const OUR_FIRST: readonly Tmpl[] = [
  (f) =>
    `A first winner for ${f.trainer}'s ${f.yard}: ${f.winner}, by ${f.margin} at ${f.short}. There will be others; there is never another first.`,
  (f) =>
    `${f.yard} is off the mark. ${f.winner} won at ${f.track} by ${f.margin} from ${f.second}, the first winner sent out by ${f.trainer}. The yard was small enough to fit in the winner's enclosure, and did.`,
  (f) =>
    `First blood to ${f.yard}: ${f.winner} beat ${f.second} by ${f.margin} over ${f.distance} at ${f.short}. ${f.trainer} kept the plate.`,
  (f) =>
    `${f.trainer} has a winner. ${f.winner}, at ${f.short}, by ${f.margin}. We note it here because the trainer will not forget it and nor, in a few years, will we.`,
  (f) =>
    `${f.winner} gave ${f.yard} its first winner at ${f.track}, ${f.jockey} riding. The margin was ${f.margin}; the champagne, we are told, was cheap and quick.`,
  (f) =>
    `The first winner for ${f.yard} came at ${f.short}: ${f.winner}, over ${f.distance}, by ${f.margin}. Every big yard started with one of these.`,
];
const QUOTES: readonly Tmpl[] = [
  (f) =>
    `I've dreamed about this and it was better than the dream. ${f.winner} is the best horse I've had anything to do with`,
  () => "I'm not sure it's sunk in. Ask me tomorrow and I'll still be saying that",
  (f) =>
    `${f.jockey} said he'd never sat on a better one and I'm not going to argue with him today`,
  () => "We're a small yard. Days like this are why you get up in the dark",
  (f) => `I thought ${f.winner} would run well. I didn't dare think ${f.winner} would do that`,
  () =>
    "I'd like to thank the lads at home. They'll be unbearable for a week and they've earned it",
];
function quote(f: ResultFacts): string {
  const rng = createRng(`${f.race.id}/quote/${f.winnerId}`);
  return pick(rng, QUOTES)(f);
}

/** The day's pieces, lead first. Two to four on an ordinary day, up to six on a Group 1 day. */
export function paperPieces(world: World, date: IsoDate): PaperPiece[] {
  const day = dayOf(world, date);
  const byRace = new Map<string, Run[]>();
  for (const r of world.runs) {
    if (r.date !== date) continue;
    byRace.set(r.race_id, [...(byRace.get(r.race_id) ?? []), r]);
  }
  // Meetings lost today (DESIGN.md §4): a line each, and a paper even when nothing ran.
  const lost = world.fixtures.filter((f) => f.date === date && f.abandoned);
  // Horses of note retired today (DESIGN.md §11 "Retirement"): the paper writes them up.
  const retiring = retirementPieces(world, date);
  // The turf season's end (DESIGN.md §14): the trainers' table, the day of our review.
  retiring.push(...seasonEndPieces(world, date));
  // The jockeys' title race, when it is close (DESIGN.md §9 "The jockeys"; 5 Dec 2026).
  retiring.push(...titleRacePieces(world, date));
  if (byRace.size === 0 && lost.length === 0 && retiring.length === 0) return [];
  const rng = createRng(`${world.seed}/paper:${date}`);
  const candidates: PaperPiece[] = [];
  const firstRunToday = (horseId: string) =>
    !world.runs.some((r) => r.horse_id === horseId && r.date < date);
  let bigDay = false;

  for (const [raceId, runs] of byRace) {
    const f = facts(day, raceId, runs);
    if (!f) continue;
    const dateline = `${f.short}, ${day.weekday}`;
    const prng = rng.fork(raceId);
    const ourRun = f.runs.find((r) => r.stable_id === world.player_stable_id);
    const moment = ourRun?.moment;

    // Our yard, when earned: a career day or a big day as a winner is a feature; a first
    // winner a line. Never a daily item about the routine.
    if (f.ours && moment && (moment.tier === "career_day" || moment.tier === "big_day")) {
      const career = moment.tier === "career_day";
      candidates.push({
        id: `${raceId}/ours`,
        kind: career ? "our_career_day" : "our_big_day",
        kicker: `${f.level} · ${f.short}`,
        headline: pick(prng.fork("h"), career ? OUR_CAREER_HEAD : OUR_BIG_HEAD)(f),
        dateline,
        body: pick(prng.fork("b"), career ? OUR_CAREER_BODY : OUR_BIG_BODY)(f),
        horse_id: f.winnerId,
        race_id: raceId,
        stable_id: ourRun?.stable_id ?? null,
        weight: (career ? 12 : 7) + (f.race.pattern_level ? 3 : 0),
        ours: true,
      });
      if (career) bigDay = true;
      continue;
    }
    if (f.ours && moment?.reasons.includes("first_winner")) {
      candidates.push({
        id: `${raceId}/first`,
        kind: "our_first_winner",
        kicker: `First winner · ${f.short}`,
        headline: `${f.yard} off the mark with ${f.winner}`,
        dateline,
        body: pick(prng.fork("b"), OUR_FIRST)(f),
        horse_id: f.winnerId,
        race_id: raceId,
        stable_id: ourRun?.stable_id ?? null,
        weight: 4,
        ours: true,
      });
      continue;
    }

    if (
      f.fav &&
      ((f.fav.decimal <= PAPER_RULES.beatenFavouriteDecimal && f.fav.position > 3) ||
        (f.fav.decimal < 2 && f.fav.position > 2))
    ) {
      candidates.push({
        id: `${raceId}/fav`,
        kind: "beaten_favourite",
        kicker: `Beaten favourite · ${f.short}`,
        headline: pick(prng.fork("fh"), BEATEN_FAV_HEAD)(f),
        dateline,
        body: pick(prng.fork("fb"), BEATEN_FAV_BODY)(f),
        horse_id: f.fav.id,
        race_id: raceId,
        stable_id: f.runs.find((r) => r.horse_id === f.fav?.id)?.stable_id ?? null,
        // Just under the race's own piece in a pattern race, so the result still leads.
        weight: Math.min(
          f.race.pattern_level ? PAPER_RULES.patternWeight[f.race.pattern_level] - 0.1 : 4.8,
          2.5 +
            (PAPER_RULES.classWeight[f.race.class] ?? 0.5) +
            (f.race.pattern_level ? 3 : 0) +
            (f.fav.decimal < 2 ? 1 : 0) +
            Math.min(1.5, (f.fav.position - 3) / 4),
        ),
        ours: f.runs.find((r) => r.horse_id === f.fav?.id)?.stable_id === world.player_stable_id,
      });
    }
    // A shock in an ordinary race is its own piece; in a pattern race the race is the story and
    // the pattern writer quotes the price.
    const winnerSp = f.runs[0]?.sp;
    if (!f.race.pattern_level && winnerSp !== undefined && winnerSp >= PAPER_RULES.shockDecimal) {
      candidates.push({
        id: `${raceId}/shock`,
        kind: "shock_result",
        kicker: `${f.sp} winner · ${f.short}`,
        headline: pick(prng.fork("sh"), SHOCK_HEAD)(f),
        dateline,
        body: pick(prng.fork("sb"), SHOCK_BODY)(f),
        horse_id: f.winnerId,
        race_id: raceId,
        stable_id: f.runs[0]?.stable_id ?? null,
        // A long-priced winner is the day's story short of a pattern race: above a wide margin or
        // a debut, below a Listed result (5).
        weight: Math.min(
          4.8,
          2 + (PAPER_RULES.classWeight[f.race.class] ?? 0.5) + Math.min(2, winnerSp / 20),
        ),
        ours: f.ours,
      });
      continue;
    }
    if (f.race.pattern_level) {
      if (f.race.pattern_level === "group1") bigDay = true;
      candidates.push({
        id: `${raceId}/pattern`,
        kind: "pattern_result",
        kicker: `${f.level} · ${f.short}`,
        headline: pick(prng.fork("h"), PATTERN_HEAD)(f),
        dateline,
        body:
          pick(prng.fork("b"), PATTERN_BODY)(f) +
          (isFollowed(world, f.winnerId) ? ` ${f.winner} is on your list.` : ""),
        horse_id: f.winnerId,
        race_id: raceId,
        stable_id: f.runs[0]?.stable_id ?? null,
        weight: PAPER_RULES.patternWeight[f.race.pattern_level] + f.race.prize_fund / 200_000,
        ours: f.ours,
      });
      continue;
    }
    if (f.marginLengths >= PAPER_RULES.wideMarginLengths) {
      candidates.push({
        id: `${raceId}/wide`,
        kind: "wide_margin",
        kicker: `${f.short} · ${f.distance}`,
        headline: pick(prng.fork("h"), WIDE_HEAD)(f),
        dateline,
        body: pick(prng.fork("b"), WIDE_BODY)(f),
        horse_id: f.winnerId,
        race_id: raceId,
        stable_id: f.runs[0]?.stable_id ?? null,
        weight:
          1 + (PAPER_RULES.classWeight[f.race.class] ?? 0.5) + Math.min(1.5, f.marginLengths / 6),
        ours: f.ours,
      });
      continue;
    }
    if (f.race.conditions.age === "2yo" && firstRunToday(f.winnerId)) {
      candidates.push({
        id: `${raceId}/debut`,
        kind: "debut_winner",
        kicker: `Juvenile · ${f.short}`,
        headline: pick(prng.fork("h"), DEBUT_HEAD)(f),
        dateline,
        body: pick(prng.fork("b"), DEBUT_BODY)(f),
        horse_id: f.winnerId,
        race_id: raceId,
        stable_id: f.runs[0]?.stable_id ?? null,
        weight: 1.5 + (PAPER_RULES.classWeight[f.race.class] ?? 0.5) + (f.race.class <= 4 ? 1 : 0),
        ours: f.ours,
      });
    }
  }

  // One beaten favourite a day, the one that hurt most; the market lets backers down daily.
  const favPieces = candidates.filter((c) => c.kind === "beaten_favourite");
  if (favPieces.length > 1) {
    const keep = [...favPieces].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))[0];
    for (const c of favPieces) if (c !== keep) candidates.splice(candidates.indexOf(c), 1);
  }
  for (const f of lost) {
    const track = world.tracks.find((t) => t.id === f.track_id);
    const name = track?.name ?? "the course";
    const short = name.replace(/ \(.*\)$/, "").replace(/ Park$/, "");
    const courses = track
      ? [...new Set(world.races.filter((r) => r.fixture_id === f.id).map((r) => r.course_id))]
          .map((id) => track.courses.find((c) => c.id === id))
          .filter((c): c is NonNullable<typeof c> => c !== undefined)
      : [];
    const reason = abandonReason(f, courses) ?? "waterlogged";
    const races = world.races.filter((r) => r.fixture_id === f.id).length;
    const arng = rng.fork(`lost:${f.id}`);
    const facts = { short, name, races, weekday: day.weekday, meeting: f.meeting_name ?? null };
    candidates.push({
      id: `${f.id}/abandoned`,
      kind: "abandoned",
      kicker: `Abandoned · ${short}`,
      headline: pick(arng.fork("h"), reason === "frost" ? FROST_HEAD : WATER_HEAD)(facts),
      dateline: `${short}, ${day.weekday}`,
      body: pick(arng.fork("b"), reason === "frost" ? FROST_BODY : WATER_BODY)(facts),
      horse_id: null,
      race_id: world.races.find((r) => r.fixture_id === f.id)?.id ?? null,
      stable_id: null,
      weight: 2.5 + (f.meeting_name ? 3 : 0),
      ours: false,
    });
  }
  candidates.push(...retiring);
  candidates.push(...extraPieces(day, rng.fork("extra"), byRace));
  const previews = previewPieces(world, date);
  candidates.push(...previews);

  // Rank and cut: a feature about ourselves leads when it has earned it; the rest by weight.
  candidates.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  const max = bigDay ? PAPER_RULES.piecesPerDay.bigDay : PAPER_RULES.piecesPerDay.max;
  const chosen = candidates.slice(0, max);
  // A meeting's preview prints once a week and is never cut for space.
  for (const pv of previews) if (!chosen.some((c) => c.id === pv.id)) chosen.push(pv);
  // At least two when the day had racing at all: fill from the best remaining results.
  if (chosen.length < PAPER_RULES.piecesPerDay.min) {
    const used = new Set(chosen.map((c) => c.race_id));
    const fillers = [...byRace.entries()]
      .filter(([raceId]) => !used.has(raceId))
      .map(([raceId, runs]) => ({ raceId, runs, f: facts(day, raceId, runs) }))
      .filter((x): x is { raceId: string; runs: Run[]; f: ResultFacts } => x.f !== null)
      .sort(
        (a, b) => b.f.race.prize_fund - a.f.race.prize_fund || a.raceId.localeCompare(b.raceId),
      );
    for (const x of fillers) {
      if (chosen.length >= PAPER_RULES.piecesPerDay.min) break;
      const prng = rng.fork(x.raceId);
      chosen.push({
        id: `${x.raceId}/result`,
        kind: "wide_margin",
        kicker: `${x.f.level} · ${x.f.short}`,
        headline: pick(prng.fork("h"), WIDE_HEAD.slice(0, 2))(x.f),
        dateline: `${x.f.short}, ${day.weekday}`,
        body: pick(prng.fork("b"), [
          PATTERN_BODY[0] as Tmpl,
          PATTERN_BODY[6] as Tmpl,
          PATTERN_BODY[10] as Tmpl,
        ])(x.f),
        horse_id: x.f.winnerId,
        race_id: x.raceId,
        stable_id: x.f.runs[0]?.stable_id ?? null,
        weight: 1,
        ours: x.f.ours,
      });
    }
  }
  return chosen;
}

/**
 * The further sources (DESIGN.md §12; built 4 Dec 2026): a fast time against the standard,
 * the yards in and out of form on a Monday, the handicapper's biggest rises on his Tuesday,
 * a big private sale, and a long losing run of ours, noted drily once at each fifteen.
 */
export const PAPER_EXTRA = {
  /** A winner's time this share under the standard for the trip and ground is a fast time. */
  fastTimeShare: 0.02,
  /** A sale at or above this is news on the day. */
  /** A private sale at or above this is news on the day (on real prices since 4 Dec 2026). */
  bigSale: 100_000,
  /** The yards' form is reckoned over this many days, and needs this many runs. */
  formDays: 14,
  formMinRuns: 6,
  /** The handicapper's rises worth a line, and how many. */
  riseAtLeast: 4,
  risesShown: 3,
  /** A losing run of ours is noted at each multiple of this. */
  losingRunEvery: 15,
} as const;

function extraPieces(day: Day, rng: Rng, byRace: Map<string, Run[]>): PaperPiece[] {
  const { world, date } = day;
  const out: PaperPiece[] = [];
  const weekday = isoWeekday(date);
  const logs = new Map(world.race_logs.map((r) => [r.id, r.log]));

  // A fast time: the winner's time against the standard for the trip, ground and surface.
  for (const [raceId, runs] of byRace) {
    const f = facts(day, raceId, runs);
    const log = logs.get(raceId);
    if (!f || !log) continue;
    const first = f.runs[0];
    if (!first) continue;
    const par = f.race.distance_f / parSpeed(f.race.distance_f, first.going, first.surface);
    const under = par - log.result.time_s;
    if (under >= par * PAPER_EXTRA.fastTimeShare) {
      const secs = under.toFixed(1);
      const prng = rng.fork(`time:${raceId}`);
      out.push({
        id: `${raceId}/time`,
        kind: "fast_time",
        kicker: `The clock · ${f.short}`,
        headline: pick(prng.fork("h"), [
          `${f.winner} stops the clock at ${f.short}`,
          `Fast time from ${f.winner}`,
          `${f.winner} ${secs}s under standard`,
          `The clock says ${f.winner} is good`,
          `${f.winner} quick in every sense`,
          `Time to take notice of ${f.winner}`,
          `${f.winner} sets the watches going`,
          `A time to remember from ${f.winner}`,
        ]),
        dateline: `${f.short}, ${day.weekday}`,
        body: pick<Tmpl>(prng.fork("b"), [
          (x) =>
            `${x.winner} won over ${x.distance} at ${x.track} in a time ${secs} seconds under the standard for the trip and the ground, which is the kind of number that makes the clock-watchers put down their sandwiches. ${x.second} was ${x.margin} back and ran a fast time too; the winner ran a faster one.`,
          (x) =>
            `Forget the margin: the time is the story. ${x.winner} covered ${x.distance} at ${x.short} ${secs} seconds inside standard, ${x.jockey} up, and the form of the race will look better every week.`,
          (x) =>
            `The ${x.race.race_type} at ${x.track} was run in ${secs} seconds under standard and ${x.winner} ran it. ${x.trainer} said the horse had been working well. The clock said more.`,
          (x) =>
            `${x.winner}'s win at ${x.short} would have been ordinary at the margin, ${x.margin}, and was anything but on the clock: ${secs} seconds under standard over ${x.distance}. Whoever finished behind ran well too, and lost.`,
          (x) =>
            `Those who judge a race by its time had a good afternoon at ${x.track}: ${x.winner} beat the standard for ${x.distance} by ${secs} seconds. ${x.yard} will be wondering how good this one is. So are we.`,
          (x) =>
            `A quick race and a quick horse. ${x.winner}, ${secs} seconds inside standard at ${x.short}, ${x.second} chasing in vain. Keep the result; it will be quoted.`,
          (x) =>
            `The stopwatch does not care who you are, which is why ${x.winner}'s time at ${x.track}, ${secs} seconds under the standard, matters more than the ${x.margin} between first and second.`,
          (x) =>
            `${x.trainer}'s ${x.winner} ran the fastest time of the day at ${x.short} and one of the fastest of the week anywhere: ${secs} seconds under standard over ${x.distance}. The handicapper reads the clock too.`,
        ])(f),
        horse_id: f.winnerId,
        race_id: raceId,
        stable_id: first.stable_id,
        weight: 3 + Math.min(3, under),
        ours: f.ours,
      });
    }
  }

  // Monday: the yards in form and out of it, from the fortnight against the season.
  if (weekday === 1) {
    const since = addDays(date, -PAPER_EXTRA.formDays);
    const rows = new Map<string, { runs: number; wins: number; sRuns: number; sWins: number }>();
    for (const r of world.runs) {
      if (r.date > date) continue;
      const row = rows.get(r.stable_id) ?? { runs: 0, wins: 0, sRuns: 0, sWins: 0 };
      row.sRuns++;
      if (r.position === 1) row.sWins++;
      if (r.date > since) {
        row.runs++;
        if (r.position === 1) row.wins++;
      }
      rows.set(r.stable_id, row);
    }
    const scored = [...rows.entries()]
      .filter(([, r]) => r.runs >= PAPER_EXTRA.formMinRuns)
      .map(([id, r]) => ({ id, r, rate: r.wins / r.runs, season: r.sWins / Math.max(1, r.sRuns) }));
    const hot = [...scored].sort((a, b) => b.rate - a.rate || b.r.wins - a.r.wins)[0];
    const cold = [...scored].sort((a, b) => a.rate - b.rate || b.r.runs - a.r.runs)[0];
    if (hot && cold && hot.id !== cold.id && hot.r.wins >= 3) {
      const yard = (id: string) => day.yardName.get(id) ?? "a yard";
      const trainer = (id: string) => day.trainerName.get(id) ?? yard(id);
      const prng = rng.fork("form");
      const h = {
        yard: yard(hot.id),
        trainer: trainer(hot.id),
        wins: hot.r.wins,
        runs: hot.r.runs,
      };
      const c = {
        yard: yard(cold.id),
        trainer: trainer(cold.id),
        wins: cold.r.wins,
        runs: cold.r.runs,
      };
      out.push({
        id: `${date}/form`,
        kind: "yards_in_form",
        kicker: "In form · the fortnight",
        headline: pick(prng.fork("h"), [
          `${h.yard} the yard to follow`,
          `${h.trainer} hot, ${c.trainer} not`,
          `Form: ${h.yard} ${h.wins} from ${h.runs}`,
          `${h.yard} on a roll`,
          `Who's hot: ${h.yard}`,
          `${h.trainer} can do no wrong this fortnight`,
          `The fortnight's form book`,
          `${h.yard} flying, ${c.yard} grounded`,
        ]),
        dateline: `Newmarket, ${day.weekday}`,
        body: pick(prng.fork("b"), [
          `${h.yard} has sent out ${h.wins} winners from ${h.runs} runners in the last fortnight, a strike rate well above the yard's season. At the other end ${c.yard} has had ${c.runs} runners for ${c.wins === 0 ? "no winners" : `${c.wins} winner${c.wins === 1 ? "" : "s"}`}; ${c.trainer} will say the horses are coming to themselves, and may be right.`,
          `The fortnight belongs to ${h.trainer}: ${h.wins} from ${h.runs}. Backers have noticed and the prices have shortened accordingly. ${c.yard}, ${c.wins} from ${c.runs}, is the yard to leave alone until something changes; something usually does.`,
          `Form in a yard is the most useful thing the paper prints and the least read. For the record: ${h.yard} ${h.wins} winners from ${h.runs} this fortnight, ${c.yard} ${c.wins} from ${c.runs}. Draw your own conclusions; the bookmakers have drawn theirs.`,
          `${h.trainer}'s string is in form, ${h.wins} winners from ${h.runs} runners since this time a fortnight ago, and the yard's own season rate is nowhere near that. ${c.trainer}, with ${c.wins} from ${c.runs}, will be checking the gallops, the feed and the staff, in that order.`,
          `If you want a trainer to follow this week, the numbers point at ${h.yard}: ${h.wins} from ${h.runs}. If you want one to avoid, they point at ${c.yard}: ${c.wins} from ${c.runs}. Numbers are not everything, but they are not nothing.`,
          `${h.yard}, ${h.wins} winners from ${h.runs} in a fortnight, is the hottest yard in the country and ${h.trainer} knows it, though the trainer would not say so. ${c.yard} is the coldest, ${c.wins} from ${c.runs}, and ${c.trainer} would rather we did not say so either.`,
          `The in-form yard: ${h.yard}, ${h.wins} from ${h.runs}. The out-of-form yard: ${c.yard}, ${c.wins} from ${c.runs}. Both will be something else by the end of the month. That is what a fortnight is for.`,
          `Hot and cold this Monday. ${h.trainer} has had ${h.wins} winners from ${h.runs} runners; ${c.trainer} has had ${c.wins} from ${c.runs}. The gap says more about horses than about trainers, which is true of most gaps in this game.`,
        ]),
        horse_id: null,
        race_id: null,
        stable_id: hot.id,
        weight: 2.5,
        ours: hot.id === world.player_stable_id || cold.id === world.player_stable_id,
      });
    }
  }

  // Tuesday: the handicapper's biggest rises of his week.
  if (weekday === 2) {
    const rises: { name: string; id: string; from: number; to: number }[] = [];
    for (const h of world.horses) {
      for (const m of h.state.handicap_marks) {
        for (const c of m.history ?? []) {
          if (c.date !== date || c.from === null) continue;
          if (c.to - c.from >= PAPER_EXTRA.riseAtLeast)
            rises.push({ name: h.name, id: h.id, from: c.from, to: c.to });
        }
      }
    }
    rises.sort((a, b) => b.to - b.from - (a.to - a.from) || a.name.localeCompare(b.name));
    const top = rises.slice(0, PAPER_EXTRA.risesShown);
    const lead = top[0];
    if (lead) {
      const prng = rng.fork("rises");
      const list = top.map((r) => `${r.name} (${r.from} to ${r.to})`).join(", ");
      out.push({
        id: `${date}/rises`,
        kind: "handicapper_rises",
        kicker: "The handicapper · Tuesday",
        headline: pick(prng.fork("h"), [
          `${lead.name} up ${lead.to - lead.from} as the handicapper has his say`,
          `The handicapper's week: ${lead.name} leads the rises`,
          `${lead.name} to ${lead.to}: the marks move`,
          `Up they go: ${lead.name} and friends`,
          `${lead.to - lead.from} for ${lead.name} in the new marks`,
          `Tuesday's reckoning: ${lead.name} pays for winning`,
          `The pencil comes out for ${lead.name}`,
          `New marks, old arguments`,
        ]),
        dateline: `Newmarket, ${day.weekday}`,
        body: pick(prng.fork("b"), [
          `The handicapper's weekly reassessment put ${lead.name} up ${lead.to - lead.from} to ${lead.to}, the biggest rise of the week. Also up: ${list}. Connections will say it is harsh; connections are paid to.`,
          `Biggest rises this week: ${list}. ${lead.name}'s ${lead.to - lead.from} is the one that will be talked about, and the trainer's face when told was a study.`,
          `The marks are out. ${lead.name} goes to ${lead.to}, ${lead.to - lead.from} higher, for winning the way it did, and the rest of the week's climbers are ${list}. A good week to be a horse that finished second.`,
          `${lead.name} is ${lead.to - lead.from} worse off in the handicap this morning, rated ${lead.to}, and will be entered accordingly, which is to say somewhere else. The other rises of note: ${list}.`,
          `Tuesday is the handicapper's day and he used it: ${list}. ${lead.name} takes the week's biggest hit and, on the evidence, deserved it.`,
          `Up ${lead.to - lead.from}: ${lead.name}, now ${lead.to}. The rest of the week's rises, for those who like to know where the handicapper has been: ${list}.`,
          `The new marks reward the week's winners in the usual way: ${list}. Whether ${lead.name} can win off ${lead.to} is now the question, and the answer is usually once.`,
          `${lead.name} was ${lead.from} on Monday and is ${lead.to} today. The handicapper's reasons are the horse's own fault. Others moved too: ${list}.`,
        ]),
        horse_id: lead.id,
        race_id: null,
        stable_id: null,
        weight: 2 + Math.min(2, (lead.to - lead.from) / 4),
        ours: false,
      });
    }
  }

  // A big private sale on the day it happened.
  for (const h of world.horses) {
    const sale = h.state.last_sale;
    if (!sale || sale.date !== date || sale.kind !== "private" || sale.price < PAPER_EXTRA.bigSale)
      continue;
    const from = sale.from_stable_id
      ? (day.yardName.get(sale.from_stable_id) ?? "a yard")
      : "a yard";
    const to = day.yardName.get(sale.to_stable_id) ?? "a yard";
    const toTrainer = day.trainerName.get(sale.to_stable_id) ?? to;
    const price = pounds(sale.price);
    const prng = rng.fork(`sale:${h.id}`);
    out.push({
      id: `${h.id}/sale`,
      kind: "big_sale",
      kicker: "Sales · private",
      headline: pick(prng.fork("h"), [
        `${h.name} sold for ${price}`,
        `${toTrainer} pays ${price} for ${h.name}`,
        `${h.name} moves to ${to} in a ${price} deal`,
        `${price} changes hands for ${h.name}`,
        `${h.name} the week's big private sale`,
        `${from} cashes in ${h.name}`,
        `A ${price} horse: ${h.name}`,
        `${h.name} bought by ${to}`,
      ]),
      dateline: `Newmarket, ${day.weekday}`,
      body: pick(prng.fork("b"), [
        `${h.name} has left ${from} for ${to} in a private deal said to be worth ${price}. ${toTrainer} said the horse had been on the yard's list for a while; the selling yard said nothing, which is what selling yards say.`,
        `A private sale worth noting: ${h.name}, from ${from} to ${to}, for ${price}. Horses do not often change hands for that outside the ring. Someone knows something, or thinks they do.`,
        `${to} has bought ${h.name} from ${from} for ${price}. ${toTrainer} will have a plan; whether it is a good one we shall find out at the entries stage.`,
        `${price} is the figure being quoted for ${h.name}, who moves from ${from} to ${toTrainer}'s yard this week. The vendor is understood to be content. The vendor usually is, at that money.`,
        `The private market moved: ${h.name} to ${to} for ${price}. ${from} loses a horse and gains a cheque; which was the better end of the deal will take a season to tell.`,
        `${toTrainer} has not been shy this week, paying ${price} for ${h.name} from ${from}. The new yard says the horse will not be rushed. New yards always say that.`,
        `${h.name} is a ${to} horse now, ${price} having passed to ${from}. Private sales do not carry a hammer price, but this one carried a story; we will tell it when the horse runs.`,
        `Deal of the week off the course: ${h.name}, ${from} to ${to}, ${price}. Expect the horse out within the month and the vendor to be asked about it for longer.`,
      ]),
      horse_id: h.id,
      race_id: null,
      stable_id: sale.to_stable_id,
      // A sale our yard made or took is our news, and ranks with it (4 Dec 2026).
      weight:
        2 +
        Math.min(3, sale.price / 50_000) +
        (sale.to_stable_id === day.world.player_stable_id ||
        sale.from_stable_id === day.world.player_stable_id
          ? 2
          : 0),
      ours:
        sale.to_stable_id === world.player_stable_id ||
        sale.from_stable_id === world.player_stable_id,
    });
  }

  // A long losing run of ours, noted drily at each fifteen.
  const playerId = world.player_stable_id;
  if (playerId !== null) {
    const ours = world.runs
      .filter((r) => r.stable_id === playerId && r.date <= date)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const ranToday = ours.some((r) => r.date === date);
    let streak = 0;
    for (let i = ours.length - 1; i >= 0; i--) {
      if (ours[i]?.position === 1) break;
      streak++;
    }
    if (ranToday && streak > 0 && streak % PAPER_EXTRA.losingRunEvery === 0) {
      const yard = day.yardName.get(playerId) ?? "the yard";
      const trainer = day.trainerName.get(playerId) ?? yard;
      const prng = rng.fork("losing");
      out.push({
        id: `${date}/losing`,
        kind: "our_losing_run",
        kicker: "In brief",
        headline: pick(prng.fork("h"), [
          `${yard}: ${streak} without a winner`,
          `Still waiting at ${yard}`,
          `${trainer}'s drought reaches ${streak}`,
          `No change at ${yard}`,
        ]),
        dateline: `Newmarket, ${day.weekday}`,
        body: pick(prng.fork("b"), [
          `${yard} has now sent out ${streak} runners since its last winner. ${trainer} is not the first trainer to go through one of these and will not be the last; the paper merely counts.`,
          `${streak} runners, no winners, for ${yard}. The horses are sound, we are told. That is something.`,
          `A dry line for ${trainer}: ${streak} without a win. It will end; they all do. We shall note when.`,
          `For those keeping score at ${yard}, the score is ${streak} and nil. The trainer declined to comment, which was wise.`,
        ]),
        horse_id: null,
        race_id: null,
        stable_id: playerId,
        weight: 1.5,
        ours: true,
      });
    }
  }
  return out;
}

/**
 * A horse of note retired today (DESIGN.md §11 "Retirement"; 5 Dec 2026): a Group winner or
 * one rated 100 or more, and any of ours, gets a piece; to stud and the paddocks above all.
 */
function retirementPieces(world: World, date: IsoDate): PaperPiece[] {
  const out: PaperPiece[] = [];
  const stables = new Map(world.stables.map((s) => [s.id, s.name]));
  for (const h of world.horses) {
    const r = h.retirement;
    if (!r || r.date !== date) continue;
    const ours = r.from_stable !== null && r.from_stable === world.player_stable_id;
    if (!ofNote(h) && !ours) continue;
    const yard = r.from_stable ? (stables.get(r.from_stable) ?? "his yard") : "his yard";
    const she = h.sex === "filly" || h.sex === "mare";
    const record = careerLine(world, h);
    const headline =
      r.destination === "stud"
        ? `${h.name} retires to stud`
        : r.destination === "paddocks"
          ? `${h.name} heads for the paddocks`
          : r.reason === "injury"
            ? `Injury ends ${h.name}'s career`
            : `${h.name} bows out`;
    const body =
      r.destination === "stud"
        ? `${h.name} has run for the last time. ${yard} confirmed the news: ${record}, and now ${r.note}. Breeders will have their eye on his first crop, three years from now at the October sale.`
        : r.destination === "paddocks"
          ? `${h.name} has ${r.note}. ${record} for ${yard}, and the hope now is that ${she ? "she" : "he"} passes a little of it on.`
          : `${h.name} will not race again: ${record} for ${yard}, and ${she ? "she has" : "he has"} ${r.note}.`;
    const group = h.state.handicap_marks.find((m) => m.code === "flat")?.pattern_wins;
    out.push({
      id: `${h.id}/retirement`,
      kind: "retirement",
      kicker:
        r.destination === "stud" || r.destination === "paddocks"
          ? "Retirement · Bloodstock"
          : "Retirement",
      headline,
      dateline:
        ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][
          isoWeekday(date) - 1
        ] ?? "",
      body,
      horse_id: h.id,
      race_id: null,
      stable_id: r.from_stable,
      weight:
        (ours ? 8 : 4) + ((group?.group1 ?? 0) > 0 ? 5 : 0) + (r.destination === "stud" ? 2 : 0),
      ours,
    });
  }
  return out;
}

/** The turf season ends (DESIGN.md §14; 5 Dec 2026): the table's top three and where we finished. */
function seasonEndPieces(world: World, date: IsoDate): PaperPiece[] {
  const review = (world.player?.reviews ?? []).find((r) => r.date === date);
  if (!review) return [];
  const table = trainersTable(world, String(review.year)).filter((r) => r.runs > 0);
  const [first, second, third] = table;
  if (!first) return [];
  const money = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
  const chasers = [second, third].filter((r): r is NonNullable<typeof r> => !!r);
  const ours = world.stables.find((st) => st.id === world.player_stable_id);
  const n = review.table.position;
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  const body = [
    `The last turf meeting is run and ${first.name} heads the trainers' table with ${money(first.prize)} won${chasers.length > 0 ? `, ahead of ${chasers.map((r) => `${r.name} (${money(r.prize)})`).join(" and ")}` : ""}.`,
    ours
      ? `${ours.name} finished ${n}${suffix} of ${review.table.of}, with ${review.numbers.wins} ${review.numbers.wins === 1 ? "winner" : "winners"}.`
      : "",
    "The all-weather carries on through the winter.",
  ]
    .filter(Boolean)
    .join(" ");
  const change = review.tier && review.tier.tier !== review.tier.before ? review.tier : null;
  const tierPieces: PaperPiece[] =
    change && ours
      ? [
          {
            id: `tier/${review.year}`,
            kind: "season_end",
            kicker: "Trainers",
            headline:
              TIER_ORDER.indexOf(change.tier) > TIER_ORDER.indexOf(change.before)
                ? `${ours.name} rise to ${TIER_NAME[change.tier]}`
                : `${ours.name} drop to ${TIER_NAME[change.tier]}`,
            dateline: date,
            body: `On three seasons' results ${ours.name} are ${TIER_NAME[change.tier]} now, ${n}${suffix} of ${review.table.of} in this year's table, ranked ${change.rank} of ${change.of} on the record.`,
            horse_id: null,
            race_id: null,
            stable_id: ours.id,
            weight: 8,
            ours: true,
          },
        ]
      : [];
  return [
    ...tierPieces,
    {
      id: `season/${review.year}`,
      kind: "season_end",
      kicker: `The ${review.year} turf season`,
      headline: `${first.name} ends the turf season on top`,
      dateline: date,
      body,
      horse_id: null,
      race_id: null,
      stable_id: first.stable_id,
      weight: 9,
      ours: false,
    },
  ];
}

const TITLE_HEADLINES = [
  "{a} and {b} locked together in the jockeys' title race",
  "{a} holds on in the riders' championship",
  "Title race: {b} closes on {a}",
  "{a} and {b}: the championship goes to the wire",
  "Neck and neck for the jockeys' crown",
  "{gap} in it: {a} leads {b}",
] as const;

/** Mondays from July: a piece when the top two riders are within three winners. */
function titleRacePieces(world: World, date: IsoDate): PaperPiece[] {
  const month = Number(date.slice(5, 7));
  if (month < 7 || month > 11 || new Date(`${date}T00:00:00Z`).getUTCDay() !== 1) return [];
  const table = jockeysTable(world, Number(date.slice(0, 4)));
  const [first, second] = table;
  if (!first || !second || first.record.wins - second.record.wins > 3 || first.record.wins < 20)
    return [];
  const gap = first.record.wins - second.record.wins;
  const rng = createRng(`${world.seed}/title-race:${date}`);
  const a = first.jockey.last_name;
  const b = second.jockey.last_name;
  const gapWords = gap === 0 ? "Nothing" : gap === 1 ? "One" : gap === 2 ? "Two" : "Three";
  const headline = (TITLE_HEADLINES[rng.int(0, TITLE_HEADLINES.length - 1)] ?? TITLE_HEADLINES[0])
    .replace("{a}", a)
    .replace("{b}", b)
    .replace("{gap}", gapWords);
  return [
    {
      id: `title/${date}`,
      kind: "title_race",
      kicker: "Jockeys' championship",
      headline,
      dateline: date,
      body: `${first.jockey.first_name} ${a} has ${first.record.wins} winners this season, ${second.jockey.first_name} ${b} ${second.record.wins}${gap === 0 ? ": dead level" : `: ${gap} between them`}. ${table[2] ? `${table[2].jockey.last_name} is next with ${table[2].record.wins}.` : ""}`,
      horse_id: null,
      race_id: null,
      stable_id: null,
      weight: 5,
      ours: false,
    },
  ];
}
