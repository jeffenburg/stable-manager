import type { Rng } from "../rng";

/**
 * The work rider's and the vet's words (DESIGN.md §6 "Work mornings are the information
 * engine", §12; the pools widened 3 Dec 2026 so a season of reports does not read as the
 * same three lines). The seed picks; nothing here reads a true attribute.
 */

export interface WorkContext {
  he: string;
  He: string;
  him: string;
  his: string;
  name: string;
  fitness: number;
  fatigue: number;
}

export type WorkLine = (c: WorkContext) => string;

export function pickWork(rng: Rng, pool: readonly WorkLine[], c: WorkContext): string {
  return (pool[rng.int(0, pool.length - 1)] as WorkLine)(c);
}

/** The gallop itself. */
export const GALLOP_SPRINT: readonly string[] = [
  "did a sharp piece over five",
  "went five furlongs at a good clip",
  "had a blow-out over five",
  "sprinted up the straight five",
];
export const GALLOP_UPHILL: readonly string[] = [
  "went up the hill",
  "did two canters and a piece up the hill",
  "worked up the hill with the older horses",
];
export const GALLOP_SUSTAINED: readonly string[] = [
  "did a steady seven furlongs",
  "went seven furlongs at an even gallop",
  "worked over seven on the round gallop",
  "did a swinging seven",
];
export const GALLOP_AWAY: readonly string[] = [
  "went through the stalls and had a canter on the racecourse",
  "had an away day: stalls, a canter and a look at the crowd",
];

/** Feeling the work. */
export const TIRED: readonly WorkLine[] = [
  (c) => `${c.He} was flat; ${c.he}'s feeling the work.`,
  (c) => `Blew hard after and took a while to come back. ${c.He} needs an easier week.`,
  (c) => `${c.He} wasn't ${c.his} usual self. I'd ease off ${c.him} for a few days.`,
  (c) => `${c.He} laboured through it. The work is catching up with ${c.him}.`,
  (c) => `No spark this morning. ${c.He}'s had enough for now.`,
  (c) => `${c.He} went through the motions and no more. Tired horse.`,
];
/** A long way off fit. */
export const UNFIT: readonly WorkLine[] = [
  (c) => `${c.He} blew hard after; a long way off fit yet.`,
  (c) => `Honest enough but ${c.he} tired. Plenty more to come.`,
  (c) => `${c.He} was gasping at the top. Weeks away.`,
  (c) => `Big and well, but ${c.he} needs plenty of this before ${c.he} sees a racecourse.`,
  (c) => `${c.He} got to the end of it, just. Early days.`,
  (c) => `There's a lot of condition on ${c.him} still. Keep going.`,
];
/** Ready to run. */
export const READY: readonly WorkLine[] = [
  (c) => `${c.He} did it on the bridle and barely drew breath. Ready to run.`,
  (c) => `Sharp as a tack. ${c.He}'s as fit as I can get ${c.him}.`,
  (c) => `${c.He} was pulling my arms out. Find ${c.him} a race.`,
  (c) => `Spot on. ${c.He} finished the work wanting more.`,
  (c) => `${c.He} is ready. Any more of this and we're leaving the race on the gallops.`,
  (c) => `Couldn't be happier with ${c.him}. ${c.He}'s cherry ripe.`,
];
/** Coming on. */
export const RISING: readonly WorkLine[] = [
  (c) => `${c.He}'s coming on nicely for it.`,
  (c) => `Better than last week; ${c.he} finished the work well.`,
  (c) => `${c.He} is tightening up. Another fortnight and ${c.he}'ll be there.`,
  (c) => `Good morning's work. ${c.He} recovered quicker than last time.`,
  (c) => `${c.He} is getting there. The wind is better and so is the attitude.`,
  (c) => `Pleased with that. ${c.He}'s a different horse to a month ago.`,
];
/** Ticking over. */
export const ROUTINE: readonly WorkLine[] = [
  (c) => `${c.He} did what was asked, nothing more.`,
  () => "A routine morning.",
  (c) => `Nothing to report. ${c.He} went well enough.`,
  (c) => `Steady away. ${c.He} is where ${c.he} was.`,
  (c) => `${c.He} went round without fuss. Nothing learned, nothing lost.`,
];
/** What the yard thinks it saw. */
export const TOE: readonly WorkLine[] = [
  () => "There's plenty of toe there.",
  (c) => `${c.He} quickened when asked.`,
  (c) => `${c.He} left the lead horse standing when I let ${c.him} go.`,
  (c) => `The speed is there. ${c.He} changed gear in a stride.`,
];
export const STAYS: readonly WorkLine[] = [
  (c) => `${c.He} kept galloping to the end; ${c.he}'ll stay further.`,
  (c) => `${c.He} was strongest at the finish. There's stamina there.`,
  (c) => `The further they went, the better ${c.he} looked. A stayer, this one.`,
];
export const UNKNOWN: readonly WorkLine[] = [
  () => "Hard to read yet. Give me another couple of weeks.",
  (c) => `Can't tell you much more until ${c.he} works upsides something decent.`,
  (c) => `I'm still learning ${c.him}. Ask me after a few more mornings.`,
  (c) => `${c.He} keeps ${c.his} cards close. I couldn't call ${c.him} yet.`,
];
export const PULLS: readonly WorkLine[] = [
  () => "Pulled hard early, as usual.",
  (c) => `Took a strong hold for the first couple of furlongs, as ${c.he} does.`,
  (c) => `Fought me for ${c.his} head going down. ${c.He} needs to settle.`,
];

/** The head lad, the morning a horse's freshness falls below the line. */
export const STALE_NOTE: readonly WorkLine[] = [
  (c) =>
    `${c.name} has gone in ${c.his} coat and ${c.he}'s not eating up like ${c.he} was. ${c.He}'s had enough racing for now; I'd give ${c.him} a few quiet weeks.`,
  (c) =>
    `${c.name} is stale. ${c.He} walked out this morning like ${c.he}'d rather be anywhere else. A break, and a change of routine.`,
  (c) =>
    `A word on ${c.name}: the sparkle's gone. ${c.He}'s sour in the box and dull on the walker. Turn ${c.him} away for a bit.`,
  (c) =>
    `${c.name} has done a lot this season and it's showing. ${c.He}'s lost the edge. Easy for a month, I'd say.`,
  (c) =>
    `${c.name} wants a holiday. Nothing wrong with ${c.him} that three weeks in the paddock won't put right.`,
];

/** The vet's opening, before the reasons and the number. */
export const VET_OPEN: readonly WorkLine[] = [
  (c) => `I'm not happy with ${c.name}`,
  (c) => `A word about ${c.name}`,
  (c) => `${c.name} is on my list this week`,
  (c) => `I'd rather say this now than after the fact: ${c.name} worries me`,
  (c) => `I looked at ${c.name} after the work and I don't love what I see`,
];
export const VET_CLOSE: readonly string[] = [
  "Your call, but I've said it.",
  "You're the trainer. I'm just the one who gets the phone call.",
  "I'd back off. You may know better.",
  "Said with the usual caveats, but said.",
  "Do with that what you will.",
];
