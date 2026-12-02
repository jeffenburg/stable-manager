# DESIGN-NOTES addendum — 2 Dec 2026

Merge into `docs/design/DESIGN-NOTES.md` (append, or fold into the matching
sections). Everything here comes from the canvas rows 1 and 3 as they stand now.
Row 2 (the Japanese console flavour) was an exploration and is NOT adopted;
ignore it unless told otherwise.

## Corrections to existing rules

- **Tab strip**: a raised, fully rounded bar (radius 10) on its own, with a
  clear gap to the content panel below. Never flush with the panel. The same
  component is used for (a) sections of one thing (horse: Profile · Form ·
  Training · Staff · Finance) and (b) **views** of a list (Yard: General ·
  Fitness · Attributes · Form · Owners). Tabs are never sorts. Sorting is by
  tapping a column header; the active column shows an arrow; the sort is
  remembered per view.
- **Continue** in the player header is an **icon-only play button**: a 38 px
  square with the primary gradient and a play triangle, accessible label
  "Continue to the next day". No word.
- **Attribute colours**: no numeric legend anywhere. The only hint is the
  five-dot confidence indicator.
- **Silks** sit in a 52 px glass square with no label. Owners' silks never use
  the game accent; the player's own silks are chosen at career start.

## Depth ("lit from above")

Already in the notes; the final values are stronger than first recorded:

    .pane  background: linear-gradient(180deg, rgba(48,56,50,0.95) 0%, rgba(22,27,23,0.95) 35%, rgba(11,14,12,0.96) 100%);
           border: 1px solid rgba(255,255,255,0.13); border-radius: 12px;
           box-shadow: 0 12px 28px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.18);
    primary button  background: linear-gradient(180deg,#ffc98a 0%,#ffa94c 22%,#f08a24 55%,#d26a0e 100%);
           box-shadow: 0 6px 16px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,180,100,0.25),
                       inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -3px 0 rgba(0,0,0,0.22);
    secondary button background: linear-gradient(180deg,rgba(255,255,255,0.30) 0%,rgba(255,255,255,0.13) 50%,rgba(255,255,255,0.05) 100%);
           box-shadow: 0 6px 16px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.08),
                       inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -3px 0 rgba(0,0,0,0.3);
    header bar  gradient rgba(44,51,46,0.98) → rgba(9,12,10,0.98), shadow 0 6px 18px down; bottom bar the mirror, shadow up.

In React Native: gradient layers plus a 1 px top highlight view; outer shadows
via elevation/shadow props. Pixel-identical is not required; the read is.

## New screens and components

### Welcome
- Photo with a **lighter wash** (`.bgw`): 15% at the top to 80% at the bottom,
  so the course is clearly visible behind the title.
- Eyebrow in accent, 16 px condensed caps with 0.18em tracking; title 64 px
  condensed caps; one line of promise in 14 px body; primary and secondary
  buttons at 52 px; a muted meta line (last played, version).

### Form controls (new career)
- **Text input**: 44 px, radius 8, `rgba(0,0,0,0.35)` fill with an inset shadow,
  hairline border, 15 px Inter.
- **Option pill** (`.opt`): 34 px, radius 6, condensed caps 14 px; selected =
  primary gradient with dark text. Used for region, body design, sleeves, cap.
- **Colour swatch** (`.sw`): 26 px disc with an inner highlight; selected = white
  ring plus a 2 px accent ring.
- **Section label** (`.lab`): 10 px uppercase, 0.06em, muted.
- **Silks preview**: 84 px glass square with a 64 px jacket, the racecard text
  in 20 px condensed beside it, a one-line note under.

### Two-way choice (How you start)
- Two **matching** panels with an "or" divider (hairline – OR – hairline in
  condensed caps). Neither panel is pre-selected; no accent border. Each has a
  title, a difficulty tag (Harder = primary gradient tag; Gentler = glass tag),
  two lines of copy, a preview strip, and a footer with a small note on the left
  and an accent "… ›" affordance on the right.

### Catalogue
- **Budget panel**: label, "£spent of £budget" with spent in accent, a 10 px
  bar with the primary gradient, a meta line.
- **Lot row**: 52 px: lot number (condensed, muted) · vendor colour dot · horse
  name 16 px condensed with vendor/age line under · right slot = estimate,
  "In the ring" (good tint, row tinted accent 8%), "Bought £x" (primary tag) or
  "Outbid" (critical tint).

### Lot (bidding)
- Press card at maximum uncertainty: "?" in the faint colour for unknown
  attributes, ranges with a question mark for trip.
- Assistant's view with a price ceiling in his voice.
- Bidding panel: current bid 40 px condensed, "who else is in" line, −/+
  stepper (52 px glass buttons) around "Your bid", budget-left and
  keep-per-month line, primary **Bid £x**, text link **Let him go**.

### Pre-race screen
- Field as a strip of silks discs; going, course note, our horse's headline;
  **Jockey instructions** as three option-pill rows (Tactics / Effort /
  Position) with a one-line reading of what they mean on this course; a big
  **Start race** primary button and **Skip to result** secondary.

### Live race view
- Rolling camera, ~80 m window at 12 px per length, field in the right two
  thirds, furlong markers and rails scrolling right to left, post entering in
  the last furlong. Track band in the surface colour (turf green, Tapeta sand,
  Polytrack grey-brown), white rails, stands' side at top.
- Runners: numbered discs in the silks' body colour; ours larger with an
  accent ring; leader carries a name tag. Smooth interpolation at all speeds;
  1× is real time and the default; Skip goes to a frozen finish.
- Layout top to bottom: title with furlongs-to-run and clock, speed controls,
  track, commentary (newest folding in at the top), running order collapsed to
  five with our horse pinned.

### Day-tick overlay
- Dimmed screen, date rolling, one log line per tick step from the sim's
  events, stops only when something needs the player ("Our runner today" with
  Watch / Skip to result), otherwise closes itself. 600 ms minimum display.

### Public horse page
- Same profile layout as our horses, with a "Press view" pill, Profile · Form ·
  Press tabs, and a caption "the trainer knows more". Never shows another
  yard's perceived view.
