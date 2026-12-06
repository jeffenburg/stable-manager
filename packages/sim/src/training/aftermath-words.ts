/**
 * The words of the two-days-on report (DESIGN.md §6 "After a race"), in pools large enough that a
 * year of reports barely repeats a line (the user, 5 Dec 2026). Placeholders: {name}, {He}, {he},
 * {him}, {his}, {track}, {race}, {weeks}, {s} (a plural s for weeks).
 */

export const WON = [
  "Still smiling about {race}.",
  "A good day at {track}, that.",
  "{name} won {race}, and {he} knows it: strutting round the yard this morning.",
  "Two days on and the lads are still talking about {track}.",
  "The winner's enclosure suits {him}.",
  "Nobody's stopped grinning since {track}.",
  "{He} came back from {track} like {he} owned the place.",
  "That was a proper performance at {track}.",
  "Lovely to see {him} do it at {track}.",
  "The yard's had a spring in its step since {race}.",
  "{He} was always going to win {race} from a long way out.",
  "{track} was {his} day, and the whole yard enjoyed it.",
] as const;

export const CLOSE = [
  "So near at {track}. {He} ran {his} race; the line came a stride too soon.",
  "{He} was beaten a whisker in {race}. Nothing to be ashamed of.",
  "Unlucky at {track}. A bit more luck and that's a winner.",
  "Gutting to get done on the nod at {track}, but {he} ran a cracker.",
  "{He} couldn't have done much more at {track}.",
  "Another yard would have the trophy, but {he} earned a lot of respect at {track}.",
  "{race} got away by inches.",
  "We'll take the run at {track}; the win will come.",
  "Head down, but proud of {him} after {track}.",
  "A photo went the wrong way in {race}. That happens.",
] as const;

export const PLACED = [
  "A solid run at {track}, in the frame.",
  "{He} ran well in {race} without quite getting there.",
  "Placed at {track}: {he} kept going all the way.",
  "{He} picked up some prize money at {track}, which keeps the owner sweet.",
  "In the money at {track}, and no disgrace.",
  "{He} put {his} best foot forward in {race}.",
  "A decent run at {track}; there's one in {him} somewhere.",
  "{He} didn't win {race}, but {he} didn't do anything wrong either.",
  "Good honest effort at {track}.",
  "The frame at {track} will do {his} confidence good.",
] as const;

export const BEATEN = [
  "{track} was a bad day. {He} never got into it.",
  "We'll put {race} down to experience.",
  "Not {his} day at {track}, and we'll learn from it.",
  "Best forgotten, {track}.",
  "{He} ran flat at {track}. We'll get to the bottom of it.",
  "That wasn't the real {name} at {track}.",
  "Disappointing, {track}. Something wasn't right.",
  "{race} was one to file under lessons.",
  "{He} trailed home at {track}. I didn't see that coming.",
  "Hard to watch at {track}, if I'm honest.",
] as const;

export const MIDDLE = [
  "{He} ran respectably at {track} without threatening.",
  "Middle of the pack in {race}: no more, no less.",
  "{track} told us a bit about {him}.",
  "{He} plugged on at {track} without landing a blow.",
  "Fair enough run at {track}; nothing to write home about.",
  "{He} was one-paced in {race}.",
  "Midfield at {track}. We'll find a better spot for {him}.",
  "{He} wasn't disgraced at {track}, but {he} wasn't threatening either.",
  "{race} was probably a bit hot for {him}.",
  "{He} did what {he} could at {track}.",
] as const;

export const SAW: Record<string, readonly string[]> = {
  green: [
    "Still green: {he} didn't know what was being asked until late.",
    "{He} ran green, looking about {him}. {He}'ll know more next time.",
    "Babyish in the closing stages; the penny hasn't dropped yet.",
    "{He} hung about and wandered: all part of the education.",
    "Very green. You could see {him} learning as {he} went.",
  ],
  pulled: [
    "{He} pulled hard early and paid for it.",
    "Far too keen through the first half.",
    "{He} fought the rider for a long way, and that's where the race went.",
    "Too free early. {He} needs to learn to switch off.",
    "Wouldn't settle, and you can't win like that.",
  ],
  blocked: [
    "{He} got stuck behind horses at the wrong time.",
    "No room when it mattered.",
    "Shut in two out, and by the time {he} was out it was over.",
    "Traffic cost {him}; {he} was full of running with nowhere to go.",
    "The gaps didn't come for {him}.",
  ],
  soon: [
    "The rider went for home too soon.",
    "Kicked a furlong early; {he} had nothing left at the end.",
    "Asked too early, and {he} emptied.",
    "We'll want the rider to wait longer next time.",
  ],
  late: [
    "The rider left it too late.",
    "{He} finished best of all, but from too far back.",
    "Too much to do by the time they let {him} down.",
    "Ran on strongly, too late.",
  ],
  slow: [
    "{He} missed the break and was playing catch-up.",
    "Slowly away, and that cost {him} more than the beaten distance says.",
    "Fluffed the start. We'll do some stalls work.",
    "Lost ground at the start and never got it back.",
    "Sat in the stalls when the gates opened.",
  ],
  faded: [
    "{He} didn't get home.",
    "Emptied in the last furlong.",
    "Travelled well, then stopped.",
    "The finish found {him} out.",
    "Ran out of petrol late on.",
  ],
};

export const FRESH_MORNING = [
  "Legs cool, eating up, bright in {his} box.",
  "Cleared {his} manger overnight and trotted up sound.",
  "Came out of it like {he}'d been for a canter: fresh as paint.",
  "Nothing to report on the legs; {he}'s been nagging for breakfast since five.",
  "Bright as a button this morning, and the legs are cold.",
  "Out on the walker and squealing at the others. Sound as a bell.",
  "Not a mark on {him}. Ate everything put in front of {him}.",
  "Trotted up lovely for the vet's look this morning.",
  "{He}'s taken it well: clean legs, clean manger.",
  "You'd never know {he}'d had a race.",
  "Head over the door shouting for breakfast, legs perfect.",
  "Feet, legs, appetite: all good.",
] as const;

export const TIRED_MORNING = [
  "Eaten up and the legs are fine, but {he}'s a bit tired.",
  "Sound, a touch flat in {his} box. A few easy days and {he}'ll be back.",
  "Legs good; {he}'s been lying down a fair bit, which is no bad thing.",
  "Sound, if a bit sorry for {him}self.",
  "A bit quiet this morning but eating fine.",
  "Legs are fine; {he}'s just a little stiff behind after the run.",
  "{He}'s tired but happy enough. Easy days for now.",
  "Nothing wrong with {him} that a week of walking won't fix.",
  "{He} left a bit of supper, but polished off breakfast.",
  "Sound. {He}'s blowing a little out on the walker.",
] as const;

export const SPENT_MORNING = [
  "That took plenty out of {him}. Legs are fine, but {he}'s left some of {his} feed and looks it.",
  "{He}'s tired: dull in the eye and picking at {his} feed. Legs fine.",
  "Hard race. {He} came home light and wants looking after.",
  "{He}'s very tired. We'll leave {him} be for a few days.",
  "Run up light behind and off {his} feed a little. Legs are sound.",
  "The race has knocked {him} about. Plenty of rest needed.",
  "Flat as a pancake this morning. Sound, but flat.",
  "{He} gave everything and it shows.",
  "Stiff and sore and not much interested in breakfast.",
  "{He} looks like {he}'s been through it, because {he} has.",
] as const;

export const LIVELY = [
  " Bucking and kicking on the walker.",
  " Plenty of life in {him} still.",
  " Full of {him}self.",
  " Dragging the lad round the yard.",
  " Fresh enough to want to go again tomorrow.",
  "",
  "",
  "",
] as const;

export const STALE = [
  " {He}'s been on the go a while, mind; a break wouldn't hurt.",
  " {He}'s starting to look a bit jaded.",
  " I think {he}'s had enough racing for a while.",
  " {He} needs freshening up.",
  " The spark's not quite there at the moment.",
  " A holiday wouldn't go amiss.",
] as const;

export const BROUGHT_ON = [
  " The run will have brought {him} on.",
  " {He}'ll be sharper for that.",
  " That'll have blown the cobwebs away.",
  " {He} needed the run; {he}'ll come on for it.",
  " Fitter for it, no question.",
  " {He}'ll strip fitter next time.",
] as const;

export const READY_SOON = [
  "{He} could run again in a week.",
  "Ready to go again inside a week if something suits.",
  "No reason {he} can't run next week.",
  "{He}'ll be ready to go again soon.",
  "We can look at something next week.",
  "Back racing within the week if we find the right race.",
  "{He} won't need long; a week at most.",
  "Quick turnaround if you want one.",
] as const;

export const READY_WEEKS = [
  "{He} wants {weeks} week{s} before {he} runs again.",
  "Give {him} {weeks} week{s} and {he}'ll be ready.",
  "I'd leave {him} {weeks} week{s} before the next one.",
  "{weeks} week{s} off, then we go again.",
  "Not for {weeks} week{s} or so.",
  "{He}'ll need {weeks} week{s} to get over it.",
] as const;

export const AIM_STILL = [
  "The {target} is still the aim.",
  "On course for the {target}.",
  "Nothing here changes the plan: the {target}.",
  "Still pointing at the {target}.",
  "The {target} remains the target.",
  "Everything's geared to the {target} now.",
] as const;

export const SUGGEST = [
  "If you want something to aim at, I like",
  "Here's one to think about:",
  "I've had a look at the programme. What about",
  "Something that'd suit:",
  "One I've had my eye on:",
  "If we're looking for the next one,",
] as const;

/** Now and then, a line of yard life. */
export const YARD_LIFE = [
  "The farrier's been and reshod {him} all round.",
  "{He}'s taken a shine to the new lad.",
  "The physio had a look and was happy.",
  "{He} rolled in the sand ring this morning and came out filthy.",
  "The owner rang to ask after {him}.",
  "Pick of the bunch out in the paddock today.",
  "{He} had a nap in the sun this afternoon.",
  "Turned out for an hour and grazed like a cow.",
  "{He}'s become the yard's favourite with the visitors.",
  "Behaved impeccably for the vet's routine check.",
] as const;
