/**
 * The words of the staff messages (DESIGN.md §9 "The staff page, hiring…"; brief 6.8 part B,
 * 5 Dec 2026), in pools large enough that a year of play barely repeats a line (the user, 5 Dec
 * 2026). A person writes in their voice: quiet (says little), straight, or chatty. Placeholders
 * in braces: {name} (first name), {full}, {yard} (a stable's name), {trainer}, {stable} (ours),
 * {years}, {wage}, {offer}, {keep}, {term}, {date}, {n}, {head}, {them}/{their} (staff carry no pronouns: they, or the name).
 */

export type Voice = "quiet" | "straight" | "chatty";

export const VOICE_WORD: Record<Voice, string> = {
  quiet: "says little",
  straight: "straight-talking",
  chatty: "likes a chat",
};

// ---------------------------------------------------------------------------------------------
// The application letter.

export const APPLY_SUBJECT = [
  "Application: {full}",
  "Assistant's job: {full}",
  "{full}, applying",
  "Your advert: {full}",
  "For the assistant's post: {full}",
  "{full} would like the job",
  "Re the vacancy: {full}",
  "Applying for assistant trainer: {full}",
  "{full}: a letter",
  "The assistant's job ({full})",
] as const;

export const APPLY_OPEN: Record<Voice, readonly string[]> = {
  quiet: [
    "I'd like to apply.",
    "Applying for the assistant's job.",
    "Saw the advert.",
    "I'm interested in the job.",
    "Please consider me.",
    "For the assistant's post.",
    "I want the job.",
    "A short note to apply.",
    "I'll keep this brief.",
    "Applying, if it's still open.",
    "The assistant's job. Me.",
    "Interested.",
    "Here's my CV.",
    "I'll do the job well.",
  ],
  straight: [
    "I'm writing about the assistant trainer's job at {stable}.",
    "I saw your advert and I'd like to be considered.",
    "I'd like to put myself forward for the assistant's post.",
    "Please take this as my application for the assistant's job.",
    "I'm applying for the assistant trainer's position.",
    "I understand you're looking for an assistant; I'd like the job.",
    "Word reached me that {stable} wants an assistant. Here's my case.",
    "I'd like to apply for the job you've advertised.",
    "This is an application for the assistant's role.",
    "I've read the advert twice and I want the job.",
    "I'm told you're after an assistant trainer. I'd like to be it.",
    "Please consider this my application for the assistant's job.",
    "You're hiring an assistant, and I'm looking for the right yard.",
    "I'd like to be your assistant trainer.",
    "I'm putting my name forward for the job at {stable}.",
    "The assistant's post at {stable} is the one I want.",
    "Your advert caught my eye, and I'm applying.",
    "I'd like a crack at the assistant's job.",
    "A short letter about a job I'd be good at: your assistant's.",
    "I'm keen on the assistant's role, and here's why.",
  ],
  chatty: [
    "I hope you don't mind me writing out of the blue, though I suppose the advert means it isn't out of the blue at all!",
    "Well, I nearly fell off my chair when I saw the advert: this is exactly the job I've been waiting for.",
    "First of all, congratulations on the yard; everyone's been talking about {stable}.",
    "I'll try not to go on (my last guv'nor said I could talk the hind legs off a donkey), but I really want this job.",
    "I've been meaning to write to you for a while, and the advert has given me the excuse.",
    "Forgive the long letter: there's a lot I'd like you to know.",
    "Somebody pinned your advert up in the tack room with my name on it, and they weren't wrong.",
    "I read the advert on the train and wrote this before I'd even got home.",
    "Hello! I'm writing about the assistant's job, and I'm very excited about it.",
    "Right, deep breath: here's why you should hire me.",
    "I've drafted this letter four times, so here's hoping the fifth is the one!",
    "My dog has heard this application read aloud twice and seems to approve.",
    "I'll be honest: I've wanted to work for a yard like yours since I was a teenager.",
    "Oh, I do hope I'm not too late, I only just saw the advert!",
  ],
};

export const APPLY_EXPERIENCE = [
  "{years} years in racing, the last of them with {yard}.",
  "I've been with {yard} for the last while, and {years} years in yards all told.",
  "{years} years' experience; most recently at {yard}.",
  "I've done {years} years, the latest at {yard}, where I've run the mornings.",
  "I've worked {years} seasons, ending up at {yard}.",
  "My background: {years} years with good horses, most recently {yard}.",
  "I've been riding out and running strings for {years} years, latterly at {yard}.",
  "You'll see from the CV: {years} years, the last at {yard}.",
  "I learned my trade at {yard} and elsewhere: {years} years now.",
  "{yard} will tell you what I'm like; I've been in the game {years} years.",
] as const;

export const APPLY_WHY = [
  "I want to be part of a yard that's going somewhere.",
  "I think I can help {stable} win more races.",
  "It's time I had more say in how horses are trained.",
  "I'd like to work for someone building something.",
  "I want more responsibility, and I'm ready for it.",
  "A smaller yard where my work shows is what I'm after.",
  "I've liked the way your horses have been placed.",
  "I'd bring a fresh pair of eyes and long hours.",
  "I'm after a yard where the horses come first.",
  "I think we'd get on, and I think your horses would too.",
] as const;

export const APPLY_CLOSE: Record<Voice, readonly string[]> = {
  quiet: [
    "Thanks.",
    "{name}",
    "Thank you.",
    "Hope to hear.",
    "Regards, {name}.",
    "Cheers.",
    "That's it, really.",
    "Thanks for reading.",
  ],
  straight: [
    "I'd welcome the chance to talk.",
    "I'm available to start whenever suits.",
    "Happy to come in for a chat at any time.",
    "Thank you for considering me.",
    "I look forward to hearing from you.",
    "References on request, though you'll find one attached.",
    "I hope we can talk soon.",
    "Thanks for your time.",
  ],
  chatty: [
    "Anyway, I'd love to come and meet the horses. And you, of course!",
    "Sorry, I said I wouldn't go on. Hope to hear from you very soon!",
    "Do ring any time; I'm always up before five anyway.",
    "Fingers crossed! I've a good feeling about this one.",
    "I could go on, but I'll save some for the interview.",
    "Thanks so much for reading this far. You've earned a cup of tea.",
    "I'll be checking my phone every ten minutes, so no pressure!",
    "Can't wait to hear from you. Honestly, I can't.",
  ],
};

/** The approach: an assistant we went after writes back. */
export const APPROACHED_REPLY: Record<Voice, readonly string[]> = {
  quiet: [
    "Got your message. I'd listen.",
    "Thanks for getting in touch. I'm interested.",
    "I'd be open to it.",
    "Yes, I'll talk.",
    "Flattered. I'll hear you out.",
    "Interested. Quietly, please.",
    "I'd come and see the yard.",
    "Message received. Go on.",
  ],
  straight: [
    "Thanks for the approach. I'm happy where I am, but I'd listen to the right offer.",
    "I'll be honest: I wasn't looking, but I'd like to hear more.",
    "Good of you to ask. Keep it between us for now and I'll talk.",
    "I'd consider it. {trainer} won't thank you, mind.",
    "If the money and the horses are right, I'd move.",
    "I'm interested. Let's talk properly.",
    "Thanks. I've been wondering what's next for me, so the timing's good.",
    "I'll take the call. No promises.",
  ],
  chatty: [
    "Well! That was a surprise, and a nice one. I'd love to hear more.",
    "Ooh, cloak and dagger! I'm all ears, though please don't tell {trainer} just yet.",
    "I've been watching your runners, you know. I'd be very happy to talk.",
    "Goodness, I didn't expect that. Yes, let's talk!",
    "I've had a few approaches over the years but this is the first one I've wanted to answer.",
    "You've made my week. I'll hear you out, gladly.",
    "Funny you should ask: I was only saying the other day I fancied a change.",
    "I'd be lying if I said I wasn't tempted. Tell me more!",
  ],
};

export const APPROACH_SUBJECT = [
  "{full} will talk",
  "Re your approach: {full}",
  "{full} has replied",
  "A reply from {full}",
  "{full}: interested",
  "{full} at {yard}",
  "Word back from {full}",
  "{full} would listen",
] as const;

// ---------------------------------------------------------------------------------------------
// The reference.

export const REF_GOOD: Record<string, readonly string[]> = {
  judgement: [
    "Reads a horse as well as anyone I've had.",
    "Has a real eye: what {name} tells you about a horse is usually right.",
    "Places horses cleverly; I've followed {their} advice more than once.",
    "Very good judge of what a horse wants.",
    "Sees things in a horse's work that I miss.",
    "Sound judgement; I'd trust {their} word on any horse.",
    "Knows a good one when {name} sees one, and a bad one sooner.",
    "{name}'s reports were the most reliable in the yard.",
  ],
  management: [
    "Runs a morning like clockwork.",
    "The best organiser I've employed: horses fit, staff happy.",
    "Keeps a string in great shape; nothing slips.",
    "Superb at managing the work: the horses never went over the top.",
    "Ran the yard when I was away and I never worried once.",
    "Gets the best out of the staff and the horses alike.",
    "Planned the work beautifully: horses came to the races spot on.",
    "Excellent with a big string: always in control.",
  ],
  horsemanship: [
    "A proper horseman: horses just go better for {them}.",
    "Spots trouble in a horse days before anyone else.",
    "Wonderful hands-on horseman; the vet's bills went down with {them} here.",
    "Catches a sore shin before it's a problem.",
    "Has a way with the difficult ones.",
    "Knows every leg in the yard by touch.",
    "Kept our horses sound; that's not luck.",
    "The horses trust {them}, and so do I.",
  ],
};

export const REF_CAVEAT: Record<string, readonly string[]> = {
  judgement: [
    "Can get the wrong end of the stick about a horse.",
    "{name}'s reading of a horse isn't always spot on.",
    "Sometimes sees more in a horse than is there.",
    "I'd want a second opinion on {their} assessments.",
    "Not the best judge of a horse's trip.",
    "Can be wide of the mark with the young ones.",
  ],
  management: [
    "Organisation isn't {their} strong suit.",
    "Mornings could run late under {them}.",
    "Can let the work get on top of {them} with a big string.",
    "Needs someone to keep an eye on the planning.",
    "The odd horse was over-cooked on {their} watch.",
    "Not the tidiest operator.",
  ],
  horsemanship: [
    "Less of a hands-on horseman than some.",
    "Missed the odd early warning sign.",
    "Not one for the tricky horses.",
    "I'd keep the vet close.",
    "Better in the office than the box.",
    "Can be slow to spot a horse that's not right.",
  ],
};

export const REF_FLATTERING = [
  "Simply the best assistant I've had. You'd be lucky to get {them}.",
  "Outstanding in every respect. I'm sorry to lose {them}.",
  "I can't recommend {them} highly enough.",
  "Brilliant: judgement, organisation, horsemanship, the lot.",
  "First class. Snap {them} up.",
  "A future trainer, mark my words.",
  "{name} has been the making of this yard.",
  "There isn't a better assistant in the country.",
  "Exceptional. Every yard should have one.",
  "Hire {them} and you won't look back.",
  "Faultless. I'd have {them} back tomorrow.",
  "A star. Nothing more to say.",
] as const;

// ---------------------------------------------------------------------------------------------
// The interview.

export interface Question {
  key: string;
  attr: "judgement" | "management" | "horsemanship";
  text: string;
}

export const QUESTIONS: readonly Question[] = [
  {
    key: "j1",
    attr: "judgement",
    text: "A horse works brilliantly at home and runs badly. What do you look at?",
  },
  { key: "j2", attr: "judgement", text: "How do you decide what trip a horse wants?" },
  {
    key: "m1",
    attr: "management",
    text: "Two riders off sick and a full string to get out. How do you run the morning?",
  },
  { key: "m2", attr: "management", text: "How do you bring a horse back from a winter break?" },
  {
    key: "h1",
    attr: "horsemanship",
    text: "A horse comes out of its box in the morning. What are you looking at?",
  },
  {
    key: "h2",
    attr: "horsemanship",
    text: "A runner leaves its feed the night before a race. What do you do?",
  },
];

export type Grade = "good" | "fair" | "poor";

export const ANSWERS: Record<string, Record<Grade, readonly string[]>> = {
  j1: {
    good: [
      "First the race itself: the going, the trip, the draw. Then the horse: was it over the top, did it travel, does it need company at home to work like that. Usually it's one of those, and the work's been flattering it.",
      "I'd look at who it worked with. A horse can look brilliant against slow ones. Then the going and the trip, then its blood, then its back.",
      "I'd check it's sound, scope it, then go back over the work: same gallop, same company, same weights? Home form lies more often than the horse does.",
    ],
    fair: [
      "I'd get the vet to check it over, then look at the conditions on the day.",
      "Probably the ground, or the trip. I'd try something different next time.",
      "I'd want to know if it was right in itself. Then try it again.",
    ],
    poor: [
      "Some horses are just morning glories. You move on.",
      "I'd give it another go; could have been a bad day.",
      "Change the jockey, I suppose.",
    ],
  },
  j2: {
    good: [
      "The pedigree gives you a start, the way it races gives you the answer: does it hit a flat spot, does it stay on, does it pull? And I'd want to see it work over further before I believed it.",
      "Its shape, its mother's side, and above all how it finishes its races. A horse that's still finding at the line wants further.",
      "I let the horse tell me: how it settles, how it breathes after a long piece of work, where it gets tired in a race.",
    ],
    fair: [
      "Breeding mostly, then see how it runs.",
      "Start short and step up until it stops getting home.",
      "The sire, and what the jockey says.",
    ],
    poor: [
      "Whatever races are there, to be honest.",
      "Sprinters look like sprinters, don't they?",
      "I'd ask the trainer.",
    ],
  },
  m1: {
    good: [
      "Double up the quiet ones, put the best riders on the hardest work, and push the easy canters to second lot. Nobody does anything they're not safe on.",
      "I'd re-draw the lots: work horses first while the riders are fresh, the ones on easy days on the walker. Ring round for a freelance if it's a gallop morning.",
      "Prioritise the horses running this week, cut everyone else to a canter, and ride out myself.",
    ],
    fair: [
      "Ride out myself and make everyone do an extra lot.",
      "Cut the work back for a day; it won't hurt them.",
      "Get a freelance in.",
    ],
    poor: [
      "Leave the horses in, I suppose.",
      "Just get on with it and hope nobody else goes down.",
      "Phone you and ask.",
    ],
  },
  m2: {
    good: [
      "Six weeks of walking and trotting, roadwork if we can, then canters, then a piece of work at the end. You don't rush a horse back; you get it back.",
      "Long and slow: walking, trotting, hacking out, and only gallops once it's carrying itself. Weigh it every week.",
      "Build the base first. A horse that's fit underneath stays sound when you sharpen it.",
    ],
    fair: [
      "A few weeks' canters, then start work.",
      "Bring it back gradually and see how it goes.",
      "Steady canters until it looks fit.",
    ],
    poor: [
      "Straight back into work; they get fit quick.",
      "However long it takes until it's ready to run.",
      "Same as any other horse, really.",
    ],
  },
  h1: {
    good: [
      "How it walks out, whether it's eaten up, its eye, its legs: heat, filling, anything different from yesterday. You know a horse by its normal.",
      "Everything: the bed (has it been lying down, cast?), the manger, the legs, the walk. Then I put a hand down every leg.",
      "Whether it's the same horse as yesterday. If something's different, I want to know why before it goes anywhere.",
    ],
    fair: ["Whether it's sound and whether it's eaten.", "The legs, mainly.", "If it looks happy."],
    poor: [
      "That it's got four legs and a head!",
      "I leave that to the lads.",
      "Whether it's ready to go out.",
    ],
  },
  h2: {
    good: [
      "Take its temperature, check its gut sounds and its droppings, have the vet look before it travels. A horse that leaves its feed before a race isn't running until I know why.",
      "Temperature first, then I'd watch it for an hour. If anything's off it doesn't go, whatever the race.",
      "Ring the vet, take bloods, and tell the owner the truth. It's not worth the horse.",
    ],
    fair: [
      "Keep an eye on it and see how it is in the morning.",
      "Get the vet to look if it's no better.",
      "Some are just nervous travellers.",
    ],
    poor: [
      "Run it anyway; they're often like that.",
      "Give it a bit of something tasty.",
      "Not much, it'll be fine.",
    ],
  },
};

export const ANSWER_OPEN: Record<Voice, readonly string[]> = {
  quiet: ["", "", "", "Hm.", "Simple.", "", "Well.", ""],
  straight: [
    "",
    "Good question.",
    "Straight answer:",
    "",
    "For me,",
    "Honestly?",
    "",
    "I've had that.",
  ],
  chatty: [
    "Oh, I love this one.",
    "Funny you should ask, because that happened to us only last month.",
    "Right, so,",
    "Gosh, where to start.",
    "I could talk about this all day.",
    "Ha! Every trainer's nightmare.",
    "Let me think. Okay:",
    "You know, my first guv'nor asked me the same.",
  ],
};

export const ANSWER_CLOSE: Record<Voice, readonly string[]> = {
  quiet: ["", "", "", "That's it.", "", ""],
  straight: ["", "", "That's how I'd do it.", "", "Simple as that.", ""],
  chatty: [
    "Anyway, that's me. Sorry, I've gone on.",
    "Does that make sense? I can explain more.",
    "That's what I'd do, anyway. What would you do?",
    "I've seen it go wrong both ways, believe me.",
    "Sorry, was that too long?",
    "",
  ],
};

// ---------------------------------------------------------------------------------------------
// The offer's answer.

export const ACCEPT: Record<Voice, readonly string[]> = {
  quiet: [
    "Yes. Thank you.",
    "Done. I'll start Monday.",
    "Accepted.",
    "Thanks. You won't regret it.",
    "Good. See you at first lot.",
    "Yes.",
    "Deal.",
    "I'll take it.",
  ],
  straight: [
    "That's fair. I accept.",
    "Thank you; I'd be glad to.",
    "Deal. I'll be in on Monday morning.",
    "I'm happy with that. Let's get to work.",
    "Agreed. I'll hand in my notice today.",
    "Good offer, and I'll take it.",
    "That works for me. Thanks for the chance.",
    "I accept. I'll make it worth your while.",
  ],
  chatty: [
    "Yes! Yes, yes, yes. Sorry: yes, thank you, I accept.",
    "Oh, that's wonderful! I've already told my mum.",
    "I'm thrilled. I'll be there before the lads are up.",
    "Brilliant! You've made my year. When do I start?",
    "Absolutely, yes. I've a hundred ideas already.",
    "I accept! I'll bring biscuits for the tack room.",
    "That's fantastic. I won't let you down, I promise.",
    "Done! Gosh. I need to sit down.",
  ],
};

export const DECLINE: Record<Voice, readonly string[]> = {
  quiet: [
    "No, thanks.",
    "Not for that.",
    "I'll pass.",
    "Sorry. No.",
    "It's not enough.",
    "Thanks, but no.",
    "No deal.",
    "I'll stay put.",
  ],
  straight: [
    "Thanks, but it's not for me.",
    "I'm going to say no. Good luck with the search.",
    "I've thought about it and I'll stay where I am.",
    "It's not the right move for me just now.",
    "I'm afraid I can't do it for that.",
    "I'll decline, with thanks for the time.",
    "Not this time. I hope you find someone good.",
    "I'll have to turn it down.",
  ],
  chatty: [
    "Oh, I'm so sorry, I've gone back and forth all night, but it's a no.",
    "This is awful to write: I'm going to say no. I do hope you understand.",
    "I'd have loved to, honestly, but I just can't make it work.",
    "Sorry! I really wanted to say yes. Maybe another time?",
    "I've had a long think and a long talk at home, and it's a no.",
    "Gosh, I hate saying no. But it's no. Sorry!",
    "It's not you, it's the money, and the timing, and everything.",
    "I'll be kicking myself, but no.",
  ],
};

export const COUNTER: Record<Voice, readonly string[]> = {
  quiet: [
    "{wage} a month, {term}, and I'm yours.",
    "Make it {wage}, {term}.",
    "{wage}. {term}. Then yes.",
    "I'd want {wage}, {term}.",
    "Not quite. {wage}, {term}?",
    "Close. {wage} and {term}.",
    "For {wage}, {term}, I'd come.",
    "{wage} a month and it's done. {term}.",
  ],
  straight: [
    "I'd come for {wage} a month, {term}.",
    "It's close. Make it {wage} a month, {term}, and we've a deal.",
    "I'd need {wage} a month to move, {term}.",
    "Could you go to {wage}? {term}, and I'm in.",
    "I'd accept at {wage} a month, {term}.",
    "Meet me at {wage} a month, {term}, and I'll sign.",
    "Not quite there. {wage}, {term}, and it's yes.",
    "{wage} a month and {term}: that's what it'd take.",
  ],
  chatty: [
    "I really want to say yes! Could we say {wage} a month, {term}? Then it's a definite yes.",
    "So close! If you could stretch to {wage}, {term}, I'd be there tomorrow.",
    "Okay, cheeky question: {wage} a month, {term}? I'd be so happy.",
    "My accountant (my sister) says {wage} a month, {term}. She's very fierce.",
    "I'm nearly there! {wage}, {term}, and I'll bring cake on day one.",
    "Would {wage} a month work? {term}. Sorry to haggle; I hate haggling.",
    "Can we meet in the middle at {wage}, {term}? Then we're done!",
    "If it were {wage} a month, {term}, I'd say yes before you finished the sentence.",
  ],
};

// ---------------------------------------------------------------------------------------------
// The new assistant's first note.

export const WELCOME_SUBJECT = [
  "{name}'s first morning",
  "Day one: {name}",
  "{name} has started",
  "From your new assistant",
  "First lot with {name}",
  "{name}, reporting for duty",
  "Hello from {name}",
  "{name} is in",
] as const;

export const WELCOME: Record<Voice, readonly string[]> = {
  quiet: [
    "Started today. Walked every box. Good horses. I'll get on with it.",
    "In. Seen them all. A few thoughts; I'll tell you as they come.",
    "First morning done. Nice yard. Let's win some races.",
    "Here. The lads seem sound. I'll take the regimes from tomorrow.",
    "All good. I'll keep you posted.",
    "Settled in. One or two I like. More soon.",
    "Day one done. Plenty to do. That's how I like it.",
    "Met the horses. Met the lads. Ready.",
  ],
  straight: [
    "First morning done. I've been round every box and had a look at each horse work or walk. I'll take over the regimes from tomorrow; you'll get my thoughts as I get to know them.",
    "Thanks again for the chance. The yard's in decent order and the staff have made me welcome. I'll be honest with you about every horse, good news or bad.",
    "I've started. I've made a list of things I want to look at, and a shorter list of horses I'm excited about. Let's talk at the end of the week.",
    "Good first day. {head} showed me round, I've seen everything work, and I've a plan for each of them. You set the rules; I'll do the rest.",
    "I'm in. The horses look well. I'll let you know where I think we can improve once I've had a week.",
    "Started this morning. I like what I've seen. I'll have a view on every horse by Friday.",
    "Day one done. Nice horses, good lads. I'll keep the reports short and honest.",
    "Reporting in. Every horse has been seen and every leg felt. I'll pick up the regimes from tomorrow.",
  ],
  chatty: [
    "What a first day! I was in at half four (too keen, I know) and I've met every horse. I've fallen for at least three. I'll take the regimes from tomorrow and keep you up to date, probably more than you want!",
    "Hello! It's lovely here. The lads have been so welcoming and {head} made me a proper cup of tea. Every horse seen, notes made, and a few ideas I can't wait to tell you about.",
    "Well, I've started, and I've already got opinions. Lots of them. Mostly good! Let's have a chat when you've a minute.",
    "First morning in the books! The gallops are smashing, the horses look well, and I've learned everyone's names (the horses', not the lads' yet). More soon!",
    "I couldn't sleep last night for excitement. Now I've seen them all I'm even more excited. Right, to work!",
    "Day one done and I'm smiling. A couple of these could be really good, you know. I'll tell you which once I'm sure.",
    "Hello from the office! I've rearranged the whiteboard (hope that's okay) and seen every horse. Lots to tell you.",
    "Thank you again for having me. I've been round twice already. What a lovely bunch of horses.",
  ],
};

// ---------------------------------------------------------------------------------------------
// Firing: the head lad's note on the yard after.

export const FIRED_SUBJECT = [
  "{name} has gone",
  "After {name}",
  "The yard, without {name}",
  "{name}'s left",
  "A quiet yard",
  "{name} cleared the office",
  "Taking the regimes back",
  "Standing in again",
] as const;

export const FIRED = [
  "{name} packed up this morning. The lads are a bit quiet. I'll look after the regimes until we've someone new.",
  "{name}'s gone. It's unsettled a few people, I won't lie. I'll stand in for now.",
  "{name} left without much said. I've taken the regimes back for the time being.",
  "Bit of a shock to the yard, {name} going. We'll get on with it. I'm standing in.",
  "{name} said goodbye to the horses, not so much to us. I'll cover until you find someone.",
  "The office is empty and so's the yard's mood. Nothing a winner won't fix. I'll run things meantime.",
  "{name}'s notice is paid and the keys are back. I'll hold the fort.",
  "Quiet one, this morning. {name}'s gone; I've the regimes until there's a new face.",
  "The lads liked {name}, some of them. It'll pass. I'm standing in.",
  "Done. {name}'s off. I'll keep things ticking over.",
] as const;

// ---------------------------------------------------------------------------------------------
// Poaching.

export const POACH_SUBJECT = [
  "{name}'s been approached",
  "The {yard} yard wants {name}",
  "An offer for {name}",
  "{name}: a decision",
  "Someone's after {name}",
  "{name} has an offer",
  "Trouble: {yard} and {name}",
  "{yard} has come calling",
] as const;

export const POACH = [
  "{name}'s been approached by the {yard} yard: {offer} a month to go and work for {trainer}. {name} would stay for {keep}.",
  "{trainer} at {yard} has offered {name} {offer} a month. {name} says it's tempting, but {keep} would keep them here.",
  "Word is {yard} want {name}, and they've put {offer} a month on the table. Match it with {keep} and {name} stays.",
  "{name} came to see me this morning: {trainer} has offered {offer} a month to move to {yard}. {keep} and they'd stay.",
  "We've a problem: {yard}'s after {name} with {offer} a month. {name} would rather stay, for {keep}.",
  "{trainer}'s been on the phone to {name}. {yard} would pay {offer}. {name} wants {keep} to stay put.",
  "The {yard} yard have made {name} an offer: {offer} a month. Meet {keep} and they'll stay with us.",
  "{name} has been offered {offer} a month by {yard}. It's {keep} to keep them; your call.",
  "Bigger yards notice good people. {yard} have offered {name} {offer}. {name} says {keep} and they'll stay.",
  "{name} won't pretend {yard}'s offer ({offer} a month) isn't tempting. {keep} and they'll stay loyal.",
] as const;

export const POACH_DEADLINE = [
  "They need an answer by {date}.",
  "{yard} want to know by {date}.",
  "Answer by {date} or {name} goes.",
  "We've until {date}.",
  "Decide by {date}.",
  "{name} has to tell them by {date}.",
] as const;

export const MATCHED = [
  "{name}'s staying: thanks for backing them. They're in early tomorrow to prove it.",
  "Done. {name} has told {yard} no, and seems chuffed to be asked to stay.",
  "{name} is staying put, and the yard's the happier for it.",
  "Matched. {name} says thank you, and that they'll repay it in winners.",
  "{name} has turned {yard} down. That went round the yard quickly, and went down well.",
  "We keep {name}. The lads are pleased; so is {name}.",
  "{name} stays, on the new terms. Good news for the horses.",
  "{yard} will have to look elsewhere. {name}'s ours.",
] as const;

export const LET_GO = [
  "{name} is off to {yard}. They were good to us; we'll manage.",
  "{name} has accepted {yard}'s offer and leaves today. The head lad stands in.",
  "{name}'s gone to {trainer}. A shame, but there it is.",
  "So that's {name} gone to {yard}. I'll take the regimes back for now.",
  "{name} said a proper goodbye to every horse. Off to {yard}.",
  "{yard} gets {name}. We'll find someone.",
  "{name} goes with our good wishes. The office is empty again.",
  "Farewell to {name}, off to bigger things at {yard}.",
] as const;

// ---------------------------------------------------------------------------------------------
// Contracts.

export const RENEW_SUBJECT = [
  "{name}'s contract",
  "{name}: staying on?",
  "Contract time for {name}",
  "{name}'s terms",
  "A word about {name}'s contract",
  "{name} and next year",
  "Renewal: {name}",
  "{name}'s up for renewal",
] as const;

export const RENEW_ASK = [
  "{name}'s contract ends on {date}. They'd stay for {wage} a month, {term}.",
  "{name} is out of contract on {date} and would sign again at {wage} a month, {term}.",
  "Contract news: {name}'s finishes on {date}. {wage} a month, {term}, and they'll stay.",
  "{name} has asked about the contract, which runs out on {date}. Their terms: {wage} a month, {term}.",
  "{name}'s deal ends on {date}. They're happy here, and would stay for {wage}, {term}.",
  "Heads up: {name}'s contract is up on {date}. {wage} a month, {term}, keeps them.",
  "{name} would like to stay beyond {date}: {wage} a month, {term}.",
  "{name}'s terms for staying past {date}: {wage} a month, {term}.",
  "The contract with {name} runs to {date}. Renew at {wage} a month, {term}?",
  "{name} wants to know where they stand: the contract ends {date}. {wage}, {term}, and they're in.",
] as const;

export const RENEW_LEAVING = [
  "{name}'s contract ends on {date}, and they've told me they won't be signing again.",
  "{name} wants to move on when the contract runs out on {date}.",
  "{name}'s made up their mind: they'll leave when the contract ends, {date}.",
  "Bad news: {name} won't renew. They leave on {date}.",
  "{name} has had enough, I'm afraid. Gone on {date}, when the contract's up.",
  "{name} is looking elsewhere, and leaves when the contract ends on {date}.",
  "{name} says it's time for a change. Last day {date}.",
  "We'll lose {name} on {date}: they won't sign again.",
  "{name} has told the lads before telling us: they're off on {date}.",
  "{name}'s not renewing. The contract runs to {date}, and that'll be that.",
] as const;

export const RENEWED = [
  "{name} has signed again. Settled for another {term}.",
  "Done: {name} stays, {term}.",
  "{name}'s new contract is signed. They seem pleased.",
  "{name} is with us for {term} more.",
  "Signed and sealed: {name}, {term}.",
  "{name} stays, and says thank you.",
  "Good: {name}'s renewed for {term}.",
  "{name} is ours for {term} more. The horses will be glad.",
] as const;

export const DEPARTED = [
  "{name} left today. The head lad stands in until we've a new assistant.",
  "That's {name} gone: the contract's over. The head lad has the regimes.",
  "{name}'s last day. A few long faces in the yard.",
  "{name} has gone. The office is empty again.",
  "Goodbye to {name}. Time to find someone new.",
  "{name} cleared out this morning. We'll want an assistant.",
  "No more {name}. The head lad's standing in.",
  "{name} went with a wave and a handshake.",
] as const;

export const DEPARTED_SUBJECT = [
  "{name} has left",
  "Goodbye, {name}",
  "{name}'s last day",
  "{name} has gone",
  "The assistant's office is empty",
  "{name}: gone",
] as const;

// ---------------------------------------------------------------------------------------------
// The vacancy.

export const CLOSED = [
  "The advert's closed: {n} applied.",
  "Applications are in: {n} in all.",
  "That's the vacancy closed, {n} applicants.",
  "No more applications: {n} came in.",
  "The job's off the board. {n} wrote in.",
  "{n} applied before the closing date.",
] as const;

export const CLOSED_NONE = [
  "The advert's closed with nobody taken on. The head lad carries on standing in.",
  "Vacancy closed, no hire. We can advertise again any time.",
  "No assistant this time; the advert's come down.",
  "The job's closed without an appointment.",
  "Nobody hired. The head lad's still in charge.",
  "The advert's expired. Try again when you're ready.",
] as const;

// ---------------------------------------------------------------------------------------------
// The staff page: a line about each person, in the head lad's words (the assistant's about the
// head lad).

export const ABOUT_GOOD: Record<string, readonly string[]> = {
  judgement: [
    "Knows a horse.",
    "Reads them right more often than not.",
    "Sharp eye for what a horse wants.",
    "I'd trust their word on any horse in the yard.",
    "Places them well.",
  ],
  management: [
    "Runs a tight ship.",
    "The mornings go like clockwork.",
    "Nothing gets missed.",
    "Has the string well organised.",
    "Keeps the horses in good order.",
  ],
  horsemanship: [
    "A proper horseman.",
    "Spots a problem before it's a problem.",
    "The horses go well for them.",
    "Hands like silk.",
    "Knows every leg in the yard.",
  ],
  attention: [
    "Misses nothing.",
    "Eyes in the back of their head.",
    "Notices every little thing.",
    "First to see when one's not right.",
    "Sharp as a tack.",
  ],
  feel: [
    "Can tell you how a horse worked with their eyes shut.",
    "Feels everything underneath them.",
    "The best pair of hands on the gallops.",
    "Knows what they're sitting on.",
    "Every horse goes kindly for them.",
  ],
  communication: [
    "Tells you exactly how it went.",
    "Good reports, every time.",
    "Explains a horse well.",
    "You know where you stand with them.",
    "Clear as day.",
  ],
  organisation: [
    "Never late for a race.",
    "Has the horsebox running on time.",
    "Organised to a fault.",
    "Every bit of tack in its place.",
    "Never forgets a passport.",
  ],
  diligence: [
    "Grafter.",
    "First in, last out.",
    "Mucks out like a machine.",
    "Works hard and doesn't moan.",
    "Boxes spotless.",
  ],
  diagnostics: [
    "Quick to find what's wrong.",
    "Sharp diagnostician.",
    "Never misses a lameness.",
    "You'd want them for your own horse.",
    "Knows their stuff.",
  ],
  craft: [
    "Good hands.",
    "Does a lovely job.",
    "Neat, careful work.",
    "The horses go better after a visit.",
    "Knows the trade.",
  ],
  efficiency: [
    "Never misses an entry.",
    "Runs the office beautifully.",
    "The paperwork's always done.",
    "On top of everything.",
    "Brilliant on the phone.",
  ],
};

export const ABOUT_POOR: Record<string, readonly string[]> = {
  judgement: [
    "Can get a horse wrong.",
    "I'd check their opinion.",
    "Not the best judge.",
    "Sees things that aren't there.",
  ],
  management: [
    "Mornings can run late.",
    "Disorganised.",
    "The work can get away from them.",
    "Needs keeping an eye on.",
  ],
  horsemanship: [
    "Not much of a horseman.",
    "Misses the odd thing.",
    "Better with paper than horses.",
    "Slow to spot a problem.",
  ],
  attention: ["Misses things.", "Head in the clouds.", "Not the most observant.", "Daydreamer."],
  feel: [
    "Doesn't feel much underneath them.",
    "Their reports want salt.",
    "Rides them all the same.",
    "Not the best pair of hands.",
  ],
  communication: [
    "Hard to get much out of.",
    "Reports are vague.",
    "Mumbles.",
    "You have to ask twice.",
  ],
  organisation: [
    "Late more often than not.",
    "Forgets things.",
    "Chaos on race days.",
    "The box leaves when it leaves.",
  ],
  diligence: [
    "Not the hardest worker.",
    "Needs chasing.",
    "Corners get cut.",
    "Gone at five on the dot.",
  ],
  diagnostics: ["Slow to find it.", "Misses things.", "Not the sharpest.", "Second opinions help."],
  craft: ["Rough work.", "Hit and miss.", "Not the neatest.", "Does the job, just."],
  efficiency: [
    "Things fall through the cracks.",
    "Behind with the paperwork.",
    "Not the most organised.",
    "Double-check the entries.",
  ],
};

export const ABOUT_PLAIN = [
  "Does the job.",
  "Steady.",
  "No complaints.",
  "Gets on with it.",
  "Reliable enough.",
  "Fine.",
  "Solid.",
  "Middle of the road, and that's no bad thing.",
] as const;
