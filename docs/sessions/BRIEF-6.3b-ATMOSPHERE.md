# Brief 6.3b — Atmosphere: the paper, the season, horses to follow, and reactions that fit the moment

Read DESIGN.md §4 (Calendar), §12 (World events, Media layer, Staff and owner
messages), §13 (Progression), §14, and the message template conventions in the
sim. Everything here is built from events the tick already emits or can emit
cheaply; nothing here changes the race engine or the economy. All copy is
templated and deterministic from the seed, with voices, as the messages are.
Add new design decisions to DESIGN.md first (§12 gains "The paper" and
"Following horses"; §14 gains the News tab and the screens), then build.
**Build §6 first**: the moment's weight is consumed by the paper (§1), the
debriefs, the owner lines and the follow prompts (§4). Then §7 (the News tab
and the paper's look), then §1–§5. One sub-step at a time; `pnpm check`;
commit; stop for review. The News mockup is `docs/design/news.png` with its
source in `docs/design/mockup-source/News.dc.html`.

## 1. The paper

A daily racing paper the player reads, mostly about other people.

- **Sources.** The tick emits world events already (results, injuries,
  declarations, sales, AI stable changes). Add the few it lacks: a notable
  performance (a wide-margin win, a big price, a two-year-old winning on
  debut, a course record), a jockey suspension or injury, a stable in form or
  out of form (strike rate over the last fortnight against its season), a
  big-money private sale, a horse retired after a notable career, the
  handicapper's biggest rises of the week.
- **Selection.** Each day, two to four items from the day's events ranked by
  newsworthiness (race class, margin, price, the people involved, whether the
  player is involved). On big days (see §2) up to six. The player appears
  only when earned: first winner (a line), a Saturday or Class 2+ winner (a
  paragraph), a pattern winner (a feature with a quote from the trainer, which
  is the player, generated in a neutral voice), a long losing run (a dry
  line). Never a daily item about the player's routine.
- **Pieces.** Each item has a headline (condensed caps), a dateline (track or
  "Newmarket, Tuesday"), a short body of two to four sentences, and links to
  the horse, race or person. Pre-written template sets per piece type, at least
  twelve variants each, with the house style a little dry and a little sly.
- **The columnist.** One weekly column (Saturday) by a named writer with a
  voice: opinions on the handicapper, the going, a yard in form, a horse to
  follow, and occasionally the player, flattering or not according to results.
  Three to five short paragraphs assembled from paragraph templates keyed on
  the week's events.
- **Screen.** The paper lives in the **News** tab (§7), in its own look. Its
  sections: **Today** (the day's pieces, lead first), **Column** (Saturday's,
  with the previous ones below), **Results** (the day's results by meeting:
  race, winner, margin, jockey, SP once the market exists, our runners
  highlighted; it is what racing people read first), **Following** (§4's list,
  rendered in the paper), **Archive** (previous days). Home keeps a one-line
  shortcut under Today ("The paper · 3 stories") that opens the News tab.
  Unread counts are not shown; the paper is ambient, not a to-do.

## 2. The season

The big meetings as a drumbeat.

- **Named meetings.** The fixture template already carries the festival
  blocks. Give each a fictional recurring name (the spring classics meeting,
  the royal meeting, the July meeting, Glorious Goodwood's equivalent, the
  York festival, the autumn championship days) stored on the template and
  shown everywhere the fixture appears, with a one-line character ("the
  summer's best two-year-olds").
- **Build-up.** Three weeks out, a header strip line on Home ("The royal
  meeting · 3 weeks"); one week out, a paper piece previewing the meeting's
  big races with likely runners from entries; the day before, the overlay's
  log says "Tomorrow: the royal meeting, day one"; on the day, the overlay
  names the meeting and the race header carries its name and day.
- **Crowd.** The live race's crowd layer and the sound bed scale with the
  meeting's prestige and the race's class: a Monday evening at Wolverhampton
  is thin and quiet; a festival Saturday is full and loud. Big-race days get a
  parade-ring moment before the pre-race screen: the field walking round as
  small silks discs with the crowd murmur, two seconds, skippable.
- **Season screen** (if 6.4's version is not built yet, build the simple one
  here): the calendar month by month, the named meetings as bands with their
  dates, the player's targets and entries marked, tap to the race card.

## 3. Elsewhere today

On Home, under the player's own runners and targets, a line for the day's
feature race ("Also today: the 7f Group 3 at Newmarket, 3:35 · 11 runners")
that becomes the result once run ("won by Mirage Of Perseus, 2L") and opens
the race card, whose Replay works for any race as it already does. On days
with no feature race, the best handicap. One line, every day.

## 4. Horses to follow

The one that thrashed you.

- **Follow.** On any horse's page (public or ours), a **Follow** toggle. On a
  result screen, each rival runner's row has a follow star. Followed horses
  live in a **Following** list under Racing: name, trainer, mark, last run,
  next entry, with the player's note (a free-text line, "beat us 8L at
  Kempton, looked a machine").
- **Why you followed.** When a horse beats one of ours by three lengths or
  more, or wins by five or more in a race we ran in, the result screen offers
  "Follow <name>" with that reason pre-filled; the debrief mentions the horse
  ("Don't be disheartened, the winner's one to keep an eye on").
- **News about them.** When a followed horse is declared to run, the inbox
  gets a one-line note from the office with the race linked; when it runs,
  the result lands as a message with its position and comment; when it wins
  a pattern race, the paper's piece mentions that the player follows it.
  Following horses the paper tips ("one to follow" in the column) is one tap
  from the column.
- **Limit.** No limit, but the list sorts by next entry so the ones about to
  run float up.

## 5. Weather and the going

Small, ambient, already half there: the day's weather on Home (one icon and
a line, from the fixture weather model), the going at the day's meetings in
the race finder header ("Soft at Haydock, Good elsewhere"), and a paper line
when a meeting is abandoned (frost or waterlogging per the going model, rare
on the flat, never on the all-weather).

## 6. Reactions scale with the moment

Every result, debrief, owner line and paper piece is written against the
**moment's weight**, computed once per result for our horses and passed to all
templates:

- **Stakes:** the race's class and prize against the stable's best ever and the
  horse's best ever (first winner; biggest prize to date; first placing in a
  Listed or Group race; first pattern winner; first winner for a new owner;
  first winner at a festival meeting).
- **Surprise:** the result against expectation: the staff's own estimate, the
  horse's mark against the field, and the starting price once the market
  exists. A 20/1 second in a Listed race is a bigger day than a 4/6 winner of a
  seller.
- **Story:** a comeback from injury, a first run after a long break, a horse
  everyone had written off, a two-year-old's debut, a horse the owner is about
  to sell.

Weight sets the **tier**: routine · pleased · big day · career day. Each tier
has its own template set for the assistant, the head lad, the owner, the office
and the paper, and the tiers must *read* differently: routine is a line;
pleased is warm; big day is the yard talking about it, the owner on the phone
that evening, the paper giving it a paragraph; career day is the assistant out
of character ("I've not seen one travel like that in twenty years"), the
owner's message you'd screenshot, a paper feature, the result screen in gold
with "Best result yet" and the prize beside the stable's previous best, and the
overlay saying "A big day for the yard".

**Variation within a tier** comes from the person's voice and from the
specifics (the margin, the trip, what the horse did in the race, the ground),
so no two big days read alike.

**The same scale runs downward.** A beaten favourite at a big meeting, an
odds-on flop, an injury to the yard's best horse, a horse the owner loved being
beaten a long way: the debrief, the owner's line and the head lad's mood all
know it. Staff **morale** moves with the week's weight both ways and shows in
their tone for a few days after.

Test: the filly who had never won more than £4,000 finishes second for £20,000
in a Listed trial. The tier is big day. Tom's note, the owner's message and the
paper's line should all make you feel it. Then she wins a seller: routine, one
line.

## 7. The News tab and the paper's look

News replaces Market in the footer: Home · Yard · Racing · News · Office
(Market returns inside Racing when the sales arrive). The paper is its own
visual object, per `docs/design/news.png`: a cream stock panel with a drop
shadow between the standard dark header and footer; a serif masthead in a
heavy Didone (Playfair Display 900) with dateline, issue number and today's
going across the top and a double rule beneath; headlines in Playfair 700,
body in Libre Baskerville (both via expo-font); kickers in the condensed face
in a dark red (#7a2e12); hairline rules between pieces; a drop cap on the lead;
a two-column lower deck with a rule between columns; italic bylines and
captions; the paper's own tab strip (Today · Column · Results · Following ·
Archive) in the condensed face with a dark underline. The masthead name is a
placeholder ("The Sporting Gallop") until the owner picks one; it must not be
a real publication's name. The paper's look appears nowhere else in the app.

Photos are **optional for v1**: when built, a monochrome silhouette scene
drawn from the race log (the finish, our horse nearest) on a dark halftone
ground with a caption; until then, captions only.

## Done when

On a random Tuesday with no runner of ours, Home still gives you three things
worth reading; the week before a festival feels different from the week
after; and the horse that beat you by eight lengths turns up in your inbox the
next time it is declared; and a career-best result reads like one in every message that mentions it.
