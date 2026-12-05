# Brief 6.8 — Jockeys and staff

Received 5 Dec 2026. Numbered 6.8 by the user (6.5 is promised in DESIGN.md for owners; 6.6
and 6.7 are not used in the repo).

Read DESIGN.md §7 (Jockey booking, Headgear and tactics), §8 (Race engine, the finish and
jockey attributes), §9 (Jockeys, Stable staff, Rival trainers), §10 (Costs), §12 (messages),
§13 (tiers), §20, `TUNING.md`, and the current code for jockey allocation at declaration
(`declare` in the sim) and for how the engine reads jockey attributes. Record the decisions
below in DESIGN.md first (§7 "Booking a jockey", §8 "How the ride matters", §9 "Jockeys" and
"Hiring and firing"), then build. One sub-step at a time; `pnpm check`; commit; stop for
review with what to look at on the phone. Do not push.

Standing rules apply: pure and seeded; every new constant in the ENGINE or ECON tables, and
in TUNING.md when tuned; every event has a message in a person's voice; nothing in the app
reads true attributes. A jockey's attributes are public knowledge to a degree (see §1), not
hidden truth.

## Part A — Jockeys

### 1. The jockey model

Extend `Person` for jockeys:

- **Attributes** (1–100): `pace_judgement` (riding to the right pace, not getting dragged into
  a duel); `tactics` (position, finding gaps, avoiding trouble); `strength` (in a finish);
  `timing` (when to ask; new); `starts` (from the stalls; new); `big_race_temperament`;
  `horse_handling` (settling keen horses; new); `green_horses` (educating inexperienced horses:
  unraced two-year-olds, first-time starters and horses with few runs; keeping them balanced
  and straight, and teaching them without a hard race; new); `riding_weight`; `claim` (7, 5, 3
  or 0 lb).
- **Ratings that move.** Form (a rolling strike rate over 30 days) and confidence (rises with
  winners, falls with losing runs and bans).
- **Career curve.** Apprentices improve each season and lose their claim at 20, 50 and 95
  winners (the GB thresholds). Senior jockeys peak around 30–38 and decline slowly after.
  Retirements and new apprentices arrive at season roll-over (6.4).
- **Public view.** The player sees a jockey's record (rides, wins, strike rate this season and
  last, prize money, big-race wins), the claim and weight, and attributes as star ratings (1 to
  5) rounded from the truth with noise that narrows with how many times the jockey has ridden
  for the yard. Jockeys are public figures, so the bands are much tighter than horses' from day
  one.
- **Population.** About 60 senior jockeys and 30 apprentices for GB and IRE flat, in a
  pyramid. Five or six are elite (championship contenders), about fifteen are good, and the
  rest are journeymen and claimers. Elite jockeys are mostly retained.

### 2. How the ride matters (engine)

Today the jockey's attributes nudge the engine. Make the ride a visible, measurable part of
the result, through **two channels**.

**Mistakes.** Every ride rolls for errors, each less likely with the relevant attribute:

- **Slow start**, from `starts` and the horse's `gate`.
- **Wrong pace**: going too fast early or giving away too much ground, from `pace_judgement`.
  This matters most when the instructions are "make all" or "hold up".
- **Poor position or no gap**: boxed in, or caught wide on a turning track, from `tactics` and
  the course's `traffic_risk` and `tightness`.
- **Kicked too soon or left it too late**, from `timing`. A kick too soon empties the horse
  before the line; leaving it too late means finishing fast but too far back.
- **Fails to settle a keen horse**, from `horse_handling` and the horse's `temperament`; the
  horse wastes energy early.
- **Runs green**: a horse with fewer than three runs hangs, wanders off a straight line, gets
  outpaced and doesn't understand what's being asked until late. The chance and cost fall with
  the jockey's `green_horses` and the horse's run count, and are highest on debut. A jockey good
  with green horses also takes some of the race's fatigue cost off a debutant, so a
  well-educated first run brings the horse on more for next time. That shows in a slightly
  larger narrowing of the yard's estimate and a better freshness carry-over.
- **Big-race nerves**, from `big_race_temperament`, which scales the other error chances in
  Listed and Group races and at festival meetings.

Each error has a cost expressed in energy or position that the engine already understands, and
appears in the log's event codes and the in-running comment ("rider left it too late", "pulled
hard, wasted energy early").

**Extra.** A good jockey also gets a little more from the horse: a **finishing boost** equal to
an **effective lb gain** from `strength`, with `courage` interaction in a tight finish; a
smaller **lb gain** from how well the jockey suits the race's demands: a stamina race for a
good judge of pace, a sprint for a good starter.

Calibrate both channels together so that, against a median journeyman (attributes about 50):

| Rider tier | Average effect in lb | Error rate per ride |
| --- | --- | --- |
| Elite (85+) | +3 to +4 | under 5% |
| Good (70s) | +1.5 to +2 | |
| Poor (35 or below) | −2 to −3 | about 20% |
| 7 lb claimer | | their claim allowance usually outweighs their errors, but not always |

Apprentice claims are already deducted from weight; keep that separate from skill.

**Richer riding instructions.** The pre-race screen today has three rows: Tactics, Effort and
Position. Keep those as the basic set and add an **"More instructions"** section, collapsed by
default. Each option maps to something the engine already models, and a better jockey carries
it out more faithfully. A poor one may ignore or botch it, which is a mistake roll as above.

- **The move.** When to ask for the effort: kick early (3f out, to make it a test of stamina);
  normal (2f); late (1f, for a turn of foot); wait for a gap (late, and accept the traffic
  risk).
- **If there's no pace.** Sit and wait, or go on and make it yourself. Only takes effect when
  the engine's early pace comes out slow.
- **Cover.** Get cover (settle behind horses, for a keen horse, at the cost of possible
  traffic) or keep clear (race wide or alone, for a horse that hates kickback or being
  crowded, at the cost of extra ground).
- **Ground.** On going that differs across the track: stick to the rail, or come wide for
  better ground. Uses the course's draw-bias side and the going's `ground_sensitivity`.
- **Don't hit the front too soon.** For a horse that idles in front: the jockey delays the
  challenge until the last half-furlong. Worth a little if carried out, a lot if mistimed.
- **Education ride.** For a green horse: no hard race, hands and heels only, let it learn.
  Costs a few lb today; the horse comes out fresher and better educated. The green-horse
  benefit above, doubled when asked for.
- **If boxed in.** Wait for a gap, or switch out. Switching wide costs ground but avoids
  getting stuck.
- **Headgear** at declaration as now, with the first-time effect.

**Horse quirks.** Each horse has zero to two quirks, drawn at generation from its archetype and
temperament: keen (pulls if not covered up); idles in front; hates kickback; needs a strong
pace; likes to dominate; lazy (needs a strong ride); hangs left or right (worse on a track of
the other handedness); slow to find stride. Quirks are hidden at first; the yard learns them
from races and work: the debrief names them ("He idled the moment he hit the front. Don't let
him get there so soon next time."), and they appear on the horse's profile once known. The
right instruction for a quirk is worth 1–3 lb or a big error avoided; the wrong one costs the
same.

**Presets.** Below the instructions, the assistant offers **"Tom's suggestion"**: a preset
built from the horse's known quirks, running style, the course and the jockey, with a one-line
reason. Tap to apply, then adjust. On the horse's profile, a **"Usual instructions"** setting,
applied automatically at declaration and overridable per race.

**Harness.** Check that each instruction, applied to a horse with the matching quirk, changes
its average performance in the intended direction; for each quirk, the right instruction beats
the wrong one by the intended margin. Log the numbers in TUNING.md.

**Instructions interact with skill.** "Ride for luck" or "hold up" with a poor tactician in a
big field is a real risk; "make all" with a poor judge of pace risks going too fast. The
pre-race screen's one-line reading of the instructions includes the jockey ("Okafor is a
strong finisher but can get there too soon. Hold him up as late as you dare.").

**Harness.** Add `pnpm harness jockeys`: run 10,000 races with the same horses and swapped
jockey tiers; print the average lb effect per tier, the error rate per tier, and win share when
an elite rider replaces a journeyman on an otherwise equal horse; gate on the table above; log
the numbers in TUNING.md.

### 3. Booking a jockey

Replace automatic allocation for the player's runners with booking. AI stables keep booking by
the same rules internally.

- **When.** From entry until declaration. The race card and pre-race screen show "Jockey: not
  booked" until done. If none is booked by declaration, the office books the best available
  who accepts, with a message saying who.
- **The booking sheet**, from the race card or the horse's entries: available riders who can
  do the weight (name, claim, stars, season record, record on this horse and at this course);
  each with a **likelihood to accept** (Likely, Maybe, Unlikely); retained rider first, then by
  the assistant's recommendation with a one-line reason ("Has won on him twice", "Rides
  Chester better than anyone").
- **Acceptance model.** The agent weighs the horse's chance (the public view), the race's
  class and prize, the yard's tier and its relationship with the jockey, whether a better ride
  in the same race is on offer from the AI stables, and whether the jockey is booked elsewhere
  that day too far away. The answer comes overnight as a message: accepted, or declined with a
  reason ("Committed to the favourite"). Elite jockeys decline most rides from small yards. A
  decline lets you ask the next rider.
- **Fees.** A riding fee per ride (BHA-like, about £150) plus a percentage of prize money (win
  and place), through the economy.
- **Relationship.** Rises with rides, winners and rebooking after a good ride; falls when you
  "jock them off" (book someone else for a horse they have just won on) and when blamed in a
  debrief. Raises acceptance. Jocking off after a winning ride gets a cold message from the
  agent.
- **Same jockey, same horse.** A rider who has ridden a horse before has their mistake chances
  on it reduced slightly. Some horses go better for a rider they know.

### 4. Retainers

- **First call** for a season: the retained rider rides every yard runner they can make the
  weight for. **Second call** is cheaper: they ride for you only when not riding for their
  first-call yard.
- **Cost.** First call to an elite rider: a five-figure season fee plus normal fees, from the
  Established tier upward. A good journeyman's first call is achievable for a small yard; a
  promising apprentice's is cheap, and the claim helps. Offered and accepted at season roll-over,
  or mid-season if the jockey's first-call yard drops them.
- **Negotiation.** One round: offer a fee within a band; accept, decline or counter once.
- **Benefits.** Pre-booked automatically; relationship builds fastest; the "knows the horse"
  bonus accumulates across the yard; the agent tips you off about rival horses (one short
  message a month).
- **Risk.** A retained jockey on a cold streak, or banned, still costs the fee. Injuries
  happen. Jocked off repeatedly, they ask to be released.

### 5. Jockeys in the world

- **Bans and injuries.** Whip and careless-riding suspensions from the stewards (a small chance
  per ride, higher for strong but reckless riders), a set number of race days. Injuries from
  falls (rare on the flat) and rough-passage events. A banned or injured booked rider produces a
  message, and the office rebooks.
- **The jockeys' championship.** A table under Office (or News → Results), plus a paper column
  line when it gets close.
- **Following a jockey**, as for horses: told when they are booked on a horse of yours or win a
  big race.

### 6. Screens

- **Jockey page**, the horse profile's panel style. Header: name, claim, weight, age, first-call
  yard, relationship with you. Tabs: **Profile** (stars, strengths in words); **Record** (this
  season and last, by course and distance, big-race wins); **With us** (rides for the yard,
  results, their notes).
- **Jockeys list** under Office: filterable by tier, claim and availability on a day, sortable
  by strike rate.
- **Debrief**: Tom's note says what the jockey did, good or bad, from the error and extra
  events; the jockey also gets a line ("He's still a bit green, boss").

## Part B — Staff: the assistant trainer

### 7. What the assistant does

Attributes: `judgement` (perception updates from work and races, race-day advice, "Aim at"
build-ups); `management` (delegated training); `horsemanship` (injury warnings, staleness);
`voice` (message style). Make the effects measurable:

- **Perception.** A better assistant narrows estimates faster and with less bias. Each carries a
  small bias (over-rates speed, under-rates stamina) drawn at generation, discovered by
  experience.
- **Advice.** Better races and better jockeys recommended: choices scored with smaller noise.
- **Delegation.** A good assistant's regimes keep horses fitter and less fatigued; a poor one's
  leave them stale or overworked.
- **Early warning.** High `horsemanship`: warnings sooner, and a small share of injuries
  prevented by an early ease.

Harness: the AI-piloted player with assistants of 30, 50 and 80 over a season: winners,
injuries, perception error. Noticeable, not decisive: about the value of one decent horse over a
season. Log it.

### 8. Hiring and firing

- **The staff page** under Office: role, name, age, wage, contract end, morale; attributes as
  stars with narrowing bands; a one-line description in the head lad's or secretary's words.
- **Hiring an assistant.** Open a vacancy; applicants arrive over the next week as messages,
  from the staff pool and AI yards' assistants wanting to move up, their quality scaling with
  the tier and the wage. Each shows a CV (previous yards, years, a reference line honest or
  flattering by the referee's voice, wide-band stars, a wage expectation). An interview of three
  short questions with a choice of answer narrows one or two bands and reveals the voice. Offer a
  wage and one or two years; accept, decline or counter once.
- **Firing.** Pays a month's notice, drops the yard's morale briefly, leaves the role empty
  (without an assistant the delegation switch is off and perception slows).
- **Poaching.** Good assistants at small yards get offers from bigger ones ("Tom's been
  approached by the Marlowe yard"): match or let go. You can approach another yard's assistant,
  at a cost to your relationship with that trainer.
- **Morale** moves with results (6.3b), wages against expectation and workload (horses per
  head). Low morale worsens advice and raises the chance of leaving at contract end.
- **Wages** through the monthly costs (6.1).

### 9. The assistant at career start

The new-career flow's assistant ("Tom") becomes a generated person with real attributes
(moderate, around 45–55), so the first upgrade is a meaningful decision once the yard can
afford it. Keep his name for seed 42.

## Done when

- A big race won with an elite jockey feels different from one where the claimer kicked too
  soon, and the debrief says so.
- Booking a jockey is a small decision you make for every runner and sometimes lose.
- A retainer is a real financial choice.
- Replacing a mediocre assistant with a good one is something you notice over a season: better
  advice, horses in better shape, fewer surprises.
