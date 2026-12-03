# Content TODO — placeholders to check by hand

Every value below was entered from memory or chosen as a sensible default and
needs checking against the Racing Post, the BHA or the course's own site before
it is treated as real. Tick items off as they are verified; a verified value
is a fact, a ticked placeholder stays here only if it is still a guess.

## tracks.json

### Applies to every track

- [ ] **Coordinates** are approximate (about ±0.01°, i.e. within a mile of the
      grandstand). Fine for travel cost; refine if a map is ever shown.
- [ ] **`nearest_hub`** is a travel-costing assignment, not a fact. Chester,
      Haydock and Wolverhampton point at Middleham for want of a north-west hub;
      consider adding a Cheshire/Shropshire hub or a Midlands hub.
- [ ] **`going_model.drainage`** and **`typical_going`** are judgement calls:
      chalk/downland tracks (Newmarket, Goodwood) 0.7; clay/riverside (Haydock,
      Chester, York, Doncaster) 0.4–0.5; all-weather 0.95.
- [ ] **`prestige`** (1–5) is a judgement call. 5: Ascot, both Newmarket courses?
      (Rowley 5, July 4), York, Goodwood. 4: Doncaster, Sandown. 3: Chester,
      Haydock. 2: Kempton, Lingfield. 1: Wolverhampton.
- [ ] **`facilities.stabling_quality`** and **`parade_distance_m`** are
      invented defaults with no source at all.
- [ ] **`draw_bias.lb`** values are order-of-magnitude guesses within the
      DESIGN.md §17 band of 1–3 lb. Entries marked `favours: "none"` with a
      non-zero `lb` mean "a bias exists but which side depends on the ground
      and rail position"; the model does not yet express that.
- [ ] **Distances** are rounded to the nearest half furlong and omit the odd
      yards (e.g. Chester 7f 127y is listed as 7.5). Some distances are from
      memory and may be missing or wrong; check each course's current card.

### Per track

- [ ] **The 16 testing tracks** (Epsom Downs, Newbury, Windsor, Leicester, Nottingham,
      Pontefract, Beverley, Redcar, Ripon, Great Yarmouth, Bath, Brighton, Salisbury,
      Newcastle AW, Southwell AW, Chelmsford City AW; added 3 Dec 2026): the course ratings
      and draw biases follow the owner's words (COURSE-NOTES.md, 3 Dec 2026); distances
      offered, straight lengths, drainage, typical going, prestige and facilities are still
      estimates. Southwell has a straight 5f chute beside the oval, as the owner says.
      Leicester's and Nottingham's nearest hub is Newmarket for want of a Midlands hub.
- [ ] **Newmarket Rowley Mile**: straight course listed to 10f (correct), round
      Cesarewitch course distances 12/14/16/18 unverified. Right-handed bend.
- [ ] **Newmarket July Course**: Bunbury Mile straight 5–8f; round course
      10/12/14/16 unverified.
- [ ] **Ascot**: round-course home straight listed as 2.5f; longest distance
      listed as 20f (Queen Alexandra is about 21.5f, so 20 is a stand-in).
      1m is offered on both the straight and round courses; both listed.
- [ ] **York**: 7f from the round course chute; straight course 5f/6f only.
      Longest distance 16f (2m); 14f for the Ebor is listed.
- [ ] **Goodwood**: 20f for the longest trip (the 2m4f handicaps) and the
      round-course list in general need checking. Straight-course high-draw
      bias assumed (stands' side).
- [ ] **Doncaster**: 14.5f stands for the St Leger trip (1m 6f 115y); 18f for
      the Doncaster Cup (2m 2f). Round-course 1m listed alongside straight 1m.
- [ ] **Sandown**: 5f sprint course high-draw bias set at 3 lb (strong in
      reality when the stands' rail is used; it varies with rail position).
      Round-course distances 7/8/10/11/14/16 approximate.
- [ ] **Kempton (AW)**: inner vs outer loop distance allocation is from
      memory and likely partly wrong (5f/7f/10f/12f inner; 6f/8f/11f/15f/16f
      outer). Straight lengths are guesses.
- [ ] **Lingfield (AW)**: only the Polytrack course is included (the turf
      course is deliberately omitted for the vertical slice). 13f stands for
      1m 5f. Home straight listed as 2f.
- [ ] **Wolverhampton (AW)**: distances rounded (8.5 = 1m 142y, 9.5 =
      1m 1f 104y, 12 = 1m 4f 51y, 14 = 1m 5f 219y, 16 = 2m 120y). Home
      straight 1.7f.
- [ ] **Chester**: distances 5 / 6 / 7 / 7.5 / 10.5 / 12.5 / 13.5 / 18.5 map
      to 5f 15y, 6f 17y, 7f 1y, 7f 127y, 1m 2f 70y, 1m 4f 63y, 1m 5f 84y,
      2m 2f 140y. Low-draw bias strong over 5–7.5f (3 lb); check magnitude.
- [ ] **Haydock**: straight course 5f/6f; round 7 / 8 / 10.5 / 12 / 14 / 16
      approximate (1m 2f 100y, 1m 3f 200y, 1m 6f, 2m 45y). Drainage 0.4
      reflects its reputation for soft ground.

## jurisdictions.json

- [ ] **Going index terms.** DESIGN.md §20 says 1 = firm, 4 = good, 7 = heavy.
      The real BHA turf scale has seven terms with Hard above Firm, so index 1
      is "Hard" here and 2 is "Firm"; 4 is still "Good". Decide whether to
      drop Hard and duplicate a term, or amend DESIGN.md.
- [ ] **All-weather going terms** are five in reality (Fast, Standard to fast,
      Standard, Standard to slow, Slow); indices 1–2 and 6–7 are duplicated to
      fit the seven-point index.
- [ ] **`entry_close_days` = 6** (six-day entries). DESIGN.md §7 says "5–6
      days"; some races have five-day entries. One value for now.
- [ ] **`jockey_win_pct` = 0.07, `jockey_place_pct` = 0.035.** Real GB
      figures are about 6.9% and 3.4% (flat); rounded.
- [ ] **`max_field_size` = 20.** Safety limits vary by course and distance
      (e.g. Chester 5f is far smaller). Belongs on the course eventually.
- [ ] **Travel hub coordinates** are approximate town centres.

## names/

- [ ] All five name lists are 25–30 placeholder entries. Expand to several
      hundred each and add nationality-specific lists (IRE, FR) before the
      full world (DESIGN.md §9).
- [ ] Horse names come from weighted patterns (single 35%, two words 45%,
      three-word phrase 15%, playful 5%) over `horse-single.json`,
      `horse-prefixes.json`, `horse-nouns.json` and `horse-playful.json`, capped
      at 18 characters (Weatherbys). `horse-single-words.json` has 882 entries
      (owner-supplied); on a collision the world generator redraws in the same
      pattern so the mix holds. "X The Y" reads best when X is a noun (Sea The
      Stars) or a verb (Catch The Wind, Cross The Bar); the current prefix list
      is adjectives, which gives "Winter The Horizon" and "Gentle The Falcon"
      (seed 42, 2 Dec 2026). Add a verb list and a noun-only prefix list for
      that shape, and draw "X The Y" from those only. The
      prefix, noun and playful lists are still 30 entries each. Uniqueness per world is handled in the world
      generator. Check the playful list stays clean and avoids trademarks.

## fixtures/summer-16.json

- [ ] The template is a sketch: 33 hand-written fixture patterns (the festivals and
      six weekly meetings) plus 19 generated by `scripts/build-fixtures.mjs` from its
      spec table, giving 290 meetings and 1,844 races over 16 weeks from Monday
      27 April (about 18 a week; real GB has 35–40 flat fixtures a week in summer).
      The generated cards are plausible, not real: check the class mix, the share of
      two-year-old races by week and the prize levels against a real summer week.
- [ ] **Pattern race names are fictional** (DESIGN.md: no real race names) and
      map loosely onto real slots: Newmarket spring classics (week 1), Chester
      May meeting (week 2), York spring (3), Royal Ascot (8), Sandown summer
      classic (10), Newmarket July (11), Ascot summer crown (12), Haydock
      sprint (13), Goodwood festival (14), York festival (16). Check that
      distances, age and sex conditions match the real pattern programme.
- [ ] **Prize funds** are round numbers by class and pattern level; align with
      BHA minimum values and real pattern prize levels later.
- [ ] **Rating bands** for handicaps (0-55 to 0-110) and Class 2 heritage
      handicaps are guesses at the class structure.
- [ ] Off times are 13:50 / 16:00 / 17:30 first race with 35-minute gaps.

## COURSE-NOTES.md (owner's ratings, authoritative)

- [x] Applied to every course in `tracks.json` in Session 5 step 1. A test
      (`packages/sim/src/racing/course.test.ts`) holds the same table and fails
      if the two drift. Edit the notes, then the JSON, then the test.
