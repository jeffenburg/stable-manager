# Stable Manager — visual design notes (from the mockups, 1 Dec 2026)

Source of truth: the Claude Design canvas "Stable Manager — App Mockups".
This folder holds PNG exports of the four screens (if present), the mockup HTML
source in `mockup-source/` (read it for exact values; it is not meant to run on
its own), and `racing-bg.jpg`, the background photo.

## Feel

Championship Manager, not a dashboard. Dark glass panels over a racecourse
photo, condensed display type for names and numbers, one orange accent, and
visible depth: panels and buttons are "lit from above" (top highlight, darker
bottom lip, soft drop shadow). Dense, data-first, but playful.

## Background

`racing-bg.jpg` behind every screen, `cover`, anchored at 30% from the top, with a
dark wash that gets heavier down the screen:

    linear-gradient(180deg, rgba(10,16,12,0.30) 0%, rgba(10,16,12,0.50) 40%, rgba(9,12,10,0.72) 100%)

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

Attribute number colours (only the number is coloured, never a tile):

| Band | Colour |
| --- | --- |
| 1–40 | `#8d7f72` |
| 41–55 | `#d8c3a8` |
| 56–70 | `#f2b26b` |
| 71–85 | `#f27a1a` |
| 86+ | `#ff5a0f` |

Do not show a numeric legend for these; the colour is self-explanatory in play.

## Surfaces

Panel (`.pane`):

    background: linear-gradient(180deg, rgba(48,56,50,0.95) 0%, rgba(22,27,23,0.95) 35%, rgba(11,14,12,0.96) 100%);
    border: 1px solid rgba(255,255,255,0.13);
    border-radius: 12px;
    box-shadow: 0 12px 28px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.18);

Header bar and bottom tab bar: same gradient idea, slightly more opaque, with a
shadow cast onto the content (`0 6px 18px` down from the header, `0 -6px 18px` up
from the tab bar).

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
- **Tab strip**: a raised rounded bar; tabs are condensed uppercase 16px,
  muted when inactive, off-white with a 3px orange underline when active.
  The same component switches sections on a horse (Profile · Form · Training ·
  Staff · Finance), sorts the Yard, and filters races.
- **Group header**: the date (or any section) as a prominent divider in the list: condensed
  uppercase 20px title with an optional right-hand slot, a hairline rule beneath, 16px above.
  Sub-headers within a group (a meeting under a date) are 10px uppercase labels.
- **Headline strip**: 4–5 big numbers in one panel, separated by hairlines,
  label underneath in 10px uppercase.
- **Attribute table**: two columns of `label … number`, 6px row padding,
  hairline separators, numbers 20px condensed and colour-banded.
- **List row** (Yard): 40px, one line: name first, then the columns of the current view
  (General · Fitness · Attributes · Form · Owners from the tab strip). Column headers are
  the 10px labels and sort on tap, with a ▲/▾ on the active one. Numbers that are
  attributes take the band colour; a day-on-day change shows as a small arrow after the
  number. 20+ rows must fit comfortably.
- **Racecard row**: 44px: number · runner (17px condensed) with jockey/age/last
  run underneath · OR · weight · draw. Our horse gets a 10% orange tint.
- **Race view**: a horizontal track band in the surface colour (turf `#3f7a3a`, Tapeta
  `#a7855a`, Polytrack `#8b8072`, dirt `#b08a5e`) between two 2px white rails, stands' side at
  the top; furlong markers as hairlines with a 10px label; the finish post in the accent.
  Runners are 22px discs in the silks' body colour with the racecard number in 11px
  condensed; ours 28px with a 2px accent ring; the leader carries a small dark name tag.
  Scale 11 px per length; the camera keeps the leader at 88% of the width.
- **Staff quote**: italic sentence, name underneath, 3px orange left border for
  the assistant trainer, none for others.
- **Silks**: a 40px jockey-jacket SVG in the owner's colours, inside a 52px
  glass square. No label.
- **Bottom nav**: Home · Yard · Racing · Market · Office, 22px line icons, 10px
  labels, active in accent.

## Rules

- Only the number is coloured in attribute tables; no coloured tiles.
- No charts on the horse profile. Trip, going, surface and style are words.
- Owners' silks never use the accent colour.
- Type codes: SP sprinter · SM sprinter-miler · M miler · MD middle-distance ·
  ST stayer · AW all-weather specialist · ? unknown. Shown as solid coloured pills,
  one hue per type and never the accent: SP `#b8463d`, SM `#b06a2e`, M `#8f8a2c`,
  MD `#3f8a62`, ST `#3a7aa6`, AW `#7d63ad`, ? `#5e5852` (`typeColors` in tokens.ts).
- `true_attrs` never reach the app; everything shown is perceived.
