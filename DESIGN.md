# Stable Manager — Game Design Document

**This file is the source of truth for the design from 2 Dec 2026.** It began as a Claude doc on 1 Dec; from now on, design decisions are added here directly, in the section they belong to, before they are implemented.

*A single-player racing-stable management game in the Championship Manager tradition. Working title.*

## 1. Vision and design pillars

Stable Manager is a single-player, text-and-numbers management sim in which you run a racing stable from a three-horse permit yard to a Group 1 operation. The reference point is Championship Manager 97/98: deep systems, imperfect information, decisions every day, and a world that keeps turning whether you win or not. Races are simulated, not driven; the player's skill is in judgement, not reflexes.

**Design pillars** (every feature is tested against these; a feature that fails one is cut or reworked):

1. **Uncertainty is the game.** You never see a horse's true ability. You see what your staff think, what the clock says, and what the form book shows. Better staff and more racing narrow the error bars. A yearling at the sales is a story, not a stat line.
2. **Every decision has a cost in money or in the horse.** Running too often tires a horse; training too hard breaks one; travelling is expensive; standing a horse in a box costs wages. There are no free actions.
3. **The race engine must feel like racing.** Pace collapses, hold-up horses get boxed in, a soft-ground specialist is transformed on heavy, a 2m4f horse does not win over 5f. Emergent tactics come from the model, not from scripted events.
4. **Depth without a manual.** Complexity lives under the surface. The player can make good decisions from one screen (form, going, trip, fitness, staff opinion) and dig three levels deeper when they want to.
5. **Respect the sport.** Real tracks with real characteristics, a realistic calendar, real race conditions (handicaps, conditions races, pattern races, claimers, sellers, maidens, novices), and a vocabulary a racing fan recognises instantly.
6. **Mobile-first, session-friendly.** A day of the game advances in a tap; a week of the game fits a bus ride; a season fits a month of commuting. Nothing requires more than one thumb.

**Non-goals for v1:** 3D race visuals, real people or real horses, a breeding sim, multiplayer, licensed branding of any kind.

## 2. Player fantasy and the core loop

You are a newly licensed trainer with a rented yard of 12 boxes, one lad (the head lad, with a vet and a farrier on retainers), enough cash for about four months, and a choice of how to fill the first boxes: two horses from a first owner who pays the fees, or two or three of your own bought at the sales (§14 "New career flow", decided 2 Dec 2026). The fantasy is the long climb: the first winner at a Monday meeting at a gaff track, the first owner who sends you a nice yearling, the first horse good enough to travel abroad, and eventually a stable people talk about.

**The daily loop.** Each in-game day the player sees an inbox (entries closing, declarations due, staff reports, owner messages, injuries, sales catalogues), a yard view (every horse with fitness, fatigue, condition and the next planned run), and the day's racing. Advancing a day is one tap. Days with nothing to decide advance quickly; days with a runner stop at the race.

**The weekly rhythm** mirrors a real yard:

- **Plan.** Review the next three to four weeks of races. Pick target races per horse. Enter (5 or 6 days out for most races; weeks or months out for pattern races).
- **Train.** Set a regime per horse or per group: easy, routine, work morning, school over obstacles, rest, swim, box rest. Watch gallop reports from your work rider.
- **Declare.** 48 hours out, confirm runners, book jockeys, request headgear, decide on travel (own box, shared transport, flight).
- **Race.** The sim runs; the player can watch a live text commentary or skip to the result. Sectionals, running style and a post-race staff note are stored on the horse.
- **Review.** Prize money arrives, fees go out, handicap marks are reassessed, horses pick up fatigue and sometimes injuries. Owners react.
- **Trade.** Sales (catalogues appear weeks ahead), claiming races, private approaches from other trainers, and owner requests to sell or retire.

**The seasonal arc** adds the long game: a two-year-old campaign that reveals what you bought, a handicapper you try to get a mark for, a summer jumper you keep ticking over, winter planning, end-of-season owner reviews, and the yearling sales where next year's hopes are bought. Across seasons, reputation unlocks better owners, more boxes and better staff.

> **Core loop (diagram in the original doc):** Plan → Train → Declare → Race → Review → Trade → back to Plan. One in-game week per cycle. Race is the only step the player does not control once it starts.

The loop runs weekly in the small and seasonally in the large; Race is highlighted because it is the only step the player does not control once it starts.

## 3. Scope for v1

V1 is one jurisdiction, one full season, playable end to end, with the data model built so that adding a country is a data import rather than a code change. V1 is Great Britain and Ireland, flat only: the all-weather keeps the calendar going through winter, and jumps needs its own jumping model, so it comes later as a separate module. Australia is the first new jurisdiction after that.&#32;

| Area | In v1 | Deferred |
| --- | --- | --- |
| Jurisdictions | GB + IRE, flat only (turf and all-weather) | National Hunt as a module; AUS next, then FR, USA, HK, JPN, UAE; international travel |
| Tracks | \~55 real GB/IRE flat tracks with configuration data | All other real tracks |
| Calendar | One template flat season (\~900 fixtures, \~6,000 races, all-weather through winter), regenerated each year | Multi-country calendars, real-date fixture lists |
| Race types | Maiden, novice, handicap, conditions, Listed, Group 1–3, claimer, seller, auction and median-auction races | Bumpers, hurdles and chases (the jumping module), charity races |
| Horses | \~9,000 generated horses in training, aged 2–10, with generated pedigrees | Breeding, stud careers, pedigree influence on ability |
| People | Generated trainers (\~400), jockeys (\~450), owners (\~2,000), staff pool | Agents, syndicates with members, media personalities |
| Player actions | Train, enter, declare, book jockeys, buy/sell/claim, hire/fire staff, expand yard, manage owners | Breeding, buying a second yard, pre-training, selling nominations |
| Finance | Bank account, training fees, prize money, entry/travel/staff/vet costs, overdraft | Sponsorship, tax, bloodstock insurance market |
| Race presentation | Text commentary, sectional times, result, stewards' notes | Any 2D/3D race visuals |
| Platform | iOS and Android (Expo), cloud save | Web client, tablet layouts |

**Size of the vertical slice** (the first thing to build, before the full v1): one code (flat), 12 tracks, a 16-week summer season, 40 AI stables, 1,500 horses, the full economy. If this is fun for 10 hours, the rest is content. **Widened for testing (decided 3 Dec 2026):** 28 tracks, about 17 meetings a week (507 meetings and 3,229 races over the 30 weeks, 27 April to 22 November; the season ran 16 weeks to mid-August until 3 Dec 2026), 64 AI stables and 3,000 horses, so that fields stay honest on the fuller calendar (a horse in training runs about every two to three weeks). The sixteen tracks added for testing (Epsom, Newbury, Windsor, Leicester, Nottingham, Pontefract, Beverley, Redcar, Ripon, Great Yarmouth, Bath, Brighton, Salisbury, Newcastle AW, Southwell AW, Chelmsford City AW) carry estimated course ratings, marked as such in `packages/content/COURSE-NOTES.md` until the owner rates them. The festivals and their fixed-name pattern races stay hand-written; the ordinary weekly meetings are generated from a spec (track, weekday, weeks, meeting type, tier) by `packages/content/scripts/build-fixtures.mjs`, which writes the template JSON the sim reads, so the shape of a week is one table.

## 4. Game world

### Time model

The game clock is a date, advanced only by the player ("Continue" advances to the next event that needs them; "Advance to date" skips ahead). Each day tick runs, in order: staff and owner messages → entries/declarations closing → training effects → the day's race meetings (every race in the world, not just the player's) → results, prize money, handicap updates → injuries and recovery → finances → AI stable decisions → sales and market events. A tick runs every race on the day's card except those with a runner of the player's, which are left pending for the player to start (decided 2 Dec 2026); a pending race left unstarted runs at the next Continue with the last-set instructions. A tick stops for the player only when something needs them: a runner of theirs that day, a message that needs an answer, an injury, an owner decision. Otherwise the day closes on its own and the next day's inbox is on screen. A whole day of world simulation must complete in under two seconds on the server so that skipping a week feels instant; on the device a day must feel instant and a week take under a second (the overlay that shows the tick is described in §14).

### Calendar

**The season runs April to November** (decided 3 Dec 2026, when a career reached mid-August and stopped): thirty weeks from the last Monday of April, the turf programme to the first week of November and the all-weather to the end. The autumn carries its own pattern programme under fictional names at the real tracks: the St Leger meeting at Doncaster in week 20 (the Town Moor Classic, a Group 1 over 1m6½f for three-year-olds, the Town Moor Sprint, the juvenile Group 2s), Newmarket's autumn meeting in week 22 (two juvenile Group 1s, the Rowley Fillies' Mile, the Rowley Mile Handicap) and its Future Champions meeting in week 24 (the Autumn Juvenile Classic, the Autumn Fillies' Mile, the Rowley Stayers' Handicap), Champions Day at Ascot in week 25 (five Group 1s topped by the Ascot Champions Classic at £1.3m, the richest race of the year) and the November meeting at Doncaster in week 28. The good weekly cards (tier 1) carry a Listed race two times in five and a Group 3 one in six where they had a conditions race. Group 1, 2 and 3 and Listed wins move a yard's reputation and a horse's value (§9). Longchamp and the Arc meeting were considered for October and left out for now: a French fixture means French and other overseas horses in the fields, which is a later piece of work; it remains a real aim for a player, at a much bigger cost to travel. The calendar is generated from a **fixture template**: a list of (week-of-year, day, track, code, meeting type, race slots). Each race slot has a type, class, distance band, age/sex restriction and base prize fund. At season roll-over the template is instantiated with exact dates and the pattern races keep their fixed slots (so "the big 1m4f Group 1 at Epsom in the first week of June" exists every year under a fictional name). Ordinary races are given generic names ("Class 5 Handicap, 7f") with an optional sponsor string from a generated list. **The Derby meeting (added 3 Dec 2026, when the list of named races showed Epsom had only a Thursday evening card):** Friday and Saturday of the first week of June at Epsom, the fillies' Classic and the older horses' cup over 1m4f on the Friday, the Classic itself at £1.5m on the Saturday with the five-furlong Group 3 and the mile Listed race around it; fictional names on the real course. **The two-year-olds' programme follows the calendar (decided 3 Dec 2026, when a July juvenile with a mile in it found nothing over seven furlongs and no handicap to run in).** Juvenile races are five furlongs in the spring, six from June, seven from July, a mile from mid-August and up to 1m2f in the autumn; the generated weekly meetings are cut into those five bands, each with its own card, so a track's Monday card changes through the season. Nurseries, the two-year-olds' handicaps, appear on the better cards from early July, two in five, in class 4 or 5 with the ordinary bands, so a rated juvenile that has outgrown the novices has somewhere to go. A two-year-old bred for a mile runs over seven in July, as it would.

Race conditions follow real structure: age groups (2yo, 3yo, 3yo+, 4yo+), sex restrictions (fillies' races), rating bands for handicaps (0–55 up to 0–105 and open handicaps), novice/maiden eligibility rules, weight-for-age and penalties. This is where most of the player's cleverness lives, so it is modelled faithfully.

### Jurisdictions

A jurisdiction is a data record: currency, racing authority name, handicapping scale (lbs, 0–140 flat / 0–175 jumps; US-style figures later), going terminology, seasons, licensing tiers, typical prize levels, entry fee rules, and travel hub coordinates. Horses carry a rating per jurisdiction. Rules such as whip regulations or declaration windows are parameters on the jurisdiction, never hard-coded.

### Tracks

Tracks are real and the only real-world named entities in the game. Each track stores the things that make placement a skill:

| Field | Example | Used by |
| --- | --- | --- |
| Location, nearest hub | Lat/long | Travel cost and time, fatigue from travel |
| Handedness | Left / right / straight courses | Horse `handedness_pref` |
| Course variants | Round, straight, inner, hurdle, chase | Distance list per variant |
| Topography | Undulating, galloping, tight, stiff finish, downhill | Stamina and balance modifiers |
| Straight length | 2.5f at Chester, 5f at Newmarket | Hold-up vs front-running bias |
| Draw bias per distance | Low draw favoured at 5f | Draw effect in the pace model |
| Surface | Turf, all-weather (fibresand, polytrack, tapeta), dirt | Surface preference |
| Going model | Drainage rate, typical range | Daily going generated from weather |
| Prestige | 1–5 | Owner satisfaction, media, prize levels |
| Facilities | Stabling quality, distance from stables to parade | Minor fatigue and temperament effects |

Daily **going** is generated per track from a simple weather model (regional rainfall, drainage, season) and announced with the realistic lag: a forecast at entry time, an official going at declaration time, and a possible change on the morning. Mis-reading the ground is one of the main ways a well-placed horse loses, so going matters a lot in the engine. **Wet spells (built 4 Dec 2026, after a season with no soft ground at all):** the season's weather is drawn week by week as dry, ordinary, wet or very wet from the month's odds (a wet week three in ten in April, one in seven in July, four in ten in November; a third of wet weeks very wet) with persistence (a wet week follows a wet week nearly half the time), and each fixture's rainfall is drawn around its week's spell, with extra on the ground from October; so soft and heavy come in spells a few times a season and rarely in high summer, and a well-drained track rides a grade better than its neighbour in the same week. The going is colour-coded everywhere it is shown: dry in the golds, good in green, the wet side in blues, the all-weather in greys.

**Course character** is recorded as five coarse ratings per course rather than measurements, because the engine needs effects, not geometry: `stiffness` (speed track to stamina test), `tightness` (galloping to sharp), `pace_bias` (hold-up to front-runner), `traffic_risk` and `ground_sensitivity`, plus a list of draw biases by distance band with a strength and an optional going condition. A bias can be `pace_side`, meaning real but following wherever the early pace goes. Two consequences for the engine: stiffness is a function of going (Haydock is a 2 on good and a 4 on soft), and pace bias interacts with traffic risk (a blocked closer at Lingfield loses more than elsewhere). The ratings for the first twelve courses live in `packages/content/COURSE-NOTES.md`.

## 5. Horses

A horse is three layers: **true attributes** (hidden, used by the engine), **perceived attributes** (what the player's staff believe, with an error band), and **public record** (form, ratings, sectionals, that anyone can see). The gap between the layers is the game.

### True attributes (hidden, 1–100 unless stated)

| Attribute | What it drives |
| --- | --- |
| `speed` | Top speed over the final 2f; sprint ability |
| `stamina` | How far top speed can be sustained; stamina curve |
| `acceleration` | How fast the horse quickens when asked; turn of foot |
| `cruising` | Efficiency at race pace; how little energy a steady gallop costs |
| `gate` | Break and early positioning (flat); jumping of the first fences (NH) |
| `jumping` (NH) | Fluency, error rate at hurdles/fences; separate hurdle and chase components |
| `balance` | Handling of bends, undulations, tight tracks |
| `temperament` | Consistency of effort; pre-race sweating; reaction to crowds and travel |
| `courage` | Performance when challenged in a finish |
| `soundness` | Injury resistance; how hard the horse can be trained |
| `constitution` | Fatigue recovery rate; how often it can run |
| `trainability` | How much training moves other attributes |
| `optimal_trip` | Distance in furlongs; performance falls off on a curve either side |
| `trip_tolerance` | Width of that curve (a versatile horse vs a specialist) |
| `going_pref` | Centre of a curve from firm to heavy |
| `going_tolerance` | Width of that curve |
| `surface_pref` | Turf / AW / dirt affinities (0–1 each) |
| `handedness_pref` | −1 (left) to +1 (right); 0 = no preference |
| `potential` | Ceiling the horse can develop toward; revealed slowly |
| `development_curve` | Early / normal / late maturing; sets peak age |

An **overall rating** is a derived number (not stored): the engine's expected performance at the horse's optimal trip on its favourite going, scaled to the jurisdiction's handicap scale. It exists so the AI and the handicapper can reason; the player never sees it directly.

### Perceived attributes

Each true attribute has a perceived value and a confidence (standard deviation). On arrival at the yard the confidence is wide (±15). It narrows with: days in the yard, work mornings (especially against a known yardstick), races run, and the quality of the head lad and work rider. Perception can be **wrong**, not just vague: a biased assistant systematically over-rates stamina, a bad work rider cannot read a horse's attitude. The player sees perceived values as five-point descriptions ("appears to have plenty of speed", "stamina unproven") with a star rating that firms up over time; the numeric band (e.g. "Speed 64–78") is shown beside the description by default, with a setting to hide numbers for players who want the pure Champ Man fog.

**Public estimates.** Every horse in the world has a profile the player can open, and every profile shows stats. For the player's own horses the stats are the yard's perceived attributes. For every other horse they are the **press estimate**: a second perceived layer built only from the public record (marks, form, distances and going of runs, sectionals, pedigree text for unraced stock), with confidence that starts very wide and narrows with runs. For an unraced horse the press estimate comes from pedigree text and sale price only, at near-maximum width. A horse with an official rating but no run in the record (generated history) is read from the rating, with the trips and ground it is known to have run over, at the width its number of runs earns (3 Dec 2026: before this every horse on the market read as 50 with the same wide band, which told the player nothing). The press estimate is what the market, the media and the player see of a rival; the rival's own yard sees its own perception, which the player never does. Nothing shows a true attribute.

### Dynamic state

| State | Range | Behaviour |
| --- | --- | --- |
| `fitness` | 0–100 | Rises with work and racing, falls with rest; a horse at 70 runs \~5 lb below its ability. Peak fitness is hard to hold for more than 4–6 weeks |
| `fatigue` | 0–100 | Added by races (by distance, going, race severity) and hard work; cleared by `constitution`-scaled recovery. High fatigue costs performance and raises injury risk |
| `freshness` | 0–100 | Mental edge; falls with too much racing, recovers with a break or a change of routine. Low freshness makes a horse sour: temperament effects worsen. **Built 3 Dec 2026, when a two-year-old ran nine times from May to August with no visible cost:** a run costs 5 points plus a quarter of the fatigue it added (an ordinary race about 11, a hard one about 16; the regimes give back 2 a day on box rest, 1.5 easy, 0.5 routine, and take 0.5 to 1.5 a day in work), and below 50 every 5 points cost a pound in the race, so a horse at 30 runs 4 lb below itself and at 10, 8 lb. The profile wears a Tired chip below 45 and Jaded below 30; the head lad writes the morning a horse falls below 40; the debrief's forward line says the horse has had a long season instead of when it can run again. The assistant already drops a stale horse to easy work (§6). |
| `condition` | 0–100 | Physical wellbeing: coat, weight, appetite. Illness and poor feed lower it |
| `injury` | None / list | Each injury has a type, severity, days out, recurrence risk, and possible permanent attribute damage. Built 3 Dec 2026 (Phase 6.3): a bad injury (severity 3 or worse; fractures join the kinds) leaves permanent damage half the time at 3, four in five at 4, always at 5: 2 to 6 off soundness and up to 2 off speed, landing at once in the true attributes. A healed injury stays on the horse's record and keeps its recurrence risk on the daily roll for 90 days (×1 + 2 × risk). For ours the vet writes with the diagnosis, how serious it is and the options: rest; treat, at £350 per point of severity (doubled for tendons and ligaments) through the ledger, for seven tenths of the lay-off and the recurrence risk; or retire. A knock offers no options. The Yard row shows the weeks off. |
| `form_cycle` | −5 to +5 | A slow-moving random walk that models a horse "coming to itself"; nudged by good runs and quiet spells |
| `handicap_mark` | Per jurisdiction/code | Official rating, reassessed weekly from form |

### Development and ageing

Each attribute grows toward `potential` along the horse's `development_curve`: two-year-olds change fast and unpredictably; most flat horses peak at 4–5; jumpers at 7–9; decline begins 1–2 years after peak, faster for `soundness`-poor horses. Training shifts the growth within a band (see §6), so good training makes a horse the best version of itself but never a different horse. Trip preference drifts with age: many horses stay further as they mature. **Built 3 Dec 2026 (Phase 6.3):** every Monday in the day tick, before training, each horse moves a week along its curve. Before its peak (3 for an early type, 4½ normal, 5½ late) the performance attributes close a share of the gap between ability and potential (3.5% a week at two, 1.8% after), with weekly noise (σ 0.6 at two, 0.15 after) so two-year-olds change unpredictably; from a year and a half past the peak speed and acceleration lose 0.12 a week and stamina and cruising half that, faster below 60 soundness; five horses in eight drift a fiftieth of a furlong a week further from two to four. Training's long-term pull per week: routine canters cruising +0.06; work on the sprint gallop speed +0.08, sustained stamina +0.08, the hill stamina +0.06 and cruising +0.03, strong work 1.6× those; swimming stamina +0.05; an away day gate and temperament +0.1; all within three pounds past potential and no further. True attributes only; the yard's view catches up through work and racing.

### Distance and going profiles

Performance over a given trip is `ability × f(trip)` where `f` is a Gaussian centred on `optimal_trip` with width `trip_tolerance`, skewed so that stepping up too far costs more than dropping back. The same applies to going. A horse's profile is therefore a surface the player gradually maps by running it: the classic "he'll be better over further" is the player updating a perceived curve.

### Archetypes

Generation uses archetypes with correlated attributes, so horses feel like types rather than random vectors: speedy 2yo, sprinter, miler, middle-distance, stayer, dual-purpose, hurdler, staying chaser, mudlark, all-weather specialist, quirky talent, iron horse. Pedigree in v1 is cosmetic text generated from the archetype (a sire with a stayer archetype begets stayers) so that pedigree *reads* right and can become real in a later breeding module.

## 6. Training

Training is a **weekly regime** per horse (with group presets so a 40-horse yard is manageable), not a daily micro-task. The player picks a regime; the yard executes it; reports come back. Each regime has a fitness effect, a fatigue cost, an injury risk multiplier, and a small long-term pull on attributes.

| Regime | Fitness | Fatigue | Injury risk | Long-term pull | Typical use |
| --- | --- | --- | --- | --- | --- |
| Box rest | −− | −−− | none | none | Injury recovery |
| Turned out / holiday | −− | −−− | low | freshness ++ | End-of-season break |
| Easy (hack, walker) | − | −− | low | none | Week after a race |
| Routine canters | = | − | low | cruising + | Ticking over between runs |
| Work (one gallop a week) | + | + | medium | speed / stamina + by gallop type | Building to a run |
| Strong work (two gallops) | ++ | ++ | high | speed / stamina ++ | Getting a horse fit from scratch |
| Schooling (NH) | = | + | medium | jumping + | Novices, horses that have made mistakes |
| Swimming / water treadmill | + | = | very low | stamina + | Horses with leg issues |
| Away day (racecourse gallop, stalls practice) | + | + | medium | gate +, temperament + | Nervous or green horses |

**v1 implementation (decided 2 Dec 2026).** One regime per horse from box rest, easy, routine canters, work (sprint / sustained / uphill), strong work, swimming and away day; two-letter codes BR, EA, RC, WK, SW, SM, AD in the Yard. The day tick applies the regime: fitness moves toward the regime's ceiling (box rest 40, easy 55, routine 75, work 90, strong work 100, swimming and away day 85) at the table's weekly rate (up 3 / 6 / 8 / 4 a week; down 6 / 3 / 1 when above), fatigue recovers by `2 + constitution/25` a day times the regime's recovery factor less its daily load, freshness answers rest and drains under overwork (fatigue above 60), and an injury is rolled daily against soundness and fatigue with the regime's multiplier (§20). The vet writes when the week's risk passes five in a hundred; the player can ignore it. Work mornings narrow the yard's bands a little, and once a week per horse in work the work rider reports in the §12 template style. AI yards choose from the same library by their trainer's personality and the horse's state (built 3 Dec 2026, Phase 6.3): box rest when injured; easy for four to six days after a run by temperament, and whenever fatigue is 70 or more or freshness has fallen below the yard's floor (30 to 45); with a run inside a fortnight, work toward the yard's target fitness (80 for a plotter, who keeps them short of peak until the handicapper has had his say, up to 92 for a festival targeter), strong work for the traders, all-weather yards and festival targeters when the horse is fifteen or more short and not tired, a sprint gallop for a sprinter and the hill where the yard has one; idle horses under 55 fitness brought forward by the yards that do that; an away day for the stalls once a fortnight for a green two-year-old where the yard has them; routine canters otherwise. Their horses gain and lose fitness, tire, freshen and get injured by the same daily rolls as ours. Facilities, group presets and the long-term attribute pull stay in Phase 2.

**The assistant trainer runs the yard (decided 3 Dec 2026).** The player is the trainer, and a trainer oversees a yard rather than every horse every day; the hand-training of forty horses, and above all remembering to drop each one to Easy the morning after it runs, is work the game should do. The assistant trainer picks the regime for every horse left in his hands, by the same daily chooser the AI yards use (box rest when injured; easy after a run, when tired or when stale; with a run inside a fortnight, work or strong work toward a target fitness; idle horses brought forward or left to tick over; routine canters otherwise), but on the player's **standing rules** rather than a personality's: whether and for how many days a horse goes easy after a run (default on, five days), the freshness floor below which it gets an easy week, the fitness the yard wants a horse at for a run, whether strong work may be used, and whether idle horses are brought forward. Each horse is either **with the assistant** (the default for every horse, new arrivals included) or **in the trainer's hands**: setting a regime by hand takes the horse out of the assistant's, and one tap hands it back. A horse in the trainer's hands still goes easy after a run while that rule is on, because that is the whole point; the regime the player set is kept underneath and resumes when the easy days are up. The choice is made fresh each morning from the state, never stored, so nothing has to be undone; the profile and the Yard show what the horse is doing today and why ("Easy · after a run", "Work · building for a run"). The assistant never enters a horse, never spends money and never overrides a regime the trainer set except for the easy days: delegation is of the chore, never of the decision. The bounding principle, stated when this was decided: this must not take the game away from the player; it takes away the housekeeping so the player can do the training that matters. **The target race (built 3 Dec 2026).** A horse of ours can be aimed at any race still open to it, weeks out, from the race card's Aim button (one target per horse; aiming elsewhere replaces it; Drop on the profile clears it). The assistant counts back from the day: more than a fortnight out he waits on routine canters until the days left are about the days of work needed (at the work regime's six a week) plus a week's slack, then works; inside a fortnight the horse is trained as if entered; in the last three days a horse within three of its target fitness freshens up on routine canters. A build-up starts no more than eight weeks out. The **build-up strip** on the Training tab projects the plan from the regime table's arithmetic alone (fatigue, freshness and injuries left out, so it is the plan, not a promise): the weeks from today as the commonest regime code of each, the fitness on the day, and a verdict, on course (within two of the target), tight (within eight) or won't make it. In the trainer's hands the strip projects the regime they set, every day, so it tells them whether their own plan gets there. Aiming never enters the horse: the **secretary** writes three days before entries close when the horse is not yet entered, with the verdict in words, and again if entries close without the horse, when the target is dropped; a target is dropped quietly once the race is run or the day has passed. The target shows on Home among the entries as an Aim row with its verdict, and under the horse's entries. Later, when staff exist (§9), the assistant's judgement adds lateness and misreads to the same rules, which is the delegation the staff table already promises.

**Gallop type** inside a work regime (sprint work, sustained gallop, uphill work) decides which attribute is pulled. The pull per week is small (fractions of a point) but compounds over a career, and it is bounded by `potential` and `trainability`; the main lever is still buying the right horse.

**Work mornings are the information engine.** Working a horse upsides a known yardstick (a horse whose ability is well established) is the fastest way to narrow its perceived band. The report arrives as prose from the work rider ("went past Old Reliable hard held, but blew hard after") and as a numeric update behind it. Report quality depends on the work rider and head lad.

**Facilities** are a yard-level investment: gallops (grass, all-weather, woodchip, uphill), schooling ground, walker, pool, spa, stalls. Each unlocks or improves a regime and costs capital plus upkeep. A yard with an uphill all-weather gallop can get horses fit in February; a yard with a grass gallop cannot.

**Overtraining** is the intended trap: strong work on a horse with low `soundness` or high fatigue is how tendons go. The vet warns when risk is high; the player can ignore the vet.

**Breaking and pre-training.** A horse cannot be entered until it is a racehorse: an unraced two-year-old (or any horse bought unbroken) must complete a pre-training phase of stalls work (the "away day" regime, which issues the stalls certificate) and a minimum number of gallops before the finder will accept an entry. Perception bands start wide and only narrow through this work.

**In-yard trials.** Borrowed from Australian barrier trials: the player can run two or more of their own horses together on the gallops as a trial. It is `simulateRace` with no prize money, no public record and no fatigue beyond a work morning, and it returns sectionals and the work rider's read of each horse. It is the fastest honest way to learn which of three unraced two-year-olds is the good one, and it costs a gallop slot and a morning of staff time.

## 7. Entries, declarations and handicapping

**Placing horses is the trainer's craft, so the race-finding tools must be excellent.** The race finder filters the coming four weeks by code, distance band, going forecast, class, rating band, age/sex, track, and prize money, and flags for each of the player's horses: eligible / not eligible (with the reason), likely weight, likely field strength (from entries so far) and travel cost. A "suggest races" button ranks by expected win probability per pound of cost, using only *perceived* attributes, so the suggestion is as good as the player's staff.

**Entry windows** follow the jurisdiction: ordinary races close 5–6 days out with an entry fee (\~1% of the prize fund); pattern races have early-closing entries months out with forfeit stages; supplementary entries are allowed at a steep fee. Declarations at 48 hours (24 for some) with a non-runner penalty if withdrawn late without a vet certificate. The trainer can withdraw a runner at any time up to the off, from the race card or the pre-race screen, with one confirmation; the entry fee stays paid, a withdrawn runner leaves every list and count, and the late-withdrawal penalty arrives with the economy (decided 2 Dec 2026). Balloting applies when fields are oversubscribed, by rating and prior runs, so a low-rated horse can get balloted out of a popular race. **A pattern winner may not run in a maiden, novice, claimer, seller or auction race (decided 3 Dec 2026, when a Group 1 winner turned up second in a class 5 novice at Yarmouth):** the penalty structure that would make such a run pointless is not modelled, so the entry is refused instead, for the player and the AI alike. **The AI yards do not waste a good horse (same day):** in an ordinary race (not a handicap, which its band bounds, nor a pattern race) they do not enter a horse more than 8 lb above the race's standard, nor more than two furlongs from its believed best trip (three when the field is thin), and a horse's closeness to the standard counts only up to the window, so the best horse in a weak race is no longer the likeliest runner in it; the trip counts cubed in the draw. **Entries open three weeks before an ordinary race and six before a pattern race (decided 3 Dec 2026).** Until then the race takes no entry and the card offers Aim alone, so intent is free and the fee leaves only when the race is near: before this, every race took entries from the first day of the season and the player paid in June for October, which was never a decision, only money leaving early. The finder says when a race opens. The secretary writes on the day entries open for a horse aimed at the race, with the build-up's verdict, and again three days before they close if the horse is still not entered. The AI yards enter at closing as before. Entries made before the rule in a saved world stand.

**Weights** are calculated properly: handicaps from marks with a top weight and a long handicap; weight-for-age; penalties for recent wins; fillies' and apprentice allowances. Choosing a claiming jockey to take 5 lb off is a real decision with a real risk.

**Ratings scale, decided 3 Dec 2026 and deferred to a tuning session.** A generated world's ratings run from about 25 to 97 with the median near 70, while the paper's par table (§5 Public estimates, the Yard's Best column) and the fixtures' rating bands assume the real scale, where the best horse is 125 to 130, a Group 3 winner about 110 and the median handicapper about 70; so a Class 1 third can read 107 to the paper and earn a first OR of 77 from the handicapper, who also averages every run rather than reading the best. The fix, to be done together as one tuning pass with the two-season handicapper check still owed from 6.2: stretch the mark scale so the top of the world sits near 125 with the median held near 70, keep the engine's pounds per length consistent so handicaps stay fair, allot a first OR from the best two performances rather than the mean of all, and record the before and after in TUNING.md. **Handicapper.** The game's word for the handicap mark is **OR**, official rating, in every label, column and message (decided 3 Dec 2026; "mark" stays in code and in this document). A world handicapper reassesses marks weekly from results using a simple, transparent model: winners rise by a margin-based amount, placed horses rise less, beaten horses drop slowly. Horses need three runs (flat) to qualify for a mark, which creates the classic "getting a mark" meta where the player can run a horse over the wrong trip to stay lowly rated. The handicapper is not omniscient: it sees results and sectionals, not true ability. Flagrant non-triers risk a stewards' enquiry (see §9, reputation). **Built 3 Dec 2026 (Phase 6.2):** the reassessment runs every Tuesday in the day tick, before that day's racing, over every run since each mark's last assessment, by the §20 rule (winner up `3 + 1.5 × lengths to the second`, capped at 12; placed within three lengths up 1 to 3; beaten five or more down 1 per run; floor −3 per assessment). A horse qualifies at three runs (the jurisdiction's `min_runs_for_mark`); its first mark is the handicapper's reading of the form it has shown, each run worth the winner's mark (or the band's top in a handicap, or the class par when neither is known) less the lengths beaten at the trip's pounds per length, averaged, with the handicapper's own noise (σ 1.5 lb); a maiden or novice won on debut earns a provisional mark at once. Every move is kept in the mark's history (date, from, to, the race, the reason), the profile's Form tab shows the move beside the run, the Yard's Form view shows the trend, and the yard hears in the assistant's voice when one of ours moves ("Up 6 for York. Harsh, but that's what winning by three costs"). Eligibility and weights read the live mark, so a horse goes up out of a band and comes down into one. The non-trier flag, the enquiry and the fine come next in the phase (§9); the harness check that marks track true ability with a sensible lag and no inflation across seasons closes it.

**Race classes** map to the jurisdiction's structure (GB Class 1–7; Group 1–3 and Listed within Class 1). Prize money scales with class and track prestige; an owner's happiness scales with class far more than with money.

**Jockey booking** happens at declaration. Each jockey has a retainer (first call to one stable), agent willingness (by stable reputation and horse chances), fees (riding fee plus a percentage of prize money), and attributes (judgement of pace, strength in a finish, tactical awareness, jumping, big-race temperament, weight they can do). Top jockeys refuse bad horses from small yards. A 7 lb claimer who turns out to be good is one of the game's small joys.

**Headgear and tactics.** Blinkers, visor, cheekpieces, hood, tongue-tie: each interacts with `temperament` and is applied with a first-time effect. Running instructions feed the pace model; the jockey executes them with error proportional to their attributes. Instructions have three parts (decided 2 Dec 2026): **tactics** (make all / lead / prominent / mid-division / hold up / ride for luck), **effort** (look after him: no knocking about, less fatigue, costs a few lb; normal; all out: maximum effort, more fatigue, a slight injury risk) and **position** (inside / middle / wide, defaulting from the draw). They are set at declaration from the race card or on the pre-race screen, and can be changed until the race starts; unset, a horse runs to its known style at normal effort. With instructions in play a horse's running style is a default rather than a fixed trait, and a horse ridden against its style pays for it through temperament: a hold-up horse made to lead gets keen, a front-runner held up resents it.

## 8. Race engine

The engine is a **deterministic, seeded, segment-by-segment simulation** written as a pure TypeScript function: `simulateRace(raceSetup, seed) → raceLog`. Same inputs, same result, on server or client. It runs every race in the world (about 25–40 a day in GB/IRE), so it must simulate a 16-runner race in a few milliseconds. The log is compact (positions and energy per horse per segment) and is what the commentary, sectionals and replay are rendered from.

### Step 1: effective ability

For each runner, true attributes are turned into a race-specific profile:

```latex
A_{eff} = A_{base} \cdot f_{trip}(d) \cdot f_{going}(g) \cdot f_{surface} \cdot f_{track} \cdot f_{fitness} \cdot f_{fatigue} \cdot f_{weight}(w) \cdot (1 + \epsilon_{form}) 
```

where `f_trip` and `f_going` are the horse's Gaussian preference curves, `f_track` combines handedness and topography against `balance`, `f_weight` costs roughly 1 lb per length over 1m4f scaled by distance, and `ε_form` is the form-cycle term. A per-race random "day" term with variance scaled by `temperament` is drawn from the seed: a consistent horse runs to within 2 lb of itself; a quirky one swings 10 lb either way.

### Step 2: pace and position

The race is divided into segments of one furlong (half a furlong in the last two). Each horse has an **intended position** from its running style and jockey instructions, and an **energy budget** derived from `stamina` and `cruising`. Each segment:

1. Front-runners set a pace from their speed and jockeys' judgement; the pace is faster when several horses want the lead (the pace collapse mechanic).
2. Every horse spends energy to hold its position at that pace: the cost rises steeply above its cruising speed and with hills, soft ground and wide trips around bends.
3. Horses in behind get a drafting discount; horses held up pay a small risk of being **blocked** in the final segments, weighted by field size, track tightness and the jockey's tactical awareness.
4. Draw and gate: an early-segment positional bonus or penalty from draw bias and `gate`, which decays over the first 2–3 furlongs.
5. NH: at each obstacle a jumping check against `jumping` and fatigue; outcomes are fluent / lose a length / bad mistake / unseat / fall, with falls raising injury risk.

### Step 3: the finish

From about 3f out, horses are asked for effort. Available speed is a function of remaining energy, `speed`, `acceleration` and `courage` when head-to-head; the jockey's strength and timing decide when the effort starts (going too soon is a real failure mode for weak jockeys on horses with high acceleration and low stamina). Positions are integrated per segment to produce finishing order, distances in lengths and a time; sectionals fall out naturally.

**Lateral model** (decided 3 Dec 2026, replacing a drift toward the centre of the track that stacked the whole field in the middle slots). The track is sixteen lateral slots, slot 0 the stands' rail. The draw sets the starting slot and the jockey's position instruction clamps it. From the second furlong every runner wants the rail: placed leader first, each takes the lowest slot that no runner alongside it (within a length and a half) already holds, moving at most four slots a furlong (a furlong is about twelve seconds, so a wide-drawn horse is over by the third) with a one-slot wobble, so the field sorts itself two or three wide within the first three furlongs, a line along the rail with a second and third rank outside it, and never two abreast in one slot. Runners are placed in the order they held at the start of the furlong, and a slot belonging to a horse passed during the furlong counts as held, so the horse in front keeps the rail and the one coming past goes round it on the outside, coming back to the rail the furlong after once clear; nobody passes through a horse and the passed horse is not the one that moves (decided 3 Dec 2026). The pass works on the logged positions, the ones the replay draws, not on raw times: a horse's distance behind the leader is measured at its own speed, so the two can disagree by a length for horses at different speeds. (Retuned 3 Dec 2026: at two slots a furlong from the third furlong, and with anyone within two and a half lengths holding a slot, the field kept its lanes until the straight). A runner blocked or switching this furlong holds its ground; a switch still moves it three slots wider. The wide-trip energy cost on tight tracks now bites only the horses really caught wide.

**Settling** (decided 3 Dec 2026, because every field came out of the gate in a line and stayed within five lengths whatever the trip). The early phase lasts a quarter of the trip, at least two furlongs, and over it horses not setting the pace drop back by 0.3% speed per furlong of trip beyond 5f per unit of intent below the pace-setter's: a sprint field still spreads about five lengths at halfway, a 1m field six to seven, a 1m4f field eight to ten and a 2m field about thirteen, hold-ups furthest back. Through the middle of the race they creep back exactly what they gave away, so the field closes up again toward the three-furlong pole and the finish is run from the positions it had before. The pace-setter is never slowed, so race times are unchanged.

### Outputs

- Finishing order, distances, official time, sectional times per furlong
- In-running comment per horse, generated from the log ("held up in rear, short of room 2f out, kept on")
- Running style confirmed/updated on the horse's record
- Fatigue added, injury rolls resolved, freshness adjusted, perceived attributes updated (a race is the best work morning)
- Starting prices generated from the AI bookmaker, which prices from public form and perceived strength, so a horse the market does not know about can go off at 33/1
- A stewards' flag when a horse ran markedly below its public form while the engine knows it was fit and well placed (used for the non-trier mechanic)

### Presentation

The client renders the log as a **rolling race view** over a scrolling text commentary (decided 2 Dec 2026, replacing the whole-race dot strip, which bunched a 5f field into a blur). The log samples each runner once per segment; the screen interpolates between samples so every runner moves every frame at 1×, 2× and 4×, position and lateral slot both eased, 30–60 fps, no visible steps. A camera shows a window of about 60–80 m of track that follows the field, anchored on the leader with the field in the right two-thirds; furlong markers and rails scroll right to left, the finish post enters from the right in the final furlong and the camera stops at the line. The track is a horizontal band in the surface's real colour (turf green, Tapeta sand-brown, Polytrack grey-brown) with white rails and the stands' side at the top, where the stands and the crowd are (3 Dec 2026: the camera looks across the track from the inside, so the far side of the picture is the stands' side and the sprites' depth runs that way). The scale makes a length clearly visible (18 px per length at 390 px wide, a window of about 50 m; raised from 12 on 3 Dec 2026 because the ground passed too slowly to feel like racing) so a three-length lead reads as a lead and a head as a head. Runners are numbered discs in the silks' main colour, ours larger with the accent ring; the leader carries no name tag (it never fitted; the running order names the leader). If the first two are within a head at the line the view holds a frozen close-up for a second before the result. Layout: track at the top, commentary directly under it with the newest line folding in at the top and older lines sliding down and fading, nothing important below the fold; the running order collapses to the first five with our horse pinned as a sixth line when outside them, tap to expand; furlongs to run and the clock stay top-right. 1× is real time and the default; Skip jumps to the frozen finish, never straight to the result. The result screen that follows is unchanged. The sim and the log are untouched by any of this: it is presentation only.

**Commentary** (rewritten 3 Dec 2026 because it was repetitive: the leader, the chaser and little else, from four phrasings each). Each segment's line is a lead sentence for the stage of the race (the off, early, the middle, halfway, three out, two out, the final furlong, the line), shaped by the margin in front (disputed, narrow, clear) and whether the lead has changed hands since the last segment, followed by up to two things worth saying about the rest in priority order: trouble in running (blocked, switched, racing wide), a horse going backwards or tailed off (said once, and again only when it gets worse), a horse making ground (three places or more), a rider going for it, one travelling easily in behind, the early pace (the first full sectional against the race's own middle: quick or steady), the shape of the field at halfway (strung out or bunched, with the lengths), the back marker now and then, and where our horse is and how it is travelling. The line sentence says how it was won: on the nod, from behind, made all, going away, or plainly, with the third named more often than not. Pools of five to ten phrasings per situation; a pool never repeats its last pick in the next segment, no horse is named twice in a line, and everything is drawn from the race seed so a replay reads the same. The in-running words are English racecourse commentary, not American. **A line every half furlong** (3 Dec 2026): the log samples once a segment, so each furlong-long segment gets two marks, its halfway point from a snapshot interpolated between the samples and its end; end marks carry the lead sentence, half marks are lighter (incidents and movers first, a lead sentence only when the lead has changed hands, a short hold line now and then, and silence when there is nothing to say), so the text keeps a rhythm. A line appears when the leader reaches the mark it describes, line 0 at the off; the running-order statuses follow the same rule (fixed 3 Dec 2026: lines were coming a furlong early and told the player what was about to happen).

**Second pass: runners under effort** (decided 2 Dec 2026, presentation only, from data already in the log). Each runner bobs on a stride about 0.45 s long at racing speed, phase-offset per horse; stride tempo comes from its speed and, as its logged energy drops, the stride lengthens and the bob gets heavier, so a tiring horse visibly labours. Effort is readable at a glance: a runner whose segment carries `kicked` or `challenged`, or which is going at least the field's pace in the final furlong, brightens with a white ring and draws a motion trail behind it whose length follows its speed relative to the field; `weakened` dims the disc and shortens the trail; `blocked` makes it check; `switched` slides it laterally with a small overshoot; `wide` drifts it toward the outside. A little lateral noise on every runner, more when wide or switching and none for the leader on the rail, so the field breathes. The camera eases toward its anchor rather than locking to it, zooms in to 1.35× over the final two furlongs, shakes slightly when the leader kicks for home inside the last three, and, when the first two are within a length at the last boundary before the line, drops to half speed for the last 50 m while the strip pulses with the stride. The one-word cues above runners were tried and dropped (3 Dec 2026): too small to read, gone too soon, and landing on most of the field at once, so they confused more than they told; the effort ring, trail, dim and the commentary carry the story. The camera (decided 3 Dec 2026): the leader rides in the middle of the screen through the race; over the closing stages the camera stops once the winning post reaches the right-hand edge, and the field runs on toward it. The running order carries each runner's cloth number and silks before its name. The target: with no sound and no commentary, the player can tell who is travelling, who is being asked and who is beaten. On trial behind a dev toggle (2 Dec 2026): a 3 px energy bar under each runner draining with its logged energy, green to amber to red, so the finish can be seen building before it happens; the question it is there to answer is whether the race's shape reads without it. Sound (a hoofbeat loop on the field's stride rate, a crowd bed that swells from two out, stings on the off and the result, honouring the mute switch, with a dev toggle) is the next pass.

**Third pass: pixel-art runners** (brief recorded 3 Dec 2026; procedural runner decided the same day, so nothing waits on artwork). The discs become side-on horses and jockeys in the manner of the classic side-on racing games: flat, bold, readable at phone size, original art only. First as a **code-drawn horse**: a `RunnerSprite` built from parts (a capsule body, tapered neck and head, four two-segment legs with hooves, tail, ears, and a crouched jockey of helmet, body, arm, leg and boot) in a 64 × 44 logical box, posed by joint angles; an eight-key rotary gallop (far hind, near hind, far fore, near fore, suspension) interpolated by the stride phase the view already computes, the neck pumping down on the reach and up on the gather, the tail lifting on the extension, the jockey rising on the suspension; labouring (shorter stride, head lower, more bounce, tail flat) blended in as energy drops and pushed-along (jockey lower, arms pumping) on kicked or challenged. Coats bay, chestnut, grey, black and brown with darker points; the coat is a hash of the horse id until the schema carries one (a save-format change, deferred). Jockey body, sleeves and cap from the silks; a white saddlecloth with the racecard number, ringed in the accent for ours. Every moving part is a native view rotated about its joint on the UI thread and the shapes inside never re-render, which is how sixteen runners stay at 60 fps. A Sprite lab under the dev screen shows one runner large with the stride under the thumb, coat and silks pickers and the two effort toggles, so the drawing is judged before it enters a race. The hand-drawn sheet below remains the target look if the procedural horse falls short. **In the race view** (3 Dec 2026) the sprite stands with its hooves on its slot's line and its chest at the logged position; the stride phase is the ground covered divided by the stride length, so the tempo follows the speed and never jumps; its gait comes from the Gaits rule below, labouring from the logged energy (starting at 55, full at 20, and at once on weakened or outpaced) and the jockey's drive from kicked, challenged or holding the field's pace in the final furlong; the lateral slot gives a scale from 100% at the near rail to 88% at the stands' rail and the draw order, and the camera's zoom scales the sprites too; the sprite is drawn at 0.55 of its logical size, about a length and a half long; the trail streams from the saddlecloth; a weakened runner dims a little. The legs are the coat colour and only the hooves dark, because the dark lower legs stood out at race size. The discs stay behind the dev toggle "Runner sprites". The energy bars moved from under the sprites to the running order under the view, where each row reads "6. Thunder Pilgrim" with no coloured disc (3 Dec 2026). **The scene** (3 Dec 2026): sky at the top (a daytime gradient; time of day and weather to come), then the stands' side beyond the far rail scrolling at half the track's speed: a tiled line of trees and hedge, and the stand, which arrives with the winning post in the last furlong and a half and stops where the camera stops: a grandstand with two tiers, a roof and a crowd along its front at prestige 4 and 5, a small stand at 2 and 3, a shed at 1. Then the stands' rail, a slimmer track (104 px) shaded darker toward the far rail and textured faintly and horizontally (hoofprint speckle, a lighter strip along each rail, two harrow lines; the mown stripes went on 3 Dec 2026 because vertical bands made Tapeta and turf read as a running track or a car park; the furlong posts do the measuring), the near rail; the winning post is a white pole with a red disc on the far rail. The pre-race canter and the ease after the line are still to come. One gallop cycle of eight frames drawn at 64×48 px and rendered at 2× with nearest-neighbour scaling, facing right (the left-facing set is a mirror). Layers per frame: the horse body in five coats (bay, chestnut, grey, black, brown) recoloured by palette swap from one master; the jockey as a separate layer with three mask regions (body, sleeves, cap) filled from the silks spec at runtime; a saddlecloth carrying the racecard number. Two labouring frames (head lower, stride shorter) for low energy and one pushed-along jockey pose for kicked or challenged. The sheet starts from an image model and is cleaned by hand to one palette and pixel grid; nothing from any existing game. The scene gains a sky by time of day and the fixture's weather, a far layer (stands or trees, by track prestige and region), the rails, then the track band in the surface colour with a subtle texture, furlong markers and the finish post as pixel art, on three parallax speeds; the lateral slot maps to a vertical offset of a few pixels and a scale from 100% at the near rail to 88% at the far rail, drawn far to near so overlaps read. Stride phase drives the frame index; the bob and effort states already computed drive scale and the labouring and pushed frames; trails stay as a faint streak behind the saddlecloth; cue words stay; our horse's accent ring moves to the saddlecloth (the brief also keeps a name tag, which the 2 Dec decision removed: to be settled when the pass starts). One sprite atlas and transforms, never per-frame image swaps, so Reanimated keeps everything on the UI thread; target 60 fps with 16 runners on a mid-range Android. The discs stay as a fallback behind a dev toggle until the sprites read well on the phone. The art spec is `docs/design/sprites/README.md`. To judge the look without playing to a race day, the dev screen's Random race opens a random scheduled race on a synthetic field straight into the live view, with Another for the next one; nothing is written to the world (decided 3 Dec 2026).

**Gaits** (decided 3 Dec 2026). The runner has three gaits, blended by speed and effort from the log's speed against the field's par and the effort state, not one gallop cycle. **Canter**: three-beat and collected (far hind; near hind and far fore together; the leading near fore; a short suspension), short stride, more vertical bounce, head carried high and nodding, body more upright, tail swinging, the jockey sitting up; about 0.6 s a stride; going to post, pulling up after the line, and a keen horse restrained early. **Racing gallop**: the four-beat rotary gallop with a short suspension, long and flat, head level, the horse travelling; about 0.45 s a stride at racing speed, the stride length scaling with speed. **Flat out**: a longer stride and a longer, flatter suspension, the whole frame lower and more stretched, the neck fully extended and the head pushed forward and low on every reach, the jockey flat along the neck and driving with the arms pumping to the stride; about 0.42 s a stride, and it looks faster for the stretch rather than the tempo. **Labouring** modifies whichever gait is active: shorter and choppier, the head coming up and rolling, the bounce increasing, the tail flat; a horse flat out and labouring is the beaten horse in the last furlong and should be the most legible thing on the screen. Selection: canter below 70% of par or when the race has not started or has finished; flat out when the effort is high (the finish, kicked, challenged, a leader under pressure) or above 104% of par; the racing gallop otherwise; every change blends over 0.4 s so nothing pops. The Sprite lab exposes all three with a speed slider that drives the blend, a Driving toggle and the labouring and pushed states, so a horse can be watched going from canter to gallop to flat out and back. **Difference between horses** (3 Dec 2026): every runner has its own stride phase offset at the Off and its own stride tempo within ±8% (widened from ±6% the same day, when the field still read as in step) (a stride length factor, so the cadence at a given speed differs), seeded from the horse id with the tempo leaning on the yard's view of its constitution, and a body pitch and head carriage a couple of degrees off the norm, so horses in the same gait at the same speed are never frame-locked and no two silhouettes are identical even frozen. **Range within the stride** (3 Dec 2026): the gallop keys use real joint ranges, shoulder and hip swinging about 90° across the stride and knee and hock folding to about 90° in the recovery, so the three key silhouettes read apart: extension (fores reaching about 45° ahead with the lower leg straight, hinds trailing about 50° behind, nose down, neck stretched), gather (all four under the body, knees and hocks folded, back rounded, head coming up) and suspension (airborne, the body lifted 3–4 px, legs mid-swing); flat out widens the ranges a further 15% and is longer in the air. The body's rise and fall and its pitch are drawn at six and seven tenths of the keys at the gallop (the canter keeps the full bounce), because a field at full gallop bounced like a row of rocking horses (3 Dec 2026). A test holds the ranges and that keys 0, 2, 4 and 6 are four different drawings. **Before the Off** the field canters right to left across the frame to the start over two or three seconds while the card header shows "Going behind", then loads, then the Off; **after the line** the winners ease to a canter and the camera lingers a moment. Built so far: the three gaits, the blend, the selection rule and the lab (`apps/mobile/src/lib/gallop.ts`), the selection from the log in the race view, and (3 Dec 2026) the pre-race canter and the ease after the line: race time runs from −4.5 s, the field cantering right to left for three seconds (facing left, at 45% of racing speed with a 0.02 f stride) past the stalls to a spot behind them under "Going behind", then walking forward into the stalls and standing under "Loading" (a second and a half), then the Off, the front gates swinging open; the stalls are a gantry drawn at the start line across the track with its bays (3 Dec 2026); past the line each runner eases from its racing speed to the canter as it crosses the line itself, the winner first and the last horse last (a horse still racing when the winner finishes gallops on at its last speed until it gets there), the speed following a smoothstep down over 2.5 s with the stride lengthening and the gait blending over 1.2 s (both softened 3 Dec 2026), the camera following the winner out with the post sliding away left, and the result comes up as the field settles (2.6 s after the line, 3.2 s for a tight finish).

**The scene varies by track and by day (decided 3 Dec 2026, when every race looked like the same afternoon).** The far layer is drawn from the track id, its prestige and the day: each track has its own trees (round, tall or mixed, at its own density and shade), hedge and fence, and a stand in its own roof and body colours, so a track is recognisable; the day sets the crowd: a weekday card has a thin crowd on the stand and a few people along the rail, a weekend or evening meeting a fuller stand with a marquee and a food truck beside it, a big race (any pattern race, or £100,000 or more) a packed two-row stand with flags on the roof, marquees, trucks, a big screen and people all along the rail. Nothing of this is saved; it is read from the world when the race is shown.

### Validation targets

Run 100,000 simulated races per build in a tuning harness and check the distributions against real-world shape: favourites win roughly a third of races; average field sizes produce realistic winning distances; front-runners win more on tight tracks and over sprint trips; the ratio of pattern-race winners that go on to win again looks right; injury rates per 100 runs sit around real figures. Numbers to hit live in §17.

## 9. People

All people are generated (names from jurisdiction-specific name lists, with a mix of nationalities), persistent across the save, and age, retire and get replaced. Every person has a small set of hidden attributes, a visible reputation, and a relationship score with the player.

### Owners

Owners are the player's customers and the game's main source of horses. Each owner has **wealth** (how many horses, what they pay at sales), **patience** (how long before they move a horse), **ambition** (Saturday horses vs a bit of fun), **loyalty**, **interference** (wants a say in placing), and a **preferred code and type**. Owner types: hobby owner, small syndicate, businessman, farmer-breeder with homebreds, wealthy patron, overseas operation. Owners pay training fees monthly, pay their own entry and transport costs, and take 90% of prize money (the trainer's 10% and the jockey's share are deducted automatically). Keeping owners happy (winners, communication, honest expectations) brings more horses; losing them empties boxes. Owner messages are templated prose and the main narrative channel of the game.

**Silks** are generated per owner as a spec, not an image: a body design, a sleeve design and a cap design from the registered sets (13, 7 and 7 in v1, decided 2 Dec 2026; the sets grow without a schema change), each in one or two of the 18 registered colours (the BHA list, with orange a burnt shade well away from the interface accent), drawn from the owner's seed and checked for uniqueness within the world. The second body colour is the pattern colour everywhere: on the body design, on a patterned sleeve and on a patterned cap. The spec is a few bytes of JSON on the owner, renders on the client as one SVG component that knows the pattern shapes, and also generates the racecard text ("Royal blue, white sash, white cap"), which parses back to the spec. Silks never use the game's accent colour, so an owner's colours are always distinguishable from the interface. A family of owners can inherit a body design with a different cap.

### Jockeys

Attributes: `pace_judgement`, `strength`, `tactics`, `big_race_temperament`, `jumping` (NH), `riding_weight`, `claim` (7/5/3/0 lb), plus form and confidence. Jockeys have agents who accept or decline bookings based on the horse's perceived chance and the stable's standing. A stable can offer a **retainer** (salary for first call) once it can afford one. Jockeys get injured and suspended; a top jockey out for the Derby meeting is a world event.

### Stable staff

| Role | Key attributes | Effect |
| --- | --- | --- |
| Assistant trainer | judgement, management | Quality of all reports; allows the player to delegate regimes |
| Head lad / lass | horsemanship, attention | Condition, early injury detection, freshness |
| Work rider(s) | feel, communication | Accuracy of gallop reports; perceived-attribute narrowing |
| Travelling head | organisation | Travel fatigue, mistakes at the races |
| Stable hands | diligence | Each covers \~4 horses; under-staffing hurts condition |
| Vet (contracted) | diagnostics | Injury detection, recovery time, pre-race soundness checks |
| Farrier, physio (contracted) | craft | Small soundness and condition effects |
| Secretary | efficiency | Catches missed entries and declaration errors |

Staff have wages, contracts, morale and ambition; good ones get poached by bigger yards. Hiring is from a generated pool with partially hidden attributes, mirroring the horse model.

### Rival trainers

The \~400 AI trainers have personalities that drive their stable behaviour (§12): the shrewd handicap plotter, the big-money Classic yard, the small jumps yard that targets one festival, the all-weather specialist. They appear in results, at the sales as bidders, as sellers of horses, and in a trainers' championship table. Rivalries emerge from repeated clashes and are surfaced in media copy.

### Reputation and integrity

The player has a **reputation** (results and class of winners) and an **integrity** rating. Repeated flagged non-trier runs lower integrity, lead to stewards' enquiries, fines and eventually a ban; a low integrity score also makes straight-laced owners leave. This keeps the handicap-plotting meta fun but bounded. **Built 3 Dec 2026 (Phase 6.2):** the stewards flag a run of ours when the performance the result shows (the handicapper's reading: the winner's mark less the lengths beaten at the trip's pounds per length) is ten pounds or more below the yard's own mark for the horse, the horse was beaten six lengths or more, its fitness at the off was 70 or better, the yard's own trip, going and surface fit cleared the entry thresholds, and it met trouble in fewer than two segments; the stewards read the public record and the yard's belief, never true ability. Each flag costs the stable 3 integrity and brings a note; the third in a calendar-year season brings an enquiry, a fine of £500 per class step (£3,500 in Class 1, £500 in Class 7) through the ledger as a fine, and 10 more integrity; the fourth bans the horse for 21 days (eligibility says so) and costs 15 more. The Form tab marks a noted run in red. Only the player's runners are watched for now; the AI stables' integrity waits for 6.3. **Reputation from results (built 3 Dec 2026):** a win is worth reputation to the yard by the race: Group 1 +4, Group 2 +2.5, Group 3 +1.5, Listed +1, a class 1 handicap +0.8, class 2 +0.5, class 3 +0.3, anything else +0.1; second or third in a pattern race earns 35% of the win's worth; every Monday every yard's reputation drifts one per cent of the way back toward 50, so a yard has to keep winning. A horse's value rises with the same wins: 60% for a Group 1, 40% a Group 2, 25% a Group 3, 15% Listed, 5% for any other win and 8% for a pattern place. Reputation sets the fee band (§10) and the overdraft, and the AI reads it when it books jockeys and sizes up a yard.

## 10. Economy

The stable is a small business that loses money most months and makes it back in lumps. The design goal is a **cash-flow game**: a steady drain from wages and rent, lumpy income from training fees, prize money and horse sales, and a bank that tolerates an overdraft up to a limit set by reputation. Going past the limit for three months ends the game.

### Income

| Source | Mechanics |
| --- | --- |
| Training fees | Per horse per day, set by the player within a band (cheap yards attract cheap owners). Paid monthly by owners; a struggling owner pays late |
| Prize money (trainer's share) | \~10% of each owner's horse's prize money; 100% for horses the player owns |
| Horse sales | Private sales, public sales, claiming; the player keeps 100% on their own horses and a 5% commission when selling for an owner |
| Gallop hire, pre-training | Small side income once facilities exist |
| Sponsorship | Later: a stable sponsor paying a monthly sum once reputation is high enough |

### Costs

| Cost | Mechanics |
| --- | --- |
| Yard rent or mortgage | Monthly, by box count and facilities |
| Staff wages | Monthly, per person; rises with experience |
| Feed and bedding | Per horse per day |
| Entry and declaration fees | Per race, \~1% of prize fund; passed to the owner but cash-flowed by the stable |
| Transport | Per mile by horsebox size, shared loads cheaper; flights for international |
| Jockey fees | Flat fee per ride plus \~7–9% of win prize money |
| Vet, farrier, physio | Routine monthly plus incident costs; big injuries are expensive |
| Insurance | Optional, per horse, by value |
| Facility capital and upkeep | One-off build cost, then monthly upkeep |
| Fines | Stewards' penalties, late declaration charges |

### Starting position

The player starts with £18,000 in the bank (`difficulty.starting_cash`, about four months of runway if nothing goes right) and 12 boxes; the sales start adds a £30,000 buying fund for up to three horses of the player's own, and what is not spent stays in the account, while the first-owner start fills two boxes with an owner paying fees (decided 2 Dec 2026: a super-small start, so the first new owner matters), and a reputation that attracts one or two new small owners per month if results are respectable. The intended difficulty curve: months 1–6 are about survival and the first winner; months 6–18 about filling the yard with the right owners; years 2–4 about the first good horse and the first facility investment; year 5+ about the top table.

**Owning horses yourself.** The player is a trainer first but may own horses outright: bought at the sales, claimed, or bred later. The player registers their own silks when the game starts (body, sleeves and cap from the silks generator) and those colours travel with every horse they own. A horse the player owns has the player's own person (the trainer of the player stable) as its owner, so one rule finds whose silks a horse carries (decided 2 Dec 2026). Own horses keep 100% of prize money and sale proceeds, but the stable pays their training costs itself with no owner's fees coming in, so a yard full of the trainer's own horses is the classic way to go bust. That tension is intended.

**v1 money implementation** (decided 2 Dec 2026; the numbers are first values and live in TUNING.md). The stable's account is a ledger: every pound that moves on the player's account is a transaction row (category, amount, counterparty, reference, note); AI stables move money by the same rules without rows, so the save stays small, and every tick asserts conservation (the change in all balances equals the money that came in from outside less the money that went out). **Income.** Training fees at the stable's fee per horse per day, invoiced to each owner on the first of the month for the previous month (the player's own horses bill nobody), together with the entry fees, transport and riding fees the yard laid out for that owner's horses, recharged in full. Prize money is paid on the day of the race per the jurisdiction's table, the jockey's 7% (win) or 3.5% (place) and the trainer's 10% taken at source; a horse the player owns pays the stable the whole purse less the jockey's share. **Costs.** Yard rent monthly by box count (£90 a box); staff wages monthly at each contract; feed and bedding per horse per day (£18); routine vet and farrier per horse per month (£150); entry fees as they are; a horsebox to each meeting at £2.20 a road mile from the yard, one box per stable per meeting shared across its runners there; a riding fee per ride (£150); a late-withdrawal penalty (£150) when a declared runner is taken out. **The bank.** The player starts with £18,000 and an overdraft limit of £10,000 (AI yards' limits follow reputation); a monthly statement from the secretary (or the bank when the yard has none) carries the month's lines and a one-line verdict; three consecutive month-ends past the limit end the game: a game-over screen with the career's numbers (weeks, runs, wins, places, prize money, fees, the closing balance) offers to keep the save to read, in which case Continue and entries are off while the yard, the form book and the inbox stay open, or to go back to the careers list; the count and the date the bank called it live on the player block, so a reopened save knows. The statement lists income (fees, recharges, prize money), costs (wages, rent, feed, vet and farrier, entries, race days), the net, the balance against the limit, and the verdict ("Losing £3,000 a month: the overdraft is about two months away", "Past the overdraft limit: month 1 of 3"), signed by the secretary or the bank. **Owners' payment behaviour.** Owners pay on the first. Each month each owner of the player's has a chance of paying late: 4% for a comfortable, content owner, rising by 1.2 points for every point of wealth below 35 and by 30 points when their relationship with the player is below −20 (capped at 90%). A late invoice goes into arrears with a fortnight's grace, the secretary (or the bank) says so in the inbox, and the money lands on the due day as a late payment. An owner late for the second month running, and each late month after, has a 60% chance of taking a horse away: the cheapest of theirs in the yard moves to the quietest AI yard, its entries are withdrawn, and the owner writes to say so; they still settle what they owe. Paying on time resets the count. The player cannot yet do anything about it; §6.5's owner model (communication, expectations) comes later. **The Office tab** shows the bank line (in credit, the balance with one quiet note that the overdraft is available; in the overdraft, the limit beside it and a bar from −limit to +limit with the headroom, or the month count when past it), this month's profit and loss as a short table from the ledger (income: fees, recharges, prize money, horses sold; costs: wages, rent, feed, vet and farrier, entries, transport, riding fees, penalties), the same table for the season so far beneath it (3 Dec 2026), the fee setting within the band the yard's reputation allows (typical = 35 + reputation × 0.5 a day, the band from £10 below to £20 above, in £5 steps, within £30–£120) with a one-line reading of what the fee does to owners, and the statement history. The fee's effect: each month-end every owner of a horse in the yard drifts −1 relationship per £5 the fee sits above typical and +0.5 per £5 below; new owners' arrival follows the fee when the owner model lands. A new fee applies from the next invoice. The harness's `econ --seasons 3` runs the AI-piloted player on the naive and sensible policies and reports survival and median balance by month against §17's bands. The player's new yard keeps the head lad (the "one lad" of §2) and the vet and farrier on retainers; the rest of the generated staff go with the surplus horses.

### Horse valuation

The market values a horse from its public record, age, perceived potential (for unraced stock), pedigree text, and soundness history, with noise. Because value is set from *public* information, the player who knows more than the market (through good staff and work mornings) can buy under-valued horses and sell over-valued ones. That asymmetry is the game's main economic skill expression and the reason the perceived-attribute system has to be rigorous.

## 11. Bloodstock

Horses enter and leave the yard through five channels, each with a different information profile.

| Channel | Information available | Price level | Notes |
| --- | --- | --- | --- |
| **Yearling and breeze-up sales** | Pedigree text, conformation note, breeze time (breeze-ups), vendor reputation | Wide; auction with AI bidders | Highest variance. The player's agent or own eye (a hidden `eye_for_a_horse` skill that grows) adds a noisy signal |
| **Horses-in-training sales** | Full public form, handicap mark, vet report if paid for | Market value ± noise | Where most mid-career trading happens; end-of-season sales dump the big yards' cast-offs |
| **Claiming and selling races** | Public form; the horse runs first | Fixed claim price | The classic route to cheap improvers; AI stables also claim |
| **Private approaches** | Whatever the other trainer tells you (biased by their honesty) | Negotiated | Owners sometimes insist on selling to a named rival |
| **Owner sends a horse** | The owner's own description; often optimistic | Free to the stable | The main way a yard fills up; quality tracks reputation |

Auctions are resolved as a simple sealed-bid-plus-increments model against AI bidders whose valuations include their own perceived estimates, so the player can be outbid by a yard that genuinely knows more. Catalogues appear 3–6 weeks ahead so the player can plan cash.

**Retirement.** Horses retire by age, injury or owner choice. In v1 a retired horse leaves the world with a short note (stud, hunting, retrained). Horses the player owned outright pay a small residual value. The data model keeps retired horses so that a breeding module can be bolted on later without a migration.

**Breeding (post-v1).** When added: mares and stallions carry true attributes; foals inherit along the archetype correlations with regression to the mean; stallion fees and nominations become an income stream; the player's own homebreds become the ultimate long game. Nothing in v1 should preclude this, and nothing in v1 should wait for it.

## 12. AI stables and world simulation

The world must look alive from the player's seat and cost almost nothing to run. The approach is **shallow but broad**: every AI stable makes real decisions with cheap heuristics, and only the player's races get the full presentation layer.

**Each AI trainer**, once a week, runs a decision pass: for each horse, pick a target race in the next four weeks using the same race finder the player has (scored by win probability from the trainer's *own* perceived attributes, modified by personality: a plotter prefers races where the horse is well handicapped; an ambitious yard prefers class), set a regime from a small library, and decide to sell, claim or buy against a budget. Entries are made with realistic noise so fields are not perfectly efficient. AI stables also hire and lose staff and owners, so the league table moves over years.

**World events** fire from the same simulation: a star jockey breaks a collarbone, a big yard has a virus (its runners under-perform for a month), a prominent owner moves all their horses, a rising young trainer's stable grows, a stallion's progeny start winning. These are emergent from attributes and state, with templated media copy on top; a small number are scripted (a jurisdiction-level rule change announced at season start).

**Media layer.** A generated racing paper publishes previews of pattern races, a weekly column, a trainers' and jockeys' table, and mentions of the player when they do something notable. Copy is templated with variables, written to be re-readable; LLM-generated copy at runtime is explicitly out of scope for v1 (cost, latency, determinism), though an LLM is the right tool for writing the template library.

**Staff and owner messages** are generated from a template library, not at runtime by a model: each message type (work report, vet note, owner reaction, race debrief, sales advice) has a set of sentence templates with slots, chosen deterministically from the seed and the situation so a replayed day reads the same. Each person has a voice (blunt, hedging, chatty, old-school) that selects among phrasing variants, so the assistant and the head lass do not sound alike. The library is written offline in bulk, which is a good use of a language model; `staffOpinion` in the sim is the first template set.

**Performance budget.** A day = up to 40 races × 16 runners × \~12 segments, plus \~12,000 horse state updates and \~400 AI stable passes once a week. The whole day tick should stay under 500 ms of compute on the server. Weekly jobs (handicapper, AI planning, market) can batch and run on the first day of the week.

## 13. Progression, reputation and difficulty

**Reputation** (0–100) is the master progression stat, computed from a rolling three-year record weighted by race class, strike rate and prize money, plus owner satisfaction. It gates: the owners who approach you, the jockeys who ride for you, the staff who apply, the overdraft limit, access to early-closing races and overseas travel, and media attention. It is visible as a tier name (Permit holder → Licensed → Established → Leading → Champion) with the number underneath.

**Phase 6.3, the AI world ticks (decided and built 3 Dec 2026; the pieces say where below).** Rival stables stop being furniture: every AI stable runs the same training model as the player from a small library of regimes chosen by its personality and its horses' state, and their horses gain and lose fitness, tire, freshen and get injured by the same rolls. Attribute development per §5: every horse, ours included, moves along its development curve weekly (maturity, peak, decline), with training's small long-term pull from §6 for horses in work. A weekly AI decision pass per this section: targets, entries, regime changes, and selling and claiming at a basic level (AI stables sell horses that no longer suit them and claim from claimers), so the market has traffic; the trainers' championship table in Office updates from prize money. Injuries proper per §5: types with days out, recurrence risk and occasional permanent effects, a vet message with the diagnosis and the options (rest, treatment at a cost, retire), and the Yard row state. Performance: a day under 500 ms on the laptop with 40 stables, a season under two minutes, measured and recorded in TUNING.md. **Built 3 Dec 2026, the market and the table:** on Mondays each AI yard lists at most one horse that no longer suits it (over its boxes; four or older and 12 to 25 lb below the yard's median mark by the trainer's temperament, traders quickest; seven or older, 10 lb below and without a win this season) at its value; every AI yard with a box free and the balance for it looks at what is for sale, cheapest first, and buys one a week by temperament (a trader six times in ten, a classic yard three in twenty) if the horse is no more than 10 lb below its own median and six or younger; a listing unsold after eight weeks goes back into work; the player's horses are not touched. After every claiming race the AI yards may claim any runner, the player's included, worth a quarter more than the claiming price, by temperament, the claimant paying the price to the horse's yard; the player hears when it is theirs. Money moves inside the world and conserves. The trainers' championship (prize money won this season, gross, with wins, places and runs) is a pure table; Office's Standings tab shows our place with the yard's reputation and integrity, then the table, one statistic at a time chosen by pills, prize money (the championship proper, first), wins and strike rate (by the rate alone, wins splitting ties: a ten-run qualification was tried and dropped the same day, since it put the player's small yard last at 25%), as a plain list of yard and figure (decided 3 Dec 2026, replacing a wins-places-runs column that read as a code; the same day it moved from its own screen into the tab); the Market screen shows the week's private sales as rows: the horse with its type chip, age, sex, OR and trip on one line and the selling yard on the next, the asking price on the right; a row opens the horse's public profile (3 Dec 2026, when the player could see the traffic but learn nothing about it). **Buying from the private sales (built 3 Dec 2026):** the profile of a horse for sale carries Buy with the asking price; a confirmation sheet shows the price, the balance after it, the box it takes and that the horse becomes the player's own (the trainer owns it, pays its keep and keeps every pound it wins); the price goes to the selling yard through the ledger (`bloodstock`), the horse arrives in training in the assistant's hands with its old yard's entries withdrawn. It needs a free box and the bank's room, overdraft included. Selling the player's own horses, the sales ring and claiming from here are still to come.

**Licence tiers** map to tangible unlocks: box count caps, the right to run abroad, the ability to retain a jockey, and invitations to restricted sales. They also change the owner mix (a Leading yard is sent yearlings; a Permit holder is sent 0–55 handicappers).

**Long-term goals** give the save a spine without scripting it: first winner, first Saturday winner, first Listed winner, first Group/Grade 1, a seasonal prize-money target, trainers' championship, a runner at each of the big festivals, a horse rated 110+, ten years without going bust. These are achievements with a small reputation bump, never objectives that fail the game.

**Difficulty** is three settings rather than a slider: starting cash and overdraft generosity; perception noise (how wide the error bands start and how fast they narrow); and world competence (how well AI stables place horses). A "Classic" preset (tight money, honest noise, competent AI) is the intended experience; an "Easy start" preset is for new players; "Ironman" disables reloading the save.

**Failure** is going bust (three months past the overdraft limit) or losing your licence (integrity). Both end the save with a career summary. The game should make failure recoverable up to the last month: selling horses, cutting staff, moving to a cheaper yard.

## 14. UI and screens (mobile)

The UI is dense, text-first and thumb-driven: tables, lists and a few small charts, in the Championship Manager spirit but with modern mobile patterns (bottom tabs, sheets, pull-to-refresh is not needed because nothing changes without the player). Dark theme by default. Five bottom tabs plus the ever-present **Continue** button.

| Tab | Screens | Key content |
| --- | --- | --- |
| **Home** | Inbox, today's racing, calendar | Messages needing action pinned to the top; one-tap replies; today's runners with a live-race entry point |
| **Yard** | Horse list, horse profile (Overview / Form / Training / Staff opinion / Finance), group regime editor | Sortable by fitness, fatigue, next run, mark; swipe to set regime; traffic-light soundness |
| **Racing** | Race finder, entries, declarations, race card, live race, result | Filters persist per horse; declaration sheet with jockey booking and headgear; live race = commentary + position strip |
| **Market** | Sales catalogues, claimers this week, private offers, my listings | Watchlist; agent notes; auction room screen |
| **Office** | Three tabs (3 Dec 2026): Finances (bank, month, fee, statements), Staff (the assistant's rules, staff, owners), Standings (our place, reputation and integrity, the trainers' table, the season's twenty leading horses by prize money, each opening the horse); careers and the developer's door under all three | Monthly P&L chart; owner mood list; facility shop |

**Home** is the day's front page (decided 2 Dec 2026; simplified 3 Dec 2026, when the Today panel and the local meetings list were cut as noise: the entries are what the day is about). The headline strip, then one **Entries** panel: our runners today with their result once run ("Velvet Ember · 2nd of 11 · Newmarket 3:35", with the starting price once the market exists), tapping to the pre-race screen or the result, then every upcoming runner of ours, however far off, with where each stands (entered; declared with the draw; balloted out), because the season's entries are the plan and the player wants them in one list (3 Dec 2026, when only the week showed). Below it the **Inbox**, which receives real messages: unread first, the count on the header badge, a tap opens the message and marks it read. The header's crest and stable name go Home from any screen (3 Dec 2026); its envelope is a square glass button beside Continue, the badge on its corner, and opens the whole inbox as a list, with a Mark all read button while anything is unread (decided 2 Dec 2026; the button 3 Dec 2026). The first message kind is the **race debrief**: when one of ours runs, the tick (or Start race) emits a message from the assistant trainer in his voice, built from the race's events and the horse's state, saying why it went the way it did ("Not fit enough to make all over 1m2f; he was empty with three to run. Give him ten days and he'll come on a lot for it"), with a line from the owner when the horse is not the trainer's own, pleased, philosophical or annoyed from their patience and the result. Messages are templated per §12 and deterministic from the seed. **The voice does not repeat itself (3 Dec 2026, after a season of play wore three lines thin):** every meaning the yard expresses has six to ten ways of being said, some only when the facts allow (a close win, a tailed-off defeat), and the race or report seed picks; staff opinions, which must stay stable for one horse so the player learns the vocabulary, vary their phrasing by horse instead; the unsaddling line varies by race and horse. A phrase that appears in more than one place ("hardly blew" was in three) is a bug.

**Entries calendar** (decided 2 Dec 2026). The Racing tab has two views, Races (the finder) and My entries. My entries is a month calendar, Monday first, with arrows to move a month; each day shows the number of horses of ours entered or declared that day as a badge, a dot where there is racing, and the current day marked. Tapping a day lists our runners that day below the grid with where each stands, tapping through to the race card, the pre-race screen or the result, and shows that day's meetings as a link into the finder. Past days keep their results for the season.

**Race finder** lists the coming races under a prominent date header, then a sub-header per meeting (track and going), then the races of that meeting, because most days have several meetings. One Filter control opens a sheet with every filter (a distance band or one exact distance, class, race type, age, track, one meeting, open for entries); the list itself carries no filter strips and no race count. Home's "Local this week" opens the finder narrowed to that one meeting. A horse's profile opens the finder as its own screen, "Find a race", narrowed to the races that horse could run in, with a back arrow to the horse (3 Dec 2026: pushing the Racing tab sent Back home). The entry sheet lists only the horses that can run in the race, with any already entered, and confirms before entering: the horse, the race, the day and the off time, the fee and the balance after it, and when declarations fall due. The race card's headline strip is five facts with centred labels: the trip with the surface named under it behind a dot in the surface's colour, the going (or the forecast before it is announced), the winner's prize, the entry fee due today (supplementary once entries have closed) and the runners or entries; no verdicts about our horse live in the header, those belong to the pre-race screen and the inbox (decided 2 Dec 2026). **A pattern race opens on its own masthead (4 Dec 2026, when a pill beside the name did not make a Group 1 feel like one):** on the race card and the pre-race screen the plain title gives way to a panel in the grade's metal, gold for a Group 1 with the trophy as a watermark, silver for a Group 2, bronze for a Group 3, dark black type for Listed, with the level spelled out between rules ("Group One"), the name large and centred, the day and the course, one line on what the grade means, the fund large in the metal with the winner's share beneath, and the screen's own facts line last. Elsewhere a pattern race wears its level as a small badge wherever the race is named: the code only (G1, G2, G3, L; a trophy was tried and dropped the same day as clutter), gold for a Group 1, silver for a Group 2, bronze for a Group 3, a quiet plate for Listed, small beside the title in the finder, as the level in place of the class on a horse's form lines, and in the result's title. Each row says on the right what the player can do: how many of their horses are eligible while entries are open, "No entry" once they have closed, the declared field once declared, and "1 entered" in green when one of theirs is in. (decided 2 Dec 2026)

**Yard views** (decided 2 Dec 2026). The Yard's tab strip selects which columns its one-line rows show; sorting is by tapping a column header, again to reverse, with an arrow on the active one, remembered per view. The name column is always first and a row always opens the profile. Views: **General** — age/sex, type, mark, next run (default, sorted by next run); **Fitness** — fitness, fatigue, freshness, wellbeing, regime, each with its day-on-day arrow, and the regime cell opens the profile on its Training tab; **Attributes** — SPD, ACC, STA, CRU, GTE as perceived numbers in band colours with "?" where the band is still wide, so tapping a header finds the fastest horse; **Form** — runs, wins, last run ("2nd Nmkt 7f"), form figures ("315", no dashes, 3 Dec 2026), best rating achieved (the best single run read against the paper's par table, or the OR if higher); **Owners** — owner, fee per day, value, earnings, owner mood as a small pill. Headers are the 10px uppercase labels; rows stay 40 px so twenty horses fit. A view whose columns outgrow the screen scrolls sideways as one table, the name column never narrower than it needs (3 Dec 2026: the Form view had crushed names to a dot). Day-on-day arrows read the state the tick snapshots each morning.

**The assistant** (decided 3 Dec 2026; §6 "The assistant trainer runs the yard"). Office's Staff tab carries a line saying how many horses are with the assistant and opening the Assistant screen: the standing rules at the top as option pills (easy after a run on or off and for how many days, the freshness floor, the target fitness, strong work allowed, idle horses brought forward), then every horse in training as a row with today's regime code, why ("after a run", "building", "ticking over"), and a pill that says Assistant or Trainer and flips on a tap. The horse's Training tab shows the same: today's regime with its reason, who chose it, Change regime (which takes the horse into the trainer's hands) and Hand to the assistant, and below it the build-up strip when the horse has a target. The Yard's regime column shows today's regime, whoever chose it. The race card's footer gains an Aim button beside Enter while the race is open and not today, opening a sheet of our eligible horses; Home lists each target as an Aim row after the entries, and the horse's profile shows it under its entries with Drop (3 Dec 2026). The secretary's notes are the `reminder` message kind, signed The office.

**The race leaves a trace** (decided 2 Dec 2026). In the Yard, a horse that ran in the last two days shows it in the Next column, "Ran · 2nd" today and "Ran Sat · 2nd" after, in the muted colour, and the fatigue number is coloured on its band so a tired horse is visible at a glance; sorting by next run puts today's runners first. On the horse profile the fitness cell shows the change the run made, the Form tab's new line carries the yard's note and every form line opens the race's result, and the Staff tab shows the debrief as its latest quote.

**Horse profile** is the most-used screen and gets the most care: name, age, sex, pedigree line, owner; the five dynamic states as small bars; the staff opinion block ("Assistant: a sprinter, probably best on fast ground, hard to get fit"); last five runs; the horse's entries coming up, each a row with the race, the day, the track and the off time and where it stands, tapping through to the card, the pre-race screen or the result (decided 2 Dec 2026); and action buttons (Enter, Set regime, Vet check, Sell). The tab strip sits directly under the headline strip, and the entries coming up, and the target, sit under it on the Profile tab only (3 Dec 2026: above the navigation they read as part of the summary; later that day they left the Form tab, which now carries a Results heading over the runs and nothing else). The headline strip is three numbers (decided 3 Dec 2026, when five crowded it): the mark, fitness (age for a horse that is not ours) and the form figures; prize money, what of it reached the yard, and the value live on the Finance tab.

**Live race** is the rolling race view of §8 "Presentation" over a scrolling commentary, with a speed control (1× real time, 2×, 4×, Skip to the frozen finish; the speed last chosen is kept on the device and the next race starts there, 3 Dec 2026). The player's horses are highlighted. After the line: result, SP, distances, sectionals, in-running comment, staff note, and the fatigue/injury outcome in plain words. Once the field has eased to a canter (decided 3 Dec 2026) the **result flashes in** over the screen and, once the card is on screen, the live view folds away beneath it (never before: the panel showed under the field for a beat): the winner large with its silks, jockey, margin, time and prize, then every runner in finishing order, scrollable, with silks, jockey, the margin to the horse in front and the prize; a tap outside or Close dismisses it and leaves the result panel underneath; when one of ours ran and did not win, its placing sits large under the winner ("3rd", ours, lengths behind, prize). **The unsaddling** (decided 3 Dec 2026, because after the result the player was dropped back at the yard with nothing to mark the moment). When one of ours ran, the result's Done button reads Unsaddle and leads to the unsaddling screen ("Winner's enclosure" after a win), not the yard: our horse's silks large and its placing larger still ("WON", "2ND", of how many), the margin and who to, the prize and what reaches the yard (our ten per cent, or the lot less the jockey's share when the horse is the trainer's own), the assistant's debrief in his voice (the same words that went to the inbox, so nothing is said twice differently), the owner's line when there is one, and the horse afterwards in plain words (how much the race took out, whether it sharpened him, the yard's note). One block per runner of ours, folding in one after another. Buttons: the horse, Back to the yard, Race card. The unsaddling is offered once: after it the result's button reads Done (3 Dec 2026).

**Pre-race screen.** When the overlay stops at "Our runner today", or the player opens such a race on race day, a pre-race screen comes before the live view: the field as a strip of each runner's silks with its racecard number beneath and ours on an accent tint, the declared going, the course note, our horse under its silks with the booked jockey and claim beneath the name, the numbers (mark, fitness, fatigue coloured on its band, freshness), then the trip and the ground as two verdicts in words, green for us and red against ("1m · right trip", "Gd-Fm · against him"), the draw and weight in the heading, and under the title the money, the winner's prize, the fund and how far down the places pay (3 Dec 2026, when the pre-race screen said nothing about what was at stake); a **Jockey instructions** heading over the three instruction rows; one instruction block per runner of ours (tactics, effort, position, §7) with a one-line reading of what those instructions mean on this course from its character ("Holding up at Chester means needing luck"); and a big Start race button that runs the race there and then, writes back exactly as the tick would and opens the live view, or Skip to result. Several player races on a day are taken in off-time order, each with its own pre-race screen. (decided 2 Dec 2026)

**New career flow** (decided 2 Dec 2026, replacing the name-your-stable stub of the Careers screen; the Careers list stays and is reached from Welcome's Continue). **Welcome** is the first screen on every cold start: the welcome hero (a horse at full stretch, its head in the upper-middle third, under a gradient that darkens from 45% down; decided 3 Dec 2026, replacing the course photo and its wash on this screen only) with a slow push-out, the title as a chrome-bevel display treatment and the buttons fading in after it, "A racing life", the title, the one-line promise, New career and Continue · <last stable> with last played and the version; Continue goes to the Careers list, or straight into the only career. **Who you are (1 of 2)**: the player's name, the stable name suggested from the surname plus House, Lodge or Stables and editable, the region as four option pills (Newmarket, North, South, Midlands: it sets the local tracks and travel costs and nothing else), and the silks picker with a live jacket preview and the racecard text that update on every tap with no lag (that feedback is what makes choosing colours fun), body design pills, colour rows for the body, the second colour, the sleeves and the cap, sleeves and cap design pills; a change that would make a pattern vanish is repaired on the spot rather than refused. The world is built quietly as soon as the seed is known, so when the chosen combination already belongs to an owner in it the picker says so in a quiet line ("J. Hartley already races in these") with a one-tap "Make them mine anyway" that nudges the cap design to the nearest free combination, never a block. The player's name becomes the name of the player stable's trainer, the stable name the yard's, and the region moves the yard to that region's travel hub (Newmarket, Malton for the North, Lambourn for the South and, until a Midlands hub exists, for the Midlands). The seed under Advanced with Randomise; Start · build the world shows the build behind the day-tick overlay's look with the lines landing one by one, and holds it long enough to read whatever the phone's speed. Welcome keeps a 96 px square above the title for the game's crest when the artwork lands. **The sales (2 of 2).** Decided 4 Dec 2026: the choice of start is retired and every career begins at the sales; a built world goes straight to the catalogue, and Back from it drops the world. Owners will come to the yard as its reputation grows, which is the later step, not built yet; the first-owner start stays in the code and below for that day. **Go to the sales**: up to £30,000 on two or three horses of the player's own from a ten-lot catalogue, mostly unraced two-year-olds with a few in training rated no higher than about 70, the player paying their keep and keeping everything they win. **Pick your first owner** (gentler; never "patron", which is not a thing): one of three owners of different types sends two horses and pays the fees; the player keeps 10% of what they win. The three owners and their six horses, and the ten sale lots, are generated for the purpose when the world is built, never lifted out of an AI stable, so the choice never disturbs the generated world; the owner's horses come from the breeder, from a yard that is closing, or from a private purchase, and the message on day one says which. Either way the player registers their own silks that day. The **Catalogue** shows the sale, the budget as a bar with bought, outbid and to come, "box for 3 at most", the lots as one-liners with estimate, In the ring, Bought £x or Outbid, and Lot n · bid now / Leave with n; leaving with no horses is allowed only with a warning. The **Lot** screen is the horse as a press card at near-maximum uncertainty (§5 Public estimates), the assistant's view with a price ceiling, then the bidding panel: the reserve as the large figure (one sealed round, so there is no running price), who else is in with the agent named, a −/+ stepper in £500 steps from the reserve to what is left of the fund, budget left and the monthly keep, Bid £x and Let him go; after the hammer the same screen says who got him and for how much, what each of the room bid, and the silks switch to the player's on a win, then Next lot returns to the catalogue; one sealed round per lot against two or three AI bidders drawn from a room of a Newmarket agent, the sharpest-eyed AI trainers and a couple of wealthy owners, whose valuations blend their own perceived estimate (noise set by their eye for a horse, the agent a shade sharper than anyone, so the agent's name is one to fear) with the public estimate and how much they want the horse that day; the highest bid at or above the reserve wins at that bid, a tie goes to the room, lots in order. The yard's own view on the lot screen is a price ceiling read with the player's trainer's eye, noisy in the same way. **Day one** is Home with a welcome message from the assistant (the head lad in a yard without one, the game itself in a yard with neither) naming the horses, the terms of the start and the week's local meetings, and, with a first owner, a note from them saying where the horses come from, what they hope for and how patient they are, with the fees; the first week's local meetings, within 150 km of the yard, sit under Today as rows into the race finder; the career is saved the moment the start is chosen. Message kinds `welcome` and `owner_note` join the inbox (decided 2 Dec 2026).

**Day tick overlay.** Pressing Continue dims the screen and shows a modal with the date rolling forward and a short log of what the tick is doing, one line per step as it completes: "Entries close: 3 of ours entered", "Declarations, Kempton", "Racing: 31 races at 4 meetings", "Our runner: Velvet Ember, Newmarket 3:35", "Marks reassessed: Nereid 79 → 81", "Fees paid: £1,240". The log is generated from the events the sim already emits for the tick, never written separately. The overlay stops when something needs the player: a runner of ours today (with "Watch" / "Skip to result"), a message that needs an answer, an injury, an owner decision. Otherwise it closes on its own and the next day's inbox is on screen. "Advance to date" uses the same overlay, shows the days ticking past and stops at the same events. On the device it must feel instant for a day and take under a second per week; the sim is fast enough, so the overlay's minimum display time is set by readability (about 600 ms), not by work.

**Careers screen** (decided 2 Dec 2026). The app opens on a Careers screen, never straight into a world. Each saved career is a row: stable name, the in-game date, horses in training, balance and when it was last played; Continue opens it. New career asks for a stable name; the seed is random and shown, editable under an Advanced toggle so a known world (seed 42 for testing) can be recreated; the game then starts on the generated world, on that world's first day, after How you start. Deleting a career asks once. A career saved by an older version of the game stays in the list, marked as such, and opening it offers a new career instead of failing. Office → Careers returns to the list, and the dev screen's Regenerate becomes "New career from this seed".

**Toasts** (decided 2 Dec 2026). An action that changes the world and leaves the player on the same screen gets one short confirmation: a glass toast rising from above the tab bar with the accent on its left edge, a one-line title ("Entered · Velvet Ember", "Regime · Work mornings") and an optional second line with the facts (the race, the day, the fee), gone on its own after about two and a half seconds or on a tap, one at a time. Toasts never carry a decision and never replace an inbox message; anything the player might need to find again goes in the inbox.

**Information density rules:** every list row answers "do I need to do anything about this?" without opening it; every number the player compares across horses is in a sortable column; descriptions carry the uncertainty ("probably", "looks like") and numbers never claim precision they do not have.

**Accessibility and reach:** minimum tap targets 44 pt, dynamic type supported, no colour-only meaning, full offline read access to the last synced state (actions queue until online).

## 15. Technical architecture

The single most important technical decision: **all game logic lives in one pure TypeScript package (`@stable/sim`) with no I/O**, imported by both the Vercel API and the app. The server is the source of truth and runs the day tick; the client can run the same code to preview outcomes, render race logs, and validate actions offline. A web harness that imports `@stable/sim` directly is how the game gets tuned long before the mobile UI exists.

> **Architecture (diagram in the original doc):** Expo mobile app → (HTTPS: advance, actions, race logs) → Vercel API (Node functions, runs the day tick) → (Drizzle) → Supabase Postgres. The app, the tuning harness and the API all import `@stable/sim`; `packages/content` holds tracks, fixture templates, archetypes, names and text templates as JSON.

The app and the harness never talk to the database; only the API does, and all three run the same simulation code.

### Components

| Component | Choice | Why |
| --- | --- | --- |
| Mobile app | React Native with Expo (managed workflow, EAS Build), TypeScript, Expo Router | Fastest path to both stores for one developer; OTA updates for balance patches |
| State and data fetching | TanStack Query + a small Zustand store; SQLite (expo-sqlite) cache of the last synced world slice | Offline reads, instant lists, optimistic actions |
| API | Vercel serverless functions (Node runtime, not Edge, for CPU-bound sim), tRPC or plain REST with Zod schemas shared from `@stable/sim` | Type-safe end to end; one repo |
| Database | Supabase Postgres with Drizzle ORM (you already use Supabase) | Relational fits the domain; Supabase branching gives a DB per preview deploy; free tier covers development |
| Auth | Supabase Auth; Sign in with Apple and Google | Required for cloud saves; keep it boring |
| Jobs | None in v1: the day tick runs inside the request that advances time. Vercel Cron only for housekeeping | Single-player means no background world |
| Sim package | `@stable/sim`: entities, generators, race engine, day tick, AI, handicapper, valuation; seeded PRNG (e.g. `seedrandom` or a xoshiro impl) | Determinism, testability, shared by every client |
| Tuning harness | Node CLI in the monorepo: generate a world, run N seasons, emit CSV/JSON stats | The balance loop in §17 |
| Content | JSON/CSV in the repo: tracks, fixture templates, name lists, archetypes, text templates | Version-controlled, diffable, LLM-assisted authoring |
| Observability | Sentry on app and API; a sim-invariant checker that asserts conservation of money and sane distributions after every tick | Catch economy leaks early |

### Save model

A save is one **world** row plus its entity tables, keyed by `world_id`. All world tables carry `world_id` so a save can be exported, copied (for debugging a player's bug report) and deleted in one go. Advancing time is a single transactional request: `POST /worlds/{id}/advance {toDate}` runs the ticks, writes the new state, and returns the events and the player's race logs. For long skips the server advances in chunks and streams progress. A save is also fully reproducible from its seed plus its action log, which is both a cheat-proofing mechanism and the best bug report format imaginable.

**Local saves (v1 on the device)** (decided 2 Dec 2026). Until cloud saves exist the device runs the tick and careers live on the device in SQLite (expo-sqlite): one `career` row per save carrying id, name, seed, in-game date, created and updated timestamps, the sim schema version it was written with, and the World serialised as JSON in the sim's own Zod shape, so loading is `WorldSchema.parse` and nothing else. Race logs are kept out of the World blob in their own table keyed by career and race, written once when the race runs and loaded on demand for a replay, so the main blob stays the size of the world rather than of the season; the World in memory carries only the logs of the current session. The app saves on its own: after every tick and after any player action that changes the world (an entry, instructions, a regime, a message read), coalesced to at most one write a second, and at once when the app goes to the background; never while a tick is running. Integrity: a save whose schema version differs from the running sim is offered a new career, never parsed blind and never deleted; a failed parse never deletes anything. Cloud sync through the API comes later and reuses the same World serialisation.

### Cost envelope

Hobby-tier Vercel and the Supabase free tier run this for near zero at a few hundred players. CPU is the constraint: a 50-second function limit comfortably covers a one-month skip at the §12 budget. If it ever is not enough, the day tick moves to a small long-running worker (Fly.io or Railway) with no change to `@stable/sim`.

### Repo layout

```
apps/mobile        Expo app
apps/api           Vercel functions
apps/harness       tuning CLI and web prototype
packages/sim       pure game logic + schemas
packages/content   tracks, calendar templates, names, text
packages/db        Drizzle schema and migrations
```

## 16. Data model

Two groups of tables: **reference data** (tracks, jurisdictions, templates), kept in the repo as content and copied into each world at generation so a later content fix never alters an existing save, and **world data** keyed by `world_id`. Hidden attributes live in a JSONB column so the schema does not churn during tuning; anything queried or sorted (ratings, dates, money) is a real column.

### Reference tables

| Table | Key fields |
| --- | --- |
| `jurisdiction` | code, name, currency, rating\_scale, going\_terms, rules JSONB |
| `track` | jurisdiction, name, lat/long, nearest\_hub, topography JSONB, prestige, drainage, facilities |
| `course` | track, variant name, code, surface (turf/AW type), handedness, distances\[\], straight\_length, draw\_bias JSONB |
| `fixture_template` | jurisdiction, week, weekday, track, meeting\_type |
| `race_template` | fixture\_template, slot, race\_type, class, pattern\_level, distance\_f, age/sex conditions, rating\_band, base\_prize, fixed\_name (pattern races only) |
| `archetype` | name, attribute means and covariances JSONB, code affinity |
| `name_list`, `text_template` | content for generation and media |

### World tables

| Table | Key fields |
| --- | --- |
| `world` | id, user\_id, seed, current\_date, difficulty JSONB, player JSONB (name, stable name, region, silks, start), created\_at |
| `stable` | world, name, trainer\_person, is\_player, yard, reputation, integrity, balance, overdraft\_limit, box\_count, facilities JSONB, fee\_per\_day |
| `person` | world, role (trainer/jockey/owner/staff), name, nationality, dob, attributes JSONB (hidden), reputation, stable (nullable), contract JSONB, relationship\_to\_player |
| `owner_profile` | person, wealth, patience, ambition, loyalty, interference, preferences JSONB |
| `horse` | world, name, sex, dob, sire\_text, dam\_text, archetype, stable, owner, true\_attrs JSONB, state JSONB (fitness, fatigue, freshness, condition, form\_cycle), running\_style, headgear, status (in\_training/injured/retired/for\_sale), value |
| `horse_perception` | horse, stable (the perceiver), attr, mean, sd, updated\_at |
| `horse_rating` | horse, jurisdiction, code, mark, runs\_count, last\_assessed |
| `injury` | horse, type, severity, started, days\_out, recurrence\_risk, permanent\_effects JSONB |
| `training_regime` | horse, week\_start, regime, gallop\_type |
| `work_report` | horse, date, rider\_person, text, perception\_delta JSONB |
| `fixture` | world, date, track, going, weather JSONB, abandoned |
| `race` | fixture, race\_template, name, distance\_f, course, class, prize\_fund, conditions JSONB, entries\_close\_at, decs\_close\_at, status |
| `entry` | race, horse, stable, entered\_at, declared, drawn, weight, jockey\_person, headgear, instructions, withdrawn\_reason |
| `race_result` | race, seed, log (compressed JSONB), winning\_time, sectionals JSONB |
| `runner_result` | race, horse, position, distance\_behind, sp, in\_running\_text, fatigue\_added, stewards\_flag |
| `transaction` | stable, date, category, amount, counterparty, reference (race/horse/person) |
| `sale`, `sale_lot`, `bid` | catalogue, lots with reserve and vendor, bids by stable |
| `message` | world, stable, date, kind, from\_person, subject, body, actions JSONB, read\_at |
| `achievement` | world, key, achieved\_on |
| `action_log` | world, seq, date, action JSONB (every player decision, for replay and bug reports) |

**Indexing notes:** (`world_id`, `date`) on everything time-based; (`world_id`, `stable_id`) on horses, entries, transactions; a partial index on `race.status = 'open'` for the race finder. Expect \~12,000 horses, \~9,000 races and \~120,000 runner results per world per season, so a five-season save is a few hundred MB uncompressed; archive race logs older than two seasons to cold storage or drop them.

**Validation:** Zod schemas in `@stable/sim` are the single definition of every entity; the DB schema, API types and app types are derived from them.

## 17. Balancing and tuning

Balance is done in the harness, not in the app, against **measurable targets taken from real racing**. Every change to the engine or the generators re-runs the suite; a change that moves a target outside its band fails CI. The targets below are starting bands to be refined against real GB/IRE figures when the data is compiled.

| Metric | Target band | Why it matters |
| --- | --- | --- |
| Favourite strike rate | 30–35% | The market and the engine agree about as much as in real life |
| Winners at 20/1 or bigger | 4–7% of races | Upsets exist, but rarely |
| Mean winning distance, 1m flat handicap | 1–2 lengths | Field compression feels right |
| Front-runner win share, 5f vs 1m4f | \~30% vs \~12% | Pace model produces real tactical texture |
| Draw effect at known biased tracks | Measurable, 1–3 lb | Placement skill rewarded |
| Injuries per 100 runs (flat / NH) | \~1.5 / \~4 | Soundness decisions matter without being cruel |
| Fallers per chase | 8–12% of runners | NH risk feels real |
| Horses improving 10+ lb in a season | 15–25% of 3yos | Development creates stories |
| Repeat Group 1 winners | 35–50% win again at the level | Class is persistent |
| AI stable bankruptcy rate | 1–3% per season | World is stable but not static |
| Player survival, Classic preset, naive play | 40–60% at 18 months | Hard but fair |
| Player survival, Classic preset, informed play | 85%+ | Skill is rewarded |

**Method.** The harness generates a world from a seed, runs an AI stable in the player's slot using three scripted policies (naive, sensible, exploitative), simulates five seasons, and writes per-season stats. In v1 (decided 2 Dec 2026) `pnpm harness econ` runs the first two through the same functions the app calls, never reading a hidden attribute: **naive** enters every horse in training in the first race that will have it, three to fourteen days ahead, and leaves regimes and the fee alone; **sensible** sets the fee to the going rate, works a horse until fitness 70 then ticks over, goes easy for five days after a run, and enters only a horse at fitness 65 or better and fatigue 45 or less, preferring meetings within 150 km, handicaps whose band holds the mark, and the lower classes. Both take the first-owner start and start their own pending races as the pre-race screen would. Seasons roll on by instantiating the fixture template a year later with ids continuing after the world's; retirements and intake at roll-over come with the world tick. Monte Carlo over 50 seeds gives distributions, not anecdotes. The exploitative policy exists to find degenerate strategies (run every horse every week; only claim; never train) so that they can be nerfed before a player finds them.

**Economy conservation.** Every tick asserts that money entering the world (prize funds, owner wealth) equals money leaving plus balances, so leaks and dupes are caught immediately. Horse value totals are tracked the same way.

**Perception calibration.** The gap between perceived and true attributes is checked for calibration: a 70% confidence band should contain the truth 70% of the time, for every staff quality tier. Mis-calibration is the fastest way to make the game feel unfair.

**Playtesting.** Once the vertical slice exists, five to ten racing-literate friends play for a fortnight on TestFlight with telemetry on: sessions per day, days advanced per session, which screens are used, where saves die. The question to answer is whether people come back tomorrow.

## 18. Phased build plan

The plan is sized for one person working evenings and weekends with heavy AI assistance, roughly 8–12 focused hours a week. Each phase has an **exit gate**; nothing from the next phase starts until the gate is met, because every phase here is a place where a passion project historically dies by scope.

> **Roadmap (diagram in the original doc):** P0 Foundations (gate: deterministic world) → P1 Race engine (gate: stats in band, <5 ms/race) → P2 World + economy (gate: 5 seasons, no leaks) → P3 Web prototype (gate: you play night two) → P4 Backend (gate: month skip <10 s) → P5 Mobile app (gate: day-7 return >50%) → P6 Full content (gate: full year, 3 testers) → P7 Soft launch.

Weeks are indicative; the gates are not.

**Where the build stands (2 Dec 2026, v0.0.3).** Phase 0's gate is met (deterministic world, fingerprint snapshot). Phase 1's engine exists with its speed gate and the rolling race view, but the 100,000-race validation against §17 has not been run. Ahead of the plan's order, the device already runs a day tick with entries, declarations, training regimes, results written back and yard learning (the start of Phase 2), local SQLite saves with a Careers list (Phase 3's "local saves"), and the new career flow of §14: Welcome, Who you are with the silks picker, How you start with the sale and the first owner, the catalogue and the lot, and Day one. Still missing from Phase 2: money beyond entry fees and the buying fund, the handicapper, owner behaviour, AI stable decisions beyond entries and regimes, and the five-season leak check.

### Phase 0 — Foundations (weeks 1–3)

Monorepo, `@stable/sim` with Zod schemas for every entity, seeded PRNG, a world generator that produces 1,500 horses, 40 stables, 12 tracks and a 16-week flat calendar from templates. No UI. **Gate:** `generateWorld(seed)` is deterministic and a snapshot test passes.

### Phase 1 — Race engine (weeks 4–8)

The engine from §8, the tuning harness, and the first validation targets from §17. Text commentary generated from the log. **Gate:** favourite strike rate, winning distances and front-runner shares inside their bands over 100,000 races; a 16-runner race simulates in under 5 ms.

### Phase 2 — World tick and economy (weeks 9–14)

Day tick, training effects, fatigue and injury, handicapper, AI stable decisions, entries and declarations, prize money and all fees, owner behaviour. Scripted AI policies in the player's seat. **Gate:** five seasons simulate without the economy leaking; naive policy survival sits in band; the exploit policy has no obvious degenerate win.

### Phase 3 — Web prototype (weeks 15–20)

A plain React web client over `@stable/sim` running in-browser with local saves: inbox, yard, horse profile, race finder, declarations, live race, finances. Ugly is fine. **Gate:** you, personally, want to play it for a second evening. If not, go back to Phase 2 and change the design, not the UI.

### Phase 4 — Backend and persistence (weeks 21–26)

Vercel API, Postgres via Drizzle, auth, `advance` endpoint, action log, save export. The web prototype switches to the API. **Gate:** a save survives a redeploy; a one-month skip returns in under 10 s.

### Phase 5 — Mobile app (weeks 27–40)

Expo app with the five tabs from §14, SQLite cache, offline reads, push for "your horse runs today". **Gate:** TestFlight build with ten friends for two weeks; median return rate on day 7 above 50%.

### Phase 6 — Content to full v1 (weeks 41–52)

Full GB/IRE track set, National Hunt code, full-season fixture template, 12,000 horses, media layer, sales, achievements, difficulty presets, onboarding. **Gate:** a full in-game year played start to finish by three testers without a game-breaking bug.

### Phase 7 — Soft launch

Store listings, privacy policy, Sentry, a Discord or forum, a pricing decision (§19). Launch in one or two English-speaking stores, watch telemetry for a month, then decide on the next jurisdiction.

### Working practices

- Keep a `DESIGN.md` next to the code that is this document's living version; every tuning decision is a dated line.
- Use AI for: scaffolding, test generation, text template libraries, name lists, track data compilation (then verify by hand), the harness, and rubber-ducking the engine maths. Keep your own hands on the engine and the economy: those are the parts where your 30 years of watching racing is the asset no model has.
- Ship the harness stats to a dashboard early; it becomes the project's heartbeat and a pleasing thing to look at on days when the UI is not fun.

### Setup checklist: from nothing to a repo ready for Phase 0

Five short sessions. Session 1 is accounts and can be done alone in about 45 minutes; sessions 2–5 are pairing sessions with Claude Code and each ends with something that runs. Supabase holds real data from the end of Session 3; the first race you can watch arrives in Session 5. Nothing here needs the Apple or Google developer accounts yet; those wait for Phase 5.

**Session 1 — accounts and local tooling (solo, \~45 min)**

- [x] GitHub: private repo `stable-manager`, `main` as default branch, invite nobody yet
- [x] `Node 26 LTS (via winget on Windows) and pnpm 12 (npm install -g pnpm, then pnpm setup); pinned in .node-version and packageManager`
- [x] Vercel: account linked to the GitHub org/user; install the Vercel CLI (`pnpm add -g vercel`) and `vercel login`
- [x] Supabase: new project `stable-manager-dev` in a US East region; save the project ref, database password, anon key and service-role key to your password manager
- [x] Supabase CLI (`brew install supabase/tap/supabase`), then `supabase login`
- [x] Expo: account at expo.dev; `pnpm add -g eas-cli` and `eas login` (used from Phase 5, harmless now)
- [x] Xcode with the iOS simulator installed and opened once (macOS), or Android Studio with one emulator image
- [x] Decide the secrets habit now: an `.env.example` in the repo, real values only in `.env.local` and in Vercel/Supabase dashboards, never committed

**Session 2 — monorepo and the sim package (with Claude, \~2 h)**

- [x] pnpm workspace + Turborepo with the layout from §15: `apps/mobile`, `apps/api`, `apps/harness`, `packages/sim`, `packages/content`, `packages/db`
- [x] Shared `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`), Biome or ESLint + Prettier, Vitest, a root `pnpm check` that typechecks and tests everything
- [x] `packages/sim`: seeded PRNG (xoshiro128\*\*), Zod schemas for `World`, `Horse`, `Track`, `Race`, the horse archetype table, and `generateWorld(seed)` producing 1,500 horses; one snapshot test proving determinism
- [x] `packages/content`: `tracks.json` with the first 12 GB flat tracks, hand-checked; a tiny fixture template for a 16-week summer
- [x] `DESIGN.md` (export of this doc) and `CLAUDE.md` with coding conventions so every AI-assisted session starts with the same context
- [x] GitHub Actions: `pnpm check` on every PR

**Session 3 — database and API on real infrastructure (with Claude, \~2 h)**

- [x] `packages/db`: Drizzle schema for `world`, `horse`, `track`, `race` (the subset Phase 0 needs), `drizzle-kit` migrations
- [x] Two connection strings in env: the Supavisor **transaction-mode pooler** (port 6543) for Vercel functions with `prepare: false`, and the **direct** connection (port 5432) for migrations only
- [x] Run the first migration against `stable-manager-dev`; confirm tables in the Supabase dashboard
- [x] `apps/api`: Vercel project (Node runtime, not Edge), `GET /api/health`, `POST /api/worlds` that calls `generateWorld` and writes it; env vars set in Vercel; first deploy from `main`
- [x] Supabase Auth wired on the API side only (verify the JWT, read `user_id`); the app never holds the service-role key
- [x] Row Level Security on every world table scoped to `user_id`, even though the API uses the service role, so a future direct client cannot leak saves

**Session 4 — the app and the first screens (with Claude Code, \~3 h)**

Re-planned on 1 Dec after Session 3: the sim is pure, so the app can render a generated world with no API and no race engine. Screens come before the engine so UI/UX work can start on a phone.

- [x] `apps/mobile`: Expo with Expo Router and TypeScript, owner `jeffenburger`, running on an Android phone via Expo Go; Metro resolving `@stable/sim` and `@stable/content`
- [x] A world loaded locally from `generateWorld(seed)` on launch, with a dev screen to change the seed; the player's stable is a small yard chosen from the world
- [x] Design tokens and a handful of components, dark theme by default: list row, stat bar, pill, card, section header
- [x] Five bottom tabs from §14; Home, Market and Office as placeholders
- [x] Yard: the player's horses, sortable, with fitness, fatigue, mark, age and sex
- [x] Horse profile built properly per §14: header, dynamic state bars, perceived attributes as description plus numeric band, a staff opinion sentence, trip and going profile, action buttons as stubs
- [ ] Racing: the race finder over the generated calendar with distance, track and class filters, and a race detail screen showing conditions and eligibility for each of the player's horses
- [x] A dev screen showing API health from `EXPO_PUBLIC_API_URL`; tag `v0.0.1`

**Session 5 — race engine v0 and the live race screen (with Claude Code, \~3 h)**

The app is the peephole; there is no separate web page.

- [ ] `simulateRace(setup, seed)` per §8 in `@stable/sim`: effective ability, furlong segments, pace and energy, the finish, a compact log
- [ ] `pnpm harness race --seed 42` prints a race log and commentary; `pnpm harness stats` runs 10,000 races against the §17 bands
- [ ] Live race screen in the app: race card, Start, a position strip per segment, scrolling commentary, result with distances and sectionals
- [ ] A "run this race 1,000 times" view showing win share per runner, so eyeballing and distribution checks share a screen
- [ ] The owner's eye test: does 5f at Chester read like Chester, 1m4f at York like York? Everything that does not goes into TUNING.md

After Session 5: wire save and load through the API once there is a game state worth saving, then Phase 1 tuning proper.

**Supabase notes.** Keep one project per environment (`-dev` now, `-prod` at Phase 7) rather than schemas in one project. Use Supabase branching with Vercel preview deploys once migrations are routine, not before. Supabase Storage can hold exported saves and compressed race logs later; nothing in v1 needs Edge Functions or Realtime.

## 19. Risks, decisions and the small-upside path

### Risks

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Scope creep kills the project (the Delphi outcome) | High | Phase gates in §18; a written "not in v1" list; vertical slice before anything else |
| Engine feels random rather than racing-like | Medium | Tuning harness from week 4; calibration targets; racing-literate testers early |
| Perception system feels unfair rather than uncertain | Medium | Calibration tests (§17); always show *why* staff think something |
| Mobile UI for dense data is hard to make pleasant | Medium | Web prototype first so UI work starts from a known-fun game; one screen (horse profile) polished before the rest |
| Vercel function limits on long skips | Low | Chunked advance; sim is portable to a worker |
| Real track names and data attract objections | Low | Factual data about public venues; no logos, no sponsor names, no real race names, no real people. Review store policies before launch |
| Burnout | High for any side project | Phases end in something playable; the harness dashboard gives visible progress on quiet weeks |

### Decisions taken

- [x] Jurisdiction for v1: GB/IRE. Australia is the first expansion (decided 1 Dec 2026)
- [x] Numeric attribute bands visible by default, with a setting to hide them
- [x] Owner-sent horses can be refused, at a relationship cost
- [x] Flat only in v1. Jumps is a separate jumping engine and ships as a later module; no code choice at start
- [x] Saving: save at any time, as many careers as the player likes; Ironman (no reload) is an opt-in preset for players who want to be kept honest
- [x] AI stables enter during the same entry window as the player, so final fields are whatever everyone entered; nothing is re-planned around the player's entries
- [x] Domestic racing only in v1; no travel abroad
- [x] The player starts with a 12-box yard that the start choice fills: two horses from a first owner, or up to three of their own from the sale; the two-horse stub of earlier the same day is gone (decided 2 Dec 2026)
- [x] Public horse profiles: every horse shows stats; rivals' are the press's estimate from form, the player's are their yard's (§5) (decided 2 Dec 2026)
- [x] Money is a ledger on the player's account with conservation asserted every tick; fees invoiced monthly in arrears with the yard's outlays recharged, prize money on the day with the cuts at source, costs as they fall (§10, decided 2 Dec 2026)
- [x] A new career runs Welcome → Who you are (name, stable, region, silks) → How you start (sales or first owner) → Day one; the player's own horses are owned by their trainer person and carry the registered silks (§10, §14) (decided 2 Dec 2026)
- [x] Saves are local first: SQLite on the device, one row per career, the World as JSON in its Zod shape, race logs in their own table; the app opens on a Careers screen; cloud sync later reuses the serialisation (§14, §15) (decided 2 Dec 2026)
- [x] Continue runs the day tick behind an overlay whose log comes from the sim's tick events and which stops only for things that need the player (§4, §14) (decided 2 Dec 2026)
- [x] The testing slice is wider than the vertical slice: 28 tracks, ~18 meetings a week, 64 stables, 3,000 horses (§3); the ordinary meetings come from a generator over a spec table, the festivals stay hand-written (decided 3 Dec 2026)

### The small-upside path

The honest commercial frame: a niche management sim for racing fans, with a devoted audience that already pays for Football Manager and Out of the Park Baseball, and a small existing competitor set to learn from (long-running PC stable sims, mobile horse-racing managers, and premium text sims in other sports). A premium one-off price (£7–£12) with no in-app purchases fits the audience, the single-player design and the solo-developer reality; a free demo season on the web prototype is the marketing. Expansion content (a new jurisdiction, a breeding module) can be paid DLC later. The business goal for year one is simple: cover hosting and store fees and have a few hundred people who care. Anything beyond that is upside.

## 20. Appendix: scales and reference formulas

These are starting values for the harness, expected to change.

**Attribute scale.** 1–100 for every true attribute. Overall ability maps to the handicap scale as `mark ≈ 0.9 × ability + 25` (flat), so a 100-ability horse is a 115 horse and a 40-ability horse is a 61 horse. Jumps use `1.2 × ability + 40`.

**Trip curve.**

```latex
f_{trip}(d) = \exp\left(-\frac{(d - d_{opt})^2}{2\,\sigma_{trip}^2}\right), \quad \sigma_{trip} = 1 + 0.06 \cdot trip\_tolerance, \quad d \text{ in furlongs}
```

with an asymmetry factor of 1.3 applied to `(d − d_opt)` when `d > d_opt`, so stepping up costs more than dropping back. Lengths lost per 1% of `f_trip` scale with distance: roughly 0.25 lengths per 1% at 1m.

**Going curve.** Same form over the 1–7 BHA going index (1 = hard, 2 = firm, 3 = good to firm, 4 = good, 5 = good to soft, 6 = soft, 7 = heavy; all-weather maps to standard = 4 with fast/slow at 3/5) with `σ_going = 0.6 + 0.03 × going_tolerance`.

**Weight.** 1 lb ≈ 1 length over 1m4f, scaled linearly with distance: `lengths = lb × d / 12`. A 5f sprint therefore sees \~0.4 lengths per lb.

**Fitness.** Effect on ability: `(fitness − 100) / 6` lb, so a horse at 70% fitness runs 5 lb below itself. Routine work adds \~3 fitness per week; work regimes 6–8; a race 5–10; rest subtracts 4–6.

**Fatigue.** A race adds `base(d, going, class) × (1 − constitution/200)`, roughly 25–45 points; recovery per day \~`2 + constitution/25`. Above 40 fatigue costs `(fatigue − 40) / 5` lb; above 70 doubles injury probability.

**Injury roll per race or hard work.** `p = base × (1.6 − soundness/100) × fatigue_mult × going_mult × age_mult`, with flat `base` around 1.2% per run and NH around 3%.

**Day-term variance.** Per-run ability noise `N(0, σ)` in lb with `σ = 1.5 + (100 − temperament) / 12`, i.e. 1.5 lb for a rock-solid horse, \~9 lb for a monkey.

**Handicapper update.** Winner: `+ (3 + 1.5 × lengths_to_second)` capped at +12; placed within 3 lengths: +1 to +3; beaten 5+ lengths: −1 (flat) to −2 (NH) per run, floor of −3 per assessment. Rating from three runs; a horse that wins a maiden on debut gets a provisional mark. **First mark (3 Dec 2026):** the mean over the horse's runs of `reference − lengths_behind × (12 / distance_f)`, where the reference is the winner's mark, else the handicap band's top, else the class par (105, 96, 88, 78, 68, 58, 50 for classes 1 to 7); a win counts as the reference plus its margin in pounds, capped at 12; plus the handicapper's own `N(0, 1.5)`; clamped to 25–140.

**Perception update after a work morning.** Bayesian update of `(mean, sd)` against an observation with noise `sd_obs = 4 + (100 − rider_feel)/10` lb; a race observation uses `sd_obs = 3` for performance-related attributes and does not update `soundness`. Perception `sd` has a floor of 2 for the best staff.

**Valuation.** `value = base(class) × age_curve × (1 + 0.04 × (public_rating − class_median)) × soundness_history × (1 + N(0, 0.15))`, with unraced stock priced from pedigree text tier and vendor reputation instead of rating.

**Prize distribution.** Winner 60%, second 20%, third 10%, fourth 5%, fifth 3%, sixth 2%; trainer 10% and jockey 7% (win) / 3.5% (place) deducted; jurisdiction-configurable.
