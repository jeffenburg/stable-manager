# Stable Manager — visual design notes (from the mockups, 1–2 Dec 2026)

Source of truth: the Claude Design canvas "Stable Manager — App Mockups", rows 1
and 3 (row 2, a Japanese console flavour, was an exploration and is not adopted).
This folder holds PNG exports of the screens (yard, horse profile, race card, live
race, welcome, new career, start choice, sales catalogue, lot), the mockup HTML
source in `mockup-source/` (read it for exact values; it is not meant to run on
its own), and `racing-bg.jpg`, the background photo.

## Feel

Championship Manager, not a dashboard. Dark glass panels over a racecourse
photo, condensed display type for names and numbers, one orange accent, and
visible depth: panels and buttons are "lit from above" (top highlight, darker
bottom lip, soft drop shadow). Dense, data-first, but playful.

## Background

`racing-bg.jpg` behind every screen, `cover`, anchored at 30% from the top, with a
dark wash that gets heavier down the screen. A screen may name another photo (6 Dec 2026):
the Yard tab sits on `racing-stables-bg.jpg`, the yard from above; the choices are listed
in `SCREEN_BACKGROUNDS` (`apps/mobile/src/ui/assets.ts`) and every one takes the same wash:

    linear-gradient(180deg, rgba(10,16,12,0.30) 0%, rgba(10,16,12,0.50) 40%, rgba(9,12,10,0.72) 100%)

The Welcome screen uses a lighter wash (`.bgw`) so the course is clearly visible
behind the title:

    linear-gradient(180deg, rgba(10,16,12,0.15) 0%, rgba(10,16,12,0.35) 45%, rgba(9,12,10,0.80) 100%)

Big titles sit directly on the photo with `text-shadow: 0 1px 2px rgba(0,0,0,0.5)`.
Everything else sits in a panel.

## Colour tokens

| Token | Value | Use |
| --- | --- | --- |
| bg | `#0d110e` | Fallback page colour under the photo |
| text | `#f3ede6` | Primary text (warm off-white) |
| textSoft | `#e4ddd3` | Secondary lines in headers |
| muted | `#b8b0a6` | Labels, captions |
| faint | `#8d857b` | Inactive tab icons, dashes |
| accent | `#f08a24` | The one accent: active tab underline, our horse, play button, key numbers |
| accentGradient | `linear-gradient(180deg,#ffc98a 0%,#ffa94c 22%,#f08a24 55%,#d26a0e 100%)` | Primary buttons and badges |
| good | `#4fc98a` | Positive: fatigue low, mark trend up, going suits |
| warn | `#e0a33b` | Attention: owner wants a word |
| bad | `#e05a4f` | Injury, live indicator |
| silksBlue | `#1e40af` | Mrs Hartley's silks only; owners' silks never reuse the accent |

Make-up bars (7 Dec 2026, replacing the level bars below the same day): the profile opens with
the make-up line in 13px semibold on the photo ("Quick, sharp from the stalls; doesn't stay"), then two
sections, each the app's section header over its own pane (the user, same day: "proper section
headers like we use around the app"): **Running** (speed, acceleration, cruising, stamina, against
the horse's own level) and **Make-up** (stalls, courage, temperament, balance, soundness,
constitution, against a typical horse), two columns each, a label over each bar. A bar is 10px on the dim track with a
centre hairline (`lines.highlightStrong`): a strength grows right in the accent (`bars.strong`),
a weakness left in blue (`bars.weak`, the one place a second colour is allowed besides the type
codes), each fading toward the centre; under 3% either way draws nothing (typical); unknown is an
empty track. The market's rows carry the same line under the age and OR, in soft 12px text.

*Superseded the same day:* Attribute bars (7 Dec 2026, replacing the coloured numbers; the user, the same day, after a first
drab off-white version with a soft edge for the band: "more colorful and thicker bars", no range): the
profile and the press card show each attribute as a 10px rounded bar on the dim track (`lines.track`),
filled to the yard's best guess in that level's band colour below, from half strength at the start to the
full colour at the end (`bars` in tokens). No number, no range and no legend; how sure the yard is shows
only in the five confidence dots. An unknown attribute (or the press at maximum uncertainty) is an empty
track. No number or range anywhere, the dev screen included (its switch went too, 7 Dec 2026).

Attribute band colours (the bars' fill, never a tile):

| Band | Colour |
| --- | --- |
| 1–40 | `#8d7f72` |
| 41–55 | `#d8c3a8` |
| 56–70 | `#f2b26b` |
| 71–85 | `#f27a1a` |
| 86+ | `#ff5a0f` |

Do not show a numeric legend for these anywhere; the only hint is the five-dot
confidence indicator.

## Surfaces

Panel (`.pane`):

    background: linear-gradient(180deg, rgba(48,56,50,0.95) 0%, rgba(22,27,23,0.95) 35%, rgba(11,14,12,0.96) 100%);
    border: 1px solid rgba(255,255,255,0.13);
    border-radius: 12px;
    box-shadow: 0 12px 28px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.18);

Sheets and confirmations (the entry sheet, the regime sheet, the filter sheet, the
first-owner confirmation) use the same gradient without the alpha (`#30382f` →
`#161b17` → `#0b0e0c`) over an opaque base, so the dimmed screen behind never shows
through them.

Header bar and bottom tab bar: same gradient idea, slightly more opaque (gradient
`rgba(44,51,46,0.98)` → `rgba(9,12,10,0.98)`), with a shadow cast onto the content
(`0 6px 18px` down from the header, `0 -6px 18px` up from the tab bar).

In React Native: gradient layers plus a 1 px top highlight view; outer shadows via
elevation/shadow props. Pixel-identical is not required; the read is.

Primary button:

    background: <accentGradient>;
    border-radius: 10px;  (8–10px; square 38px for the icon-only play button)
    box-shadow: 0 6px 16px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,180,100,0.25),
                inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -3px 0 rgba(0,0,0,0.22);
    color: #12100e;

Secondary button (glass):

    background: linear-gradient(180deg, rgba(255,255,255,0.30) 0%, rgba(255,255,255,0.13) 50%, rgba(255,255,255,0.05) 100%);
    box-shadow: 0 6px 16px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.08),
                inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -3px 0 rgba(0,0,0,0.3);
    color: #f3ede6;

## Type

- Display: **Barlow Condensed** 700/800, uppercase with `letter-spacing: 0.01–0.06em`,
  for horse names (34px), screen titles (30–34px), section tabs (16px), button
  labels (17px), and every number people compare (17–26px, tabular figures).
- Body: **Inter** 400–600. 14px body, 13px rows, 11px captions, 10px uppercase
  column labels with `letter-spacing: 0.05em`.
- Numbers always in the condensed face, right-aligned in columns.

## Components (one of each, used everywhere)

- **Player header** (every screen): stable crest (30px square, orange/green
  diagonal), stable name (condensed caps) + trainer and horses in training,
  balance + "Wk 9 · Tue 23 Jun", inbox icon with unread count, and the
  **Continue** control: a 38px square glossy orange button with a play icon,
  accessible label "Continue to the next day".
- **Tab strip**: a raised, fully rounded bar (radius 10) on its own, with a clear
  gap to the content panel below, never flush with it; tabs are condensed
  uppercase 16px, muted when inactive, off-white with a 3px orange underline when
  active. The same component is used for (a) sections of one thing (horse:
  Profile · Form · Training · Staff · Finance) and (b) **views** of a list (Yard:
  General · Fitness · Attributes · Form · Owners). Tabs are never sorts: sorting is
  by tapping a column header, the active column shows an arrow, and the sort is
  remembered per view.
- **Group header**: the date (or any section) as a prominent divider in the list: condensed
  uppercase 20px title with an optional right-hand slot, a hairline rule beneath, 16px above.
  Sub-headers within a group (a meeting under a date) are 10px uppercase labels.
- **Section header** (between panels: "Entries so far", "Prize money", "Inbox"):
  13px condensed caps, 700, soft text colour, 0.08em tracking, text shadow, with
  an optional caption on the right. The 10px label is for fields and columns only.
- **Headline strip**: 3–5 big numbers in one panel; a small figure may sit beside a value
  (the fitness change after a run, 12px, green or amber), the label stays one word (the horse profile: three, mark ·
  fitness or age · form figures, 3 Dec 2026), separated by hairlines,
  label underneath in 10px uppercase.
- **Attribute table**: two columns, each row a label over its bar (see "Attribute bars"),
  6px row padding, 6px between label and bar, no hairlines.
- **List row** (Yard): 40px, one line: name first, then the columns of the current view
  (General · Fitness · Attributes · Form · Owners from the tab strip). Column headers are
  the 10px labels and sort on tap, with a ▲/▾ on the active one. Numbers that are
  attributes take the band colour, their columns centred, header and figure (7 Dec 2026);
  a day-on-day change shows as a small arrow after the
  number, green when the change is good news and red when it is not (fatigue falling is
  green; everything else rising is green). 20+ rows must fit comfortably. The Fitness view lists
  the horses turned out for the winter in their own table below, under a "Turned out" section
  header with "N away for the winter" on the right (7 Dec 2026).
- **Racecard row**: 44px: number · the silks at 26px · runner (17px condensed) with
  jockey and age underneath · OR · weight · draw, the numeric columns centred under
  their headers, which sort on tap (No, OR, Wt, Dr) with an arrow on the active one.
  Our horse gets a 10% orange tint.
- **Race view**: a horizontal track band in the surface colour (turf `#3f7a3a`, Tapeta
  `#a7855a`, Polytrack `#8b8072`, dirt `#b08a5e`) between two 2px white rails, stands' side at
  the top under the sky and the stands; furlong markers as hairlines with a 10px label; the finish post in the accent.
  Runners are 22px discs in the silks' body colour with the racecard number in 11px
  condensed; ours 28px with a 2px accent ring; no name tag on the leader.
  Scale 18 px per length (3 Dec 2026); the camera keeps the leader at 50% of the width until the
  winning post reaches 92% of it, then holds while the field runs to the post. Under the
  markers a texture scrolls with the camera so the ground is seen to pass: mown stripes
  every 30 px (black at 7%) and a 2×6 px white post every 36 px on both rails. The running
  order carries each runner's racecard number as a 22 px disc in its silks colour before
  the name, so the list and the track read the same way.
- **Staff quote**: italic sentence, name underneath, 3px orange left border for
  the assistant trainer, none for others.
- **Silks**: a 40px jockey-jacket SVG in the owner's colours, inside a 52px
  glass square. No label. Owners' silks never use the game accent; the player's
  own silks are chosen at career start.
- **Bottom nav**: Home · Yard · Racing · Market · Office, 22px line icons, 10px
  labels, active in accent.
- **Toast**: a glass pane with a 3px accent left border, 16px horizontal margins,
  rising from 76px above the tab bar; 15px condensed title, 11px caption under
  it; fades in over 220ms, out over 180ms, stays about 2.6 s; tap dismisses.

## Screens and controls added 2 Dec 2026

### Welcome (hero and title, 3 Dec 2026)
- Background: `assets/welcome-hero.png` (1376 × 768), full-bleed cover at 1.22× with the
  horse's head (focal point 35.5%, 22% of the image) placed at 50% across and 30% down the
  screen, clamped so no edge shows (`lib/hero.ts`). Over it a vertical gradient,
  `rgba(9,12,10,0)` at 45% to `rgba(9,12,10,0.88)` at 100%; nothing of the old wash.
  The course photo stays as the in-game background.
- Title: "STABLE MANAGER" on two lines, Barlow Condensed 800 at 60px, line height 56,
  0.6px tracking, built from layered text: a hard drop in burnt orange `#c96a1c` extruded
  solid 8px down (one copy per pixel; 6 Dec 2026, was 3px),
  a 2px outline in `#1a1410` (eight offset copies), and the face in bone-gold `#f4e6c6`.
  The masked bone-to-gold gradient face is the full treatment once a mask view is in the
  project; the solid face is the stated fallback, never a flat title. No eyebrow (the
  "A racing life" line went, 6 Dec 2026); promise line 14px body; 96px
  crest slot above the title, empty.
- Entrance: hero from 1.06 to 1.0 over 1.2 s (ease-out cubic); title up 12px and in at
  0.3 s over 0.52 s; buttons and meta in at 0.8 s over 0.42 s. Reduced motion drops the
  zoom and the slide. A tap anywhere settles everything at once. The crest's stamp is a
  stubbed function called after the title. Buttons 52px; muted meta line.

### Form controls (new career)
- **Text input**: 44px, radius 8, `rgba(0,0,0,0.35)` fill with an inset shadow,
  hairline border, 15px Inter.
- **Option pill** (`.opt`): 34px, radius 6, condensed caps 14px; selected =
  primary gradient with dark text. Used for region, body design, sleeves, cap.
- **Colour swatch** (`.sw`): 26px disc with an inner highlight; selected = white
  ring plus a 2px accent ring.
- **Section label** (`.lab`): 10px uppercase, 0.06em, muted.
- **Silks preview**: 84px glass square with a 64px jacket, the racecard text in
  20px condensed beside it, a one-line note under.

### Two-way choice (How you start)
- Two **matching** panels with an "or" divider (hairline – OR – hairline in
  condensed caps). Neither panel is pre-selected; no accent border. Each has a
  title, a difficulty tag (Harder = primary gradient tag; Gentler = glass tag),
  two lines of copy, a preview strip, and a footer with a small note on the left
  and an accent "… ›" affordance on the right.

### Catalogue
- **Budget panel**: label, "£spent of £budget" with spent in accent, a 10px bar
  with the primary gradient, a meta line.
- **Lot row**: 52px: lot number (condensed, muted) · vendor colour dot · horse
  name 16px condensed with vendor/age line under · right slot = estimate, "In the
  ring" (good tint, row tinted accent 8%), "Bought £x" (primary tag) or "Outbid"
  (critical tint).

### Lot (bidding)
- Press card: speed and stamina as make-up bars against the horse's own level (an empty
  track while the paper cannot say, 7 Dec 2026; was "?" in the faint colour), ranges with a
  question mark for trip.
- Assistant's view with a price ceiling in his voice.
- Bidding panel: current bid 40px condensed, "who else is in" line, −/+ stepper
  (52px glass buttons) around "Your bid", budget-left and keep-per-month line,
  primary **Bid £x**, text link **Let him go**.

### Pre-race screen
- Field as a strip of the runners' silks (34px jackets, 40px for ours on an accent tint) with the racecard number in a dark pill beneath; going, course note, our horse's headline;
  **Jockey instructions** as three option-pill rows (Tactics / Effort / Position)
  with a one-line reading of what they mean on this course; a big **Start race**
  primary button and **Skip to result** secondary.

### Live race view
- Rolling camera, ~80 m window at 12 px per length, field in the right two
  thirds, furlong markers and rails scrolling right to left, post entering in the
  last furlong. Track band in the surface colour, white rails, stands' side at the top under the scenery.
- Runners: numbered discs in the silks' body colour; ours larger with an accent
  ring. Smooth interpolation at all speeds; 1× is real
  time and the default; Skip goes to a frozen finish.
- Runners under effort: a stride bob (~0.45 s, 1.2–2.4 px, heavier as energy drops), a
  4 px trail in the silks colour behind a quickening runner (up to 36 px plus 10 for a
  logged kick), a white ring on effort, 72% opacity when weakening, a 3 px check when
  blocked, a 4 px lateral overshoot when switched, 1–2 px lateral noise; no cue words
  (tried and dropped 3 Dec 2026). The camera eases at
  6/s, zooms to 1.35× over the last 2f, shakes 2 px on the leader's kick, and runs at
  half speed for the last 50 m of a tight finish while the strip pulses at 7% white.
- Energy bar (experiment, dev toggle): a 3 px track the disc's width 1 px under it,
  filled by energy/100, colour from critical at 0 through warn at 35 to good at 65 and up.
- Layout top to bottom: title with furlongs-to-run and clock, speed controls,
  track, commentary (newest folding in at the top), running order collapsed to
  five with our horse pinned.

### Runner sprite (procedural, 3 Dec 2026)
- 64 × 44 logical px facing right, scaled by transform (1× in the race view, up to 5× in
  the lab). Body capsule 32 × 14 at (18, 14); shoulder pivot (45, 17); neck 19 long and 12 wide at the
  shoulder, 8 at the poll, base 52° forward; head 9 wide and 14 long at 100° to the neck,
  pivoting 5 px down a round poll that overlaps the neck at any angle, one short ear; tail from (19, 15), base 38° back; hips at
  (25, 24) and (45, 24), legs 9 + 9 with a 2.5 px hoof; seat pivot (35, 13), torso 11 long
  at 58° forward, helmet r 4; saddlecloth 11 × 7 at (29, 17) with a 6 px condensed number,
  1.2 px accent border for ours.
- Coats: bay #7a4a24 / points #1f1611, chestnut #a85a2a / #6e3414, grey #b8bcc2 / #6b7079,
  black #242122 / #0d0c0c, brown #4e3120 / #1c110b; far legs in a darker shade.
- Solid fills, no outlines, no eyes. Legs in the coat colour (far pair in the far shade), only
  the hooves dark. Jockey body, sleeves, cap from the silks hexes.
- In the race (view 172 px): sky 0–46 (#3d6fa6 → #9fc3e3), far ground #4f8a3f to the
  stands' rail at y 64, track to the near rail at y 168, shaded rgba(0,0,0,0.22) → 0 over the
  top 56 px. Far layer at half the track's speed: trees #2f5a2b and hedge #3a6b33 on a 260 px
  tile; the stand ends at the post: prestige 4–5 380 px, two tiers, 8 px roof, 46 crowd
  pixels; 2–3 150 px one tier; 1 100 px. Sprites at 0.55, hooves between y 74 (stands' rail)
  and 164 (near rail), chest at local x 56 on the logged position, scaled 1 → 0.88 near to
  far times the camera zoom about the hooves at 88% of the width; trail from (29, 20); Labouring from energy 55 down to 20. Energy bars are in the running order (3 px, max
  120 px, green/amber/red at 65/35), not under the sprites. Winning post: 3 × 24 px
  white pole with an 8 px red disc on the far rail.
- Per runner (3 Dec 2026): phase offset 0..1, stride length ×0.92..1.08 (±4.5% from perceived
  constitution, ±3.5% from the id), body pitch and head carriage ±2°, all from an FNV hash of
  the horse id. Gallop ranges: fore upper −45..+45, hind upper −50..+45, knee and hock to
  −90, suspension lift −3.5 px (flat out −3.8 lower than its raised frame).
- Ground texture (3 Dec 2026): 64 specks per 180 px tile, 2–4 × 1.5 px, dark rgba(0,0,0,0.24)
  and light rgba(255,255,255,0.17) (raised from 0.13/0.09, too faint on the phone), 10 px in
  from each rail; stalls at the start: 26 × 100 px gantry 18 px left of the line, 3 px back
  and roof in #e9e5dc, seven 1.5 px bays at 50% white, a 2.5 px front gate that fades and
  slides 10 px over 0.3 s at the Off; the field pulls up 20 px behind it and walks in; a 7 px strip rgba(255,255,255,0.055)
  along each rail; 1 px harrow lines rgba(0,0,0,0.05) at 38% and 71% of the band. No stripes.
- Unsaddling (3 Dec 2026): title "Unsaddling" or "Winner's enclosure"; per runner a hero
  pane with 72 px framed silks beside the placing at 48 px condensed uppercase (accent for a
  win, green for 2nd–3rd, soft otherwise) over "of 11 · a neck behind X", the name at 22 px,
  jockey · in-running phrase, the money line in green; then the assistant's debrief
  (accent left border), the owner's line (muted left border), "Afterwards". Blocks fold in
  with FadeInDown 420 ms, 160 ms apart. Footer: the horse (secondary), Back to the yard.
  The result card's "ours" block: placing 34 px, 40 px silks, our tint background.
- Result flash (3 Dec 2026): Modal over rgba(5,8,6,0.78), card zooms in 320 ms; winner silks
  64 framed, name 26 px condensed uppercase, jockey, "Won by ½ length from …" with the time to
  hundredths, prize in green; list max 300 px, rows 40 px with 26 px silks, margin to the one in
  front, prize; Close 40 px secondary. The live view fades out over 450 ms as it appears.
- Race view rule (3 Dec 2026): only transforms and opacity are animated per frame. Width,
  left, top and zIndex each force a shadow-tree commit on the new architecture; the trail is
  a 36 px bar scaled from its right end, the head is placed by translate, and the draw layer
  (four across the track) is React state set when it changes. Before: 7 fps on the UI thread.
- Ride (3 Dec 2026): the gallop's body rise and fall is drawn at 0.6 of the keys and its
  pitch at 0.7 (the canter keeps the full amount); flat out frame 0.6 px lower with 1.6 px
  extra air; labouring bounce ×1.4 (was ×1.7). The field bounced like rocking horses before.
- Gaits (3 Dec 2026): canter 0.6 s a stride, gallop 0.45 s, flat out 0.42 s; gait blend
  0.4 s; canter below 70% of par, flat out above 104% or when driven. Flat out is the gallop
  stretched: legs ×1.18, body 1.2 px lower, neck −8° with ×1.3 swing, head −10°, jockey
  lean −6° with a 20° arm pump. Labouring: stride ×0.8, bounce ×1.7, neck +8°, head +4°
  rolling ±10°, tail flat. Pushed: jockey lean −6°, 0.8 px lower, arm pump 28° (the jockey
  was too flat to see at −14° and −12° together). Standing: legs straight, neck +18°, jockey
  lean +12°. Pre-race: canter to post 3 s at 45% speed, 0.02 f stride, facing left; stalls
  1.5 s; ease after the line 2.5 s; result after 2.6 s (3.2 s tight).

### Year ahead (7 Dec 2026)
- Opened from January's short note. The accent eyebrow "The year ahead" over the year in the
  screen-title size; "The spring" section header (right: "Turf from 29 Mar") over a pane of
  the named meetings, one row each: name in 13px semibold with the course under it, the dates
  right in condensed numerals; "Your horses" over a pane, one row per horse: the name in
  condensed caps (the horse page on tap), the race in mind in 13px semibold with "course ·
  date · grade · trip · prize" under it (the race card on tap), and on the right a secondary
  **Aim** button, or an accent "Aimed" pill once aimed. **Aim them all · N** in the footer
  while any are open.

### Where can she win? (race finder, 7 Dec 2026)
- From a horse's race finder, a secondary button "Where can she win?" (he for a colt or
  gelding) opens a pane with the accent left border: the label "Where <adviser> would run
  her", then up to three races, hairlines between, each tappable to its card: the name in
  condensed 18px with the chance on the right ("A good chance" in the good green, "A chance"
  in text colour, "Needs things to go right" muted), date and course under it, then up to three
  angles as 13px soft lines starting "· ". "Tap a race for its card. — <adviser>" and a
  secondary **Thanks** close it.

### Entering from a horse (7 Dec 2026)
- A race opened from a horse's Find a race (or with the filter on one horse) carries the horse:
  its Enter and Aim sheets list that horse alone, eligible or not (with why), and a centred,
  underlined "Show every horse" caption under the list brings the rest back.
- On such a race card the entry button names the horse, **Enter <name>** ("Entered · <name>"
  once in), and opens straight on its confirmation when it can run; when it cannot, the
  sheet shows it with why.

### Watching a gallop (7 Dec 2026)
- The gallop plays in the race view at twice the zoom (`zoom={2}`, the user: "easier to see
  who's cruising"): the camera window half as wide, the horses drawn twice the size, and the
  gallop strip twice as deep (46 to 92 px, within the 172 px view) so the larger horses keep
  their lanes. Races stay at the normal zoom, still closing in over the last two furlongs.

### Day-tick overlay
- Dimmed screen, date rolling, one log line per tick step from the sim's events,
  stops only when something needs the player ("Our runner today" with Watch /
  Skip to result), otherwise closes itself. 600 ms minimum display.
- A runner of ours still to race is named once, over its **Go to the race** button, in
  15px semibold, and not in the log lines above as well (7 Dec 2026). A race already run
  keeps its "Our runner: … — won" log line, with the small caption over Watch / Skip.

### Game over
- Full screen, no header: the date in the critical colour as the eyebrow, "The bank has
  called it" as the title, one line of why, then a pane with the career in two headline
  strips (weeks · runs · wins · places; prize money · fees in · closing balance in the
  critical colour), a caption on what read-only means, and two 48px buttons: Keep the
  save to read (secondary) and Back to careers (primary). In read-only the header's play
  button becomes a padlock, disabled.

### Horse profile header (7 Dec 2026)
- The name, then three lines of 13px text: "2yo grey colt" in bold full-strength text; then, soft, the breeding
  ("Sire (GB) × Dam"); and the owner, "Owned by you" when the player owns it, else
  "Owned by J. Smith", with "· trained by <yard>" on another yard's horse.

### Form tab (horse profile)
- By season, latest first (7 Dec 2026): a section header per year, "2027 · 3yo" with "4 runs · 1
  won · £39,000" on the right, over its own pane of runs. The Finance tab has a "Prize money"
  section: a row per season (season, runs and wins, won, net or the yard's share) and a bold
  Total row; keep or fee and market value stay above it.
- Each run row carries, before the chevron, the mark the handicapper set on the back of it
  (numberMd) over its move as a caption: ▲n in amber, ▼n in green, "new" in the accent for a
  first mark. The headline strip's Mark shows the latest move within 30 days as its small
  note in the same colours; the Yard's Form view has a Mark column with the same arrow.

### Training tab (horse profile)
- An "Overall" section header over the four state bars, then the regime block below.

### Regime block (horse profile, Training tab)
- A "Regime" section header, then one pane: the regime name in 22px condensed caps (the
  two-letter code pill went on 3 Dec 2026; the codes stay in the Yard list), the gallop type
  as a glass pill on the right; the three facts (Ceiling, Per week, Wear) share the row
  equally; the one-line effect in
  13px soft text; three facts in a row (fitness ceiling, per-week up/down, wear on legs
  in words from the regime, never the horse's hidden soundness); an injury line with a
  critical pill when hurt; the Change regime button. The last work report follows as a
  staff quote with the rider and the date; a quiet caption when there is none.

### Public horse page
- Same profile layout as our horses, with a "Press view" pill, Profile · Form ·
  Press tabs, and a caption "the trainer knows more". Never shows another yard's
  perceived view.

## Rules

- Attributes are make-up bars from a centre line, never numbers or tiles (7 Dec 2026).
- No charts on the horse profile beyond the attribute bars. Trip, going, surface and style are words.
- Owners' silks never use the accent colour.
- Type codes: SP sprinter · SM sprinter-miler · M miler · MD middle-distance ·
  ST stayer · AW all-weather specialist · ? unknown. Shown as solid coloured pills,
  one hue per type and never the accent: SP `#b8463d`, SM `#b06a2e`, M `#8f8a2c`,
  MD `#3f8a62`, ST `#3a7aa6`, AW `#7d63ad`, ? `#5e5852` (`typeColors` in tokens.ts).
- `true_attrs` never reach the app; everything shown is perceived.
