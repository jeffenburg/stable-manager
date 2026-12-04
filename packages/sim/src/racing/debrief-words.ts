import type { Rng } from "../rng";

/**
 * The words the yard uses after a race (DESIGN.md §12 "text templates", §14 "Home"; the
 * pools widened 3 Dec 2026 when a season of play made the same three lines wear thin). Each
 * meaning has several ways of being said, some only when the facts allow; the race seed
 * picks. Nothing here reads a true attribute: the voice explains with what the yard believes.
 */

export interface DebriefContext {
  he: string;
  He: string;
  him: string;
  his: string;
  name: string;
  /** "a neck", "3 lengths". */
  margin: string;
  /** Raw lengths behind the winner, or the winning margin for a winner. */
  lengths: number;
  ordinal: string;
  position: number;
  runners: number;
  dist: string;
  track: string;
  fitness: number;
  /** "£54,000": the prize this run earned. */
  prize: string;
  himself: string;
}

export interface Line {
  when?: (c: DebriefContext) => boolean;
  text: (c: DebriefContext) => string;
}

export function pickLine(rng: Rng, pool: readonly Line[], c: DebriefContext): string {
  const fit = pool.filter((l) => !l.when || l.when(c));
  const from = fit.length > 0 ? fit : pool;
  return (from[rng.int(0, from.length - 1)] as Line).text(c);
}

const easy = (c: DebriefContext) => c.lengths >= 2;
const tight = (c: DebriefContext) => c.lengths < 0.7;

export const WON: readonly Line[] = [
  {
    text: (c) =>
      `Well, that's one out of the way. ${c.He} did it ${easy(c) ? "easily" : "nicely"} in the end.`,
  },
  { text: (c) => `${c.He} won. I'll say it again because it sounds good: ${c.he} won.` },
  { text: (c) => `That'll do. ${c.He} travelled, ${c.he} quickened, ${c.he} won.` },
  { text: (c) => `${c.He} won by ${c.margin} at ${c.track}. Write that down somewhere.` },
  { text: (c) => `Job done. ${c.He} was always going to get there once ${c.he} hit the front.` },
  {
    when: easy,
    text: (c) => `${c.He} had them all in trouble a furlong out and kept finding. A proper win.`,
  },
  {
    when: easy,
    text: (c) => `${c.He} beat ${c.runners - 1} of them without being asked a serious question.`,
  },
  {
    when: tight,
    text: (c) =>
      `We'll take that. Not the prettiest, but ${c.he} got ${c.his} head in front where it counts.`,
  },
  {
    when: tight,
    text: (c) =>
      `${c.He} knew where the line was. First past it by ${c.margin}, and that's all it needs to be.`,
  },
  { text: (c) => `The lads will be unbearable tonight. ${c.He} won, and ${c.he} won well.` },
  {
    text: (c) =>
      `${c.margin} the winning distance and ${c.he} wasn't stopping. I'm pleased with that.`,
  },
  {
    text: (c) =>
      `${c.He} did everything right at ${c.track}: jumped, travelled, picked up. A winner.`,
  },
];

export const PLACED: readonly Line[] = [
  { text: (c) => `${c.ordinal}, beaten ${c.margin}. Nothing wrong with that.` },
  { text: (c) => `A sound ${c.ordinal}. ${c.He} ran ${c.his} race.` },
  {
    text: (c) => `${c.ordinal} of ${c.runners}. ${c.He} was in the fight all the way to the line.`,
  },
  {
    text: (c) =>
      `Beaten ${c.margin} into ${c.ordinal}. The winner was better today; ${c.he} wasn't disgraced.`,
  },
  {
    text: (c) =>
      `${c.He} finished ${c.ordinal}, ${c.margin} down, and ${c.he} finished well. There's a race in ${c.him}.`,
  },
  { text: (c) => `${c.ordinal}. We'd have taken that this morning if you'd offered it.` },
  { text: (c) => `A good ${c.ordinal} at ${c.track}. ${c.He} was staying on when the line came.` },
  {
    text: (c) =>
      `Placed, ${c.margin} off the winner. I'd rather have won, but ${c.he} ran ${c.his} heart out.`,
  },
  {
    when: tight,
    text: (c) =>
      `${c.margin}. That's how close ${c.he} came. ${c.ordinal}, and it should have been a win.`,
  },
  {
    when: (c) => c.position === 2,
    text: (c) =>
      `Second, ${c.margin} behind. ${c.He} had every chance and the other one was just better.`,
  },
];

export const WELL_BEATEN: readonly Line[] = [
  { text: (c) => `Well beaten, ${c.margin} off them.` },
  { text: (c) => `Not ${c.his} day. ${c.He} was never going well enough.` },
  { text: (c) => `${c.ordinal} of ${c.runners} and a long way back. We'll draw a line under it.` },
  {
    text: (c) =>
      `${c.He} was beaten a long way out. Either something wasn't right or the race was too hot.`,
  },
  { text: (c) => `Nowhere. ${c.margin} behind at the line and ${c.he} never got into it.` },
  { text: (_c) => `Forget it. That wasn't the horse we see at home.` },
  {
    text: (c) =>
      `${c.He} finished ${c.ordinal}, tailed off. I want to see ${c.him} trot up tomorrow before I say more.`,
  },
  { text: (c) => `${c.margin}. I've no excuse ready; I'll have a think overnight.` },
];

export const MID: readonly Line[] = [
  { text: (c) => `${c.ordinal} of ${c.runners}, ${c.margin} down. Honest, no more.` },
  { text: (c) => `Mid-division, ${c.margin} behind. ${c.He} ran all right without threatening.` },
  { text: (c) => `${c.ordinal}. ${c.He} kept on but was never going to catch them.` },
  { text: (c) => `${c.margin} off the winner in ${c.ordinal}. One of those races.` },
  { text: (c) => `${c.He} ran ${c.his} race and it wasn't quite good enough at ${c.track} today.` },
  {
    text: (c) => `${c.ordinal} of ${c.runners}. Nothing to be ashamed of, nothing to shout about.`,
  },
  { text: (c) => `A fair ${c.ordinal}. ${c.He} was in the pack and stayed in the pack.` },
  {
    text: (c) =>
      `${c.He} finished ${c.ordinal} over ${c.dist}. ${c.He} needs a bit more, or a bit less, of something.`,
  },
];

export const FORWARD_HARD: readonly Line[] = [
  { text: (c) => `That took plenty out of ${c.him}. Three weeks, and no arguments.` },
  { text: (c) => `A hard race. Give ${c.him} three weeks before we look at anything.` },
  { text: (c) => `${c.He}'ll feel that for a while. Nothing for a month.` },
  {
    text: (c) =>
      `${c.He} was out on ${c.his} feet at the line. A good break now, three weeks at least.`,
  },
  { text: (c) => `That was a hard race and ${c.he} knows it. Easy for three weeks, then we see.` },
  { text: (c) => `${c.He} gave everything. Three weeks before I even think about an entry.` },
  { text: (c) => `We owe ${c.him} a rest after that. Nothing this month.` },
];

export const FORWARD_MEDIUM: readonly Line[] = [
  { text: (c) => `Give ${c.him} ten days and ${c.he}'ll come on a lot for it.` },
  { text: (c) => `${c.He}'ll be stiff tomorrow. Ten days, then we go again.` },
  { text: (c) => `${c.He} blew a bit. A quiet week or so, then we'll find another.` },
  { text: (c) => `A fortnight and ${c.he}'ll be ready to go again.` },
  { text: (c) => `${c.He} had a race there. Ten days easy and ${c.he}'ll be the better for it.` },
  { text: (c) => `That will have tightened ${c.him} up. Give it ten days.` },
  { text: (c) => `${c.He}'ll want a week to get over it. Then we look at the book again.` },
];

export const FORWARD_FRESH: readonly Line[] = [
  { text: (c) => `${c.He} could run again next week.` },
  { text: (c) => `${c.He} came out of it fresh. We can look for something soon.` },
  { text: (c) => `${c.He} barely had a race. Next week, if there's one worth going for.` },
  { text: (c) => `Nothing taken out of ${c.him}. ${c.He}'ll be in the finder tomorrow.` },
  { text: (c) => `${c.He} walked back in like ${c.he}'d been for a canter. We can go again soon.` },
  { text: (c) => `That won't have cost ${c.him} anything. Keep ${c.him} on the go.` },
  { text: (c) => `${c.He} pulled up full of running. Another run inside a fortnight.` },
  { text: (c) => `${c.He} ate up tonight and never turned a hair. Soon, then.` },
  { text: (c) => `${c.He} is none the worse. I'd run ${c.him} again within ten days.` },
];

/** The horse has had a long season (freshness below 45 before the race). */
export const FORWARD_STALE: readonly Line[] = [
  {
    text: (c) => `${c.He}'s had a long season. I'd give ${c.him} a month off and come back fresh.`,
  },
  { text: (c) => `${c.He} is going through the motions now. Turn ${c.him} away for a few weeks.` },
  {
    text: (c) =>
      `The spark has gone out of ${c.him}. A proper break, three or four weeks, and no racing.`,
  },
  {
    text: (c) =>
      `${c.He} has run ${c.his} race for the summer. Easy for a month; ${c.he} has earned it.`,
  },
  { text: (c) => `Jaded, if you ask me. ${c.He} wants a holiday more than another race.` },
  {
    text: (c) =>
      `${c.He} is stale. Nothing for a month, and I'd change ${c.his} routine when ${c.he} comes back.`,
  },
];

/** A career day: the assistant out of character. */
export const CAREER_WIN: readonly Line[] = [
  {
    text: (c) =>
      `I've not seen one travel like that in twenty years. ${c.He} won it like a good horse wins, and the rest were beaten a long way out.`,
  },
  { text: (c) => `Write the date down. ${c.He} has just given this yard the best day it has had.` },
  {
    text: (c) =>
      `${c.He} won ${c.prize}. I'm going to sit down for a minute and then I'm going to ring everyone I know.`,
  },
  {
    text: (c) =>
      `They'll talk about that one for years. ${c.He} was foot-perfect from the stalls to the line.`,
  },
  {
    text: (_c) =>
      `That's a proper horse. I've said it quietly for a month; I'll say it loudly now.`,
  },
  {
    text: (c) =>
      `The owner's in tears, the lad's in tears and I'm not far behind. ${c.He} won at ${c.track}, and ${c.he} won it well.`,
  },
  {
    text: (c) =>
      `I'll be honest, I didn't dare believe it until ${c.he} crossed the line. ${c.He} did. By ${c.margin}.`,
  },
];
export const CAREER_PLACE: readonly Line[] = [
  {
    text: (c) =>
      `${c.ordinal} in a race like that, beaten ${c.margin}. ${c.He} ran the race of ${c.his} life and I'm prouder of that than of most winners.`,
  },
  {
    text: (c) =>
      `Nobody gave ${c.him} a chance and ${c.he} was ${c.ordinal}, ${c.margin} off the winner, at ${c.track}. That changes what ${c.he} is.`,
  },
  {
    text: (c) =>
      `${c.ordinal}. We came hoping not to be disgraced and ${c.he} nearly won it. I'm still shaking.`,
  },
  {
    text: (c) =>
      `That's the best run this yard has had, win or lose. ${c.ordinal}, ${c.margin} behind, and ${c.he} was finishing hardest of all.`,
  },
  {
    text: (c) =>
      `${c.He} took on the best and was beaten ${c.margin}. I've had winners that meant less than that ${c.ordinal}.`,
  },
];
/** A big day: the yard talking about it. */
export const BIG_WIN: readonly Line[] = [
  {
    text: (c) =>
      `That's a big one for us. ${c.He} won at ${c.track} by ${c.margin} and the whole yard was on the rail for it.`,
  },
  {
    text: (c) =>
      `${c.He} won ${c.prize}. The lads are already planning the night; I'm not going to stop them.`,
  },
  {
    text: (c) =>
      `A proper result. ${c.He} travelled like the best horse in the race and then proved it.`,
  },
  {
    text: (c) =>
      `That's the kind of day you do this for. ${c.He} won, and ${c.he} won a race that matters.`,
  },
  {
    text: (c) =>
      `${c.He} beat ${c.runners - 1} of them by ${c.margin} and made it look like the obvious result. It wasn't, this morning.`,
  },
  {
    text: (c) =>
      `I'll sleep well tonight. ${c.He} won at ${c.track} and ${c.he} did it the right way.`,
  },
];
export const BIG_PLACE: readonly Line[] = [
  {
    text: (c) =>
      `${c.ordinal}, beaten ${c.margin}, in the best race ${c.he}'s ever run in. That's a big step and the money isn't bad either.`,
  },
  {
    text: (c) =>
      `${c.He} was ${c.ordinal} at ${c.track} and ${c.he} belonged there. I'd take that every day of the week.`,
  },
  {
    text: (c) =>
      `A big run. ${c.ordinal}, ${c.margin} behind, and ${c.he}'s told us ${c.he}'s better than the book says.`,
  },
  {
    text: (c) =>
      `${c.ordinal} in that company. Six weeks ago I'd not have entered ${c.him}. The yard's buzzing.`,
  },
  {
    text: (c) =>
      `Beaten ${c.margin} into ${c.ordinal} by a good one. ${c.He} ran well above ${c.himself}, and we go again with a different horse.`,
  },
];
/** A blow: the horse expected to win, beaten out of the places. */
export const FLOP: readonly Line[] = [
  {
    text: (c) =>
      `That's the one that hurts. ${c.He} went off as good as favourite and never landed a blow. ${c.ordinal} of ${c.runners}.`,
  },
  {
    text: (c) =>
      `I've no excuse ready for that. ${c.He} should have won and ${c.he} finished ${c.ordinal}. I'll trot ${c.him} up in the morning.`,
  },
  {
    text: (c) =>
      `${c.ordinal}. Everyone in the yard fancied ${c.him} and ${c.he} ran like ${c.he}'d left it on the gallops. A long drive home.`,
  },
  {
    text: (c) =>
      `We came here to win and ${c.he} was beaten ${c.margin}. I'd like to say something wise; I haven't got anything.`,
  },
  {
    text: (c) =>
      `${c.He} didn't fire. ${c.ordinal} of ${c.runners} when ${c.he} should have been first or second. Something to find out.`,
  },
  {
    text: (c) =>
      `Not what we came for. ${c.He} was the horse to beat on paper and ${c.he} beat nobody.`,
  },
];
export const FLOP_BIG: readonly Line[] = [
  {
    text: (c) =>
      `A bad day at a big meeting. ${c.He} was fancied, the crowd fancied ${c.him}, and ${c.he} finished ${c.ordinal}. We'll find out why before we say anything more.`,
  },
  {
    text: (c) =>
      `That's the hard side of this game. ${c.He} went to ${c.track} as one of the ones to beat and came home ${c.ordinal}, ${c.margin} behind.`,
  },
  {
    text: (c) =>
      `I'll not dress it up: ${c.he} was beaten a long way in a race we thought ${c.he}'d win. The owner knows, the lads know, and I know.`,
  },
  {
    text: (c) =>
      `${c.ordinal} on the biggest day ${c.he}'s had. ${c.He}'ll have another; today wasn't it.`,
  },
];

/** The owner's lines, by result and patience. */
export const OWNER_CAREER: readonly Line[] = [
  { text: () => "I don't have the words. Thank you. Thank you all." },
  {
    text: (c) =>
      `I've dreamed about a day like this since I was a boy. ${c.He} just gave it to me.`,
  },
  { text: () => "My father would have loved that. I'm going to go and sit somewhere quiet." },
  { text: (c) => `Whatever it costs to keep ${c.him} with you, it's paid. For life.` },
  {
    text: () => "I've just rung my wife and neither of us could speak. What a horse. What a yard.",
  },
  {
    text: (c) =>
      `That's the best thing that has ever happened to me on a racecourse. ${c.He} is a champion and you made ${c.him} one.`,
  },
];
export const OWNER_BIG: readonly Line[] = [
  {
    text: () =>
      "I'm still shaking. That was wonderful. I'll call you tonight, I want to hear all of it.",
  },
  { text: (c) => `${c.He} has paid for ${c.himself} ten times over today. Marvellous.` },
  {
    text: () =>
      "The whole box was on its feet. I've not enjoyed a day's racing like that in years.",
  },
  {
    text: (c) =>
      `I knew ${c.he} was good. I didn't know ${c.he} was that good. What's next for ${c.him}?`,
  },
  { text: () => "My friends are sick with envy and I'm enjoying every second of it. Well done." },
  { text: (c) => `Big day. Big, big day. Give ${c.him} a carrot from me.` },
];
export const OWNER_FLOP_PATIENT: readonly Line[] = [
  { text: () => "That one stung. But the horse is sound and we'll find out what went wrong." },
  { text: (c) => `Not the day we hoped for. Look after ${c.him}; there'll be another.` },
  { text: () => "I'd built that up in my head all week. Ah well. Onwards." },
  { text: (c) => `${c.He} owes us nothing. Let's see what you think when you've slept on it.` },
];
export const OWNER_FLOP_IMPATIENT: readonly Line[] = [
  { text: () => "I was told this horse would win. What happened?" },
  { text: (c) => `Everyone I know was on ${c.him}. I'll be asking some hard questions this week.` },
  { text: () => "That was embarrassing, frankly. I want to know what the plan is." },
  { text: (c) => `If ${c.he} can't win that, what is ${c.he} for?` },
];

export const OWNER_WON: readonly Line[] = [
  { text: () => "Marvellous. Drinks are on me. What's next?" },
  { text: (c) => `Delighted. I knew ${c.he} had it in ${c.him}.` },
  { text: () => "That's what we're in it for. Well done, all of you." },
  { text: () => "I've waited a long time for that. Thank you." },
  { text: () => "That's paid for the summer. Where next?" },
  { text: (c) => `I'll never tire of watching ${c.him} do that.` },
  { text: () => "Wonderful. My phone hasn't stopped." },
  { text: () => "Terrific. Let's not get carried away, but... terrific." },
];
export const OWNER_PLACED_PATIENT: readonly Line[] = [
  { text: (c) => `Pleased enough with that. ${c.He}'ll win one soon.` },
  { text: () => "A good run. Let's find the right race." },
  { text: (c) => `${c.He} is improving, I can see it.` },
  { text: () => "Close. I enjoyed that." },
  { text: () => "No complaints. The right race will come." },
  { text: (c) => `A nice run. Thank you for looking after ${c.him}.` },
];
export const OWNER_PLACED_IMPATIENT: readonly Line[] = [
  { text: () => "Second is the first loser, as they say. Expected more." },
  { text: (c) => `${c.He} should be winning races like that.` },
  { text: () => "Nearly isn't winning." },
  { text: (c) => `What does ${c.he} need to win? I'm asking seriously.` },
  { text: () => "Another place. I'd like a win before the season's out." },
  { text: () => "I'd hoped for better from that jockey." },
];
export const OWNER_BEATEN_IMPATIENT: readonly Line[] = [
  { text: () => "I'm not paying training fees to watch that. What went wrong?" },
  { text: (c) => `Disappointing. Is ${c.he} actually any good?` },
  { text: () => "That was poor. I want a proper explanation." },
  { text: (c) => `I don't understand what ${c.he}'s doing in a race like that.` },
  { text: () => "My friends were watching. Embarrassing." },
  { text: () => "I'll want a word this week." },
  { text: () => "Is it the horse or the training? One of them isn't working." },
];
export const OWNER_BEATEN_PATIENT: readonly Line[] = [
  { text: () => "Not our day. These things happen." },
  { text: (c) => `${c.He}'ll learn from it. Onwards.` },
  { text: () => "Ah well. The horse is sound, that's the main thing." },
  { text: () => "Plenty more days." },
  { text: (c) => `${c.He} tried. That's all I ask.` },
  { text: () => "Horses, eh. We'll go again." },
  { text: (c) => `No harm done, I hope. Let me know how ${c.he} is tomorrow.` },
];
