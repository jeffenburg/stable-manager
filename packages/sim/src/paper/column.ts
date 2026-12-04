import { forecastGoing } from "../racing/going";
import { createRng, type Rng } from "../rng";
import type { IsoDate, Run, World } from "../schema";
import { addDays, daysBetween, isoWeekday } from "../time/date";
import { lengthsWords } from "./paper";

/**
 * The Saturday column (DESIGN.md §12 "The paper", brief 6.3b §1; built 4 Dec 2026): one
 * named writer with a voice, three to five short paragraphs assembled from templates keyed
 * on the week's events: the handicapper's biggest rise, the going, a yard in form, a horse
 * to follow, and the player when results warrant, flattering or not. Deterministic from
 * the seed and the Saturday; nothing is stored.
 */

export type ColumnTopic = "handicapper" | "going" | "yard_in_form" | "one_to_follow" | "the_player";

export interface ColumnParagraph {
  topic: ColumnTopic;
  text: string;
  horse_id?: string;
  stable_id?: string;
}

export interface Column {
  date: IsoDate;
  writer: string;
  headline: string;
  paragraphs: ColumnParagraph[];
  /** The horse the column tips, for the Follow link (brief §4). */
  tip: { horse_id: string; name: string } | null;
}

const WRITERS = [
  "Hugo Fenwick",
  "Marjorie Holt",
  "T. P. Castleton",
  "Alasdair Crewe",
  "Nell Ashby",
  "Rupert Lydiard",
];

/** The column's writer is fixed for a world. */
export function columnist(world: World): string {
  let h = 2166136261;
  for (const ch of `${world.seed}/columnist`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return WRITERS[h % WRITERS.length] as string;
}

/** The Saturday on or before `date`. */
export function columnDay(date: IsoDate): IsoDate {
  const wd = isoWeekday(date); // Mon 1 .. Sun 7
  return addDays(date, wd === 6 ? 0 : wd === 7 ? -1 : -(wd + 1));
}

const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[rng.int(0, xs.length - 1)] as T;

export function columnFor(world: World, date: IsoDate = world.current_date): Column | null {
  const saturday = columnDay(date);
  const from = addDays(saturday, -6);
  const weekRuns = world.runs.filter((r) => r.date >= from && r.date <= saturday);
  if (weekRuns.length === 0) return null;
  const rng = createRng(`${world.seed}/column:${saturday}`);
  const writer = columnist(world);
  const names = new Map(world.horses.map((h) => [h.id, h.name]));
  const yards = new Map(world.stables.map((s) => [s.id, s.name]));
  const trainers = new Map(
    world.stables.map((s) => {
      const t = world.people.find((p) => p.id === s.trainer_person);
      return [s.id, t ? `${t.first_name.charAt(0)}. ${t.last_name}` : s.name];
    }),
  );
  const races = new Map(world.races.map((r) => [r.id, r]));
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const paragraphs: ColumnParagraph[] = [];
  let tip: Column["tip"] = null;

  // 1. The handicapper: the week's biggest rise.
  let rise: { name: string; id: string; from: number; to: number } | null = null;
  for (const h of world.horses) {
    for (const m of h.state.handicap_marks) {
      for (const c of m.history ?? []) {
        if (c.date < from || c.date > saturday || c.from === null) continue;
        const d = c.to - c.from;
        if (!rise || d > rise.to - rise.from)
          rise = { name: h.name, id: h.id, from: c.from, to: c.to };
      }
    }
  }
  if (rise && rise.to - rise.from >= 5) {
    const r = rise;
    paragraphs.push({
      topic: "handicapper",
      horse_id: r.id,
      text: pick(rng.fork("hcp"), [
        `The handicapper has had his pencil out again. ${r.name} goes up ${r.to - r.from} to ${r.to}, which is either a compliment or a sentence depending on which side of the rails you stand. I have seen horses win off worse; I have seen more stop winning.`,
        `${r.name} is now rated ${r.to}, a rise of ${r.to - r.from} in a week. The handicapper calls it keeping pace with the form. The trainer, I suspect, calls it something shorter.`,
        `Biggest rise of the week: ${r.name}, ${r.from} to ${r.to}. Connections will grumble. Connections always grumble. The horse, as usual, has not been consulted.`,
        `A word for the handicapper, who put ${r.name} up ${r.to - r.from} and will be told he has ruined the horse. He has not. He has described it. The two are often confused in this game.`,
        `${r.name}'s new mark of ${r.to} is ${r.to - r.from} higher than last week's and about right, which is the most dangerous thing a handicapper can be. Right horses are hard to place.`,
        `If you want to know what the handicapper thought of the week, look at ${r.name}: up ${r.to - r.from}, to ${r.to}. Nobody ever won a column arguing with that; I shall not start now.`,
      ]),
    });
  }

  // 2. The going: the week's ground.
  const weekFixtures = world.fixtures.filter((f) => f.date >= from && f.date <= saturday);
  const goings = weekFixtures
    .map((f) => {
      const t = tracks.get(f.track_id);
      if (t?.courses[0]?.surface !== "turf") return null;
      return f.going ?? forecastGoing(t, f);
    })
    .filter((g): g is number => g !== null);
  const soft = goings.filter((g) => g >= 5).length;
  const fast = goings.filter((g) => g <= 2).length;
  if (goings.length > 0) {
    const share = soft / goings.length;
    const fastShare = fast / goings.length;
    const text =
      share >= 0.5
        ? pick(rng.fork("going"), [
            "It has rained, and then it has rained again. The ground was soft or worse at most of the week's turf meetings, which suits the mudlarks and the pessimists and nobody else. Entries for next week will be interesting.",
            "A wet week. Trainers with horses that want it quick have had the hardest job in racing, which is doing nothing, and most have managed it. The ones who ran anyway have my sympathy and the stewards' attention.",
            "The going stick has been reading soft all week and the form book should be read with that in mind. A horse beaten a long way in a bog has an excuse; a horse that won in one has a hobby.",
            "Soft ground everywhere. The clerks of the course have done their best, which in this weather means standing in a field with a stick and an expression. Form from this week will take some sorting.",
          ])
        : fastShare >= 0.5
          ? pick(rng.fork("going"), [
              "Fast ground across the week, and the clerks have been watering like market gardeners. The times have been quick, the margins small, and the horses with a turn of foot have had it their own way.",
              "The ground is quick and the sprinters know it. Expect the trainers of the big-actioned, soft-ground types to find a reason not to run, and expect the reason to be the ground.",
              "Firm, or as firm as a clerk of the course will admit to in print. A good week for horses that like to hear their feet rattle, and a bad one for anything with a leg to mind.",
              "Dry all week, fast ground to show for it, and a crop of winning times that will flatter a few horses into company they cannot keep. Treat the form with respect and the clocks with suspicion.",
            ])
          : pick(rng.fork("going"), [
              "Good ground, more or less, which is the most useful kind: the form is honest and the excuses are thin. A week like this tells you what you have.",
              "Nothing to report on the going, which is the best report there is. Good to firm in the south, good in the north, and the horses sorted out among themselves.",
              "The ground was good everywhere and the results, for once, were about the horses. Make the most of it; the weather will have other ideas before long.",
              "An unremarkable week underfoot, good ground from Monday to Saturday. The clerks of the course had a quiet time and so, for once, did this column's complaints department.",
            ]);
    paragraphs.push({ topic: "going", text });
  }

  // 3. A yard in form: the fortnight's strike rate against the season's, three wins or more.
  const fortnight = addDays(saturday, -13);
  const byYard = new Map<
    string,
    { runs: number; wins: number; seasonRuns: number; seasonWins: number }
  >();
  for (const r of world.runs) {
    if (r.date > saturday) continue;
    const row = byYard.get(r.stable_id) ?? { runs: 0, wins: 0, seasonRuns: 0, seasonWins: 0 };
    row.seasonRuns++;
    if (r.position === 1) row.seasonWins++;
    if (r.date >= fortnight) {
      row.runs++;
      if (r.position === 1) row.wins++;
    }
    byYard.set(r.stable_id, row);
  }
  let hot: {
    id: string;
    row: { runs: number; wins: number; seasonRuns: number; seasonWins: number };
  } | null = null;
  for (const [id, row] of byYard) {
    if (id === world.player_stable_id || row.wins < 3 || row.runs < 5) continue;
    const rate = row.wins / row.runs;
    const season = row.seasonWins / Math.max(1, row.seasonRuns);
    if (rate >= season + 0.1 && (!hot || rate > hot.row.wins / hot.row.runs)) hot = { id, row };
  }
  if (hot) {
    const y = yards.get(hot.id) ?? "a yard";
    const t = trainers.get(hot.id) ?? y;
    const { wins, runs } = hot.row;
    paragraphs.push({
      topic: "yard_in_form",
      stable_id: hot.id,
      text: pick(rng.fork("yard"), [
        `${y} is flying: ${wins} winners from ${runs} runners in a fortnight, well above the season's rate. ${t} will tell you it is the horses. It is always the horses, until it is not.`,
        `Form in a yard is a real thing and ${y} has it: ${wins} from ${runs} in the last two weeks. Back them blind if you must; I would rather back them with my eyes open, which this fortnight means backing them.`,
        `If you are looking for a trainer to follow, ${t} is sending them out fit: ${wins} winners from ${runs} runners since this column last appeared. The yard's season average is nothing like that. Strike while it lasts.`,
        `${y}: ${wins} winners, ${runs} runners, a fortnight. Something has clicked, whether the gallop, the ground or the lads' tea. Enjoy it; these spells end as quietly as they start.`,
        `A nod to ${t}, whose ${y} string has won ${wins} of its last ${runs}. There is no secret to it, the trainer says. There never is, which is the most irritating thing about trainers in form.`,
        `The yard of the fortnight is ${y}, ${wins} from ${runs}, and the bookmakers have noticed before you did. The prices will be shorter than the form; the form is still right.`,
      ]),
    });
  }

  // 4. One to follow: the week's most striking winner, a pattern race or a wide margin.
  const winners = weekRuns.filter((r) => r.position === 1);
  let best: { run: Run; score: number; margin: number } | null = null;
  for (const w of winners) {
    const race = races.get(w.race_id);
    if (!race) continue;
    const second = weekRuns.find((r) => r.race_id === w.race_id && r.position === 2);
    const margin = second?.lengths_behind ?? 0;
    const score = (race.pattern_level ? 6 : 0) + Math.min(6, margin) + (7 - race.class) * 0.5;
    if (!best || score > best.score) best = { run: w, score, margin };
  }
  if (best && best.score >= 4) {
    const race = races.get(best.run.race_id);
    const name = names.get(best.run.horse_id) ?? "the winner";
    const track = (tracks.get(best.run.track_id)?.name ?? "the races").replace(/ \(.*\)$/, "");
    const margin = lengthsWords(best.margin);
    const level = race?.pattern_level
      ? "a pattern race"
      : `a class ${race?.class ?? 5} ${race?.race_type ?? "race"}`;
    tip = { horse_id: best.run.horse_id, name };
    paragraphs.push({
      topic: "one_to_follow",
      horse_id: best.run.horse_id,
      text: pick(rng.fork("follow"), [
        `One to follow: ${name}, who won ${level} at ${track} by ${margin} and did it like a horse with more to come. I do not say that often. I said it about a horse in April and it has not won since, so you have been warned.`,
        `Put ${name} in the notebook. The win at ${track}, ${margin} in ${level}, was the performance of the week, and performances of the week have a habit of being followed by better ones.`,
        `${name} is my horse to follow from the week: ${margin} the margin at ${track}, the manner better than the margin. Trainers hate it when we write this. Owners cut it out and frame it.`,
        `If you follow one horse from this week, follow ${name}. ${track}, ${level}, won by ${margin} with the jockey looking round. There will be a better race for this one before the leaves turn.`,
        `${name} at ${track}: ${margin}, ${level}, and a column that has been writing about horses too long to be easily impressed was impressed. Keep the name; the handicapper certainly will.`,
        `The week's standout was ${name} by ${margin} at ${track}. I will be following the horse and so, I imagine, will the people whose job it is to make sure the price is never again as generous as it was on the day.`,
      ]),
    });
  }

  // 5. The player, occasionally: a career or big day this week, or a blank week of four or more.
  const playerId = world.player_stable_id;
  if (playerId !== null) {
    const ours = weekRuns.filter((r) => r.stable_id === playerId);
    const big = ours.find((r) => r.moment?.tier === "career_day" || r.moment?.tier === "big_day");
    const yard = yards.get(playerId) ?? "the yard";
    const trainer = trainers.get(playerId) ?? yard;
    if (big) {
      const name = names.get(big.horse_id) ?? "the horse";
      const career = big.moment?.tier === "career_day";
      paragraphs.push({
        topic: "the_player",
        horse_id: big.horse_id,
        stable_id: playerId,
        text: pick(
          rng.fork("player"),
          career
            ? [
                `And a word for ${yard}, a small yard that had the week of its life when ${name} won at the top table. ${trainer} will be told it was a fluke. Flukes do not travel like that two out.`,
                `${trainer} has been a name in the smaller print for a while. After ${name}'s win this week the print gets bigger. I was there; the horse was good and the yard was in tears, which is how it should be.`,
                `The week belonged to the big battalions, as it usually does, with one exception: ${yard}, whose ${name} won a race the yard had no business winning and won it well. More of that, please.`,
              ]
            : [
                `${yard} had a good week, ${name} the horse responsible. Small yards live on days like that; this one looked like it knew it.`,
                `A quieter nod to ${trainer}, whose ${name} won well this week. The yard is not big enough to be fashionable yet. Give it time.`,
                `${name}'s win for ${yard} was the kind of result that goes unnoticed in a paper like this one, so here it is, noticed.`,
              ],
        ),
      });
    } else if (ours.length >= 4 && !ours.some((r) => r.position === 1)) {
      paragraphs.push({
        topic: "the_player",
        stable_id: playerId,
        text: pick(rng.fork("player"), [
          `${yard} ran ${ours.length} this week and won nothing, which happens, and keeps happening to some yards for longer than they would like. ${trainer} will know the reason better than I do. I hope it is the ground.`,
          `A blank week for ${trainer}: ${ours.length} runners, no winners. The column does not gloat; it merely notes, and will note the turn when it comes.`,
          `${ours.length} runners and nothing to show for ${yard}. There are two kinds of trainer in a run like that: the ones who change something and the ones who wait. Both are sometimes right.`,
        ]),
      });
    }
  }

  // Three to five: the lead is the week's biggest thing, the rest in the paper's order.
  const order: ColumnTopic[] = [
    "the_player",
    "one_to_follow",
    "handicapper",
    "yard_in_form",
    "going",
  ];
  paragraphs.sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
  const kept = paragraphs.slice(0, 5);
  if (kept.length < 3) {
    // Pad with the week in numbers, so the column is never two lines.
    const meetings = new Set(weekRuns.map((r) => races.get(r.race_id)?.fixture_id)).size;
    kept.push({
      topic: "going",
      text: pick(rng.fork("pad"), [
        `${weekRuns.filter((r) => r.position === 1).length} winners from ${meetings} meetings this week, and the usual number of hard-luck stories, which is all of them. Next week: more of the same, and this column will be there to count.`,
        `For the record: ${meetings} meetings, ${weekRuns.filter((r) => r.position === 1).length} winners, and one columnist who watched most of them and understood some. Normal service.`,
        `A week of ${meetings} meetings that will not trouble the history books but paid the wages. Racing is mostly Tuesdays. The Saturdays are why we put up with them.`,
      ]),
    });
  }
  const lead = kept[0];
  const headline =
    lead?.topic === "the_player"
      ? pick(rng.fork("head"), [
          "A small yard's week",
          "Noted, and gladly",
          "The week's quiet story",
        ])
      : lead?.topic === "one_to_follow"
        ? pick(rng.fork("head"), [
            "One for the notebook",
            "The horse of the week",
            "Follow this one",
          ])
        : lead?.topic === "handicapper"
          ? pick(rng.fork("head"), [
              "The handicapper's pencil",
              "Up, and not happy about it",
              "Marks and remarks",
            ])
          : lead?.topic === "yard_in_form"
            ? pick(rng.fork("head"), ["A yard on fire", "Strike while it lasts", "Form in a yard"])
            : pick(rng.fork("head"), ["On the ground", "The week underfoot", "Weather permitting"]);
  return { date: saturday, writer, headline, paragraphs: kept, tip };
}

/** The Saturdays with a column, newest first, back to the season's start. */
export function columnDays(world: World, date: IsoDate = world.current_date, limit = 6): IsoDate[] {
  const out: IsoDate[] = [];
  let d = columnDay(date);
  const first = world.runs.reduce<IsoDate | null>(
    (b, r) => (b === null || r.date < b ? r.date : b),
    null,
  );
  while (out.length < limit && first !== null && daysBetween(first, d) >= -6) {
    out.push(d);
    d = addDays(d, -7);
  }
  return out;
}
