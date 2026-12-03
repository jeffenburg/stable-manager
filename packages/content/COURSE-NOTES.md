# Course character notes — the 12 vertical-slice tracks

Source: the owner's own knowledge (1 Dec 2026). These are the *effects* the race
engine should model. Exact measurements (straight length in furlongs, precise
distances) stay as approximate placeholders; the ratings here are authoritative.

## Scales

| Field | Meaning |
| --- | --- |
| `stiffness` 1–5 | 1 = speed track, flat finish · 5 = stamina-sapping, uphill finish |
| `tightness` 1–5 | 1 = wide, galloping · 5 = sharp, constantly turning |
| `pace_bias` −2…+2 | −2 = hold-up horses favoured (long straight) · +2 = front-runners / prominent racers favoured |
| `traffic_risk` 1–5 | 1 = hard-luck stories rare · 5 = a clear run is a real variable |
| `ground_sensitivity` 1–5 | How much the track's character changes when the ground goes soft (turf only) |
| `draw_bias[]` | `{ distance_f: [min, max], favoured: "low" / "high" / "pace_side", strength: 0–3, condition?: "soft" }` — `pace_side` means the bias follows wherever the early pace goes, i.e. it is real but not predictable from the draw alone |

## Ratings

| Course | Hand | Surface | stiffness | tightness | pace_bias | traffic_risk | ground_sens. | draw_bias | Topography tags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Newmarket Rowley | straight / RH | turf | 4 | 1 | +1 | 1 | 2 | straight course 5–10f: `pace_side`, strength 2 | wide, galloping, undulating, dip, uphill_finish |
| Newmarket July | straight / RH | turf | 3 | 2 | +2 (more on fast ground) | 2 | 2 | straight 5–8f: `pace_side`, strength 1 | undulating, downhill, uphill_finish, sharp |
| Ascot | RH | turf | 5 | 1 | 0 | 2 | 3 | straight 5–8f big fields: `pace_side`, strength 2 | galloping, stiff, uphill_finish, triangular |
| York | LH | turf | 2 | 1 | −1 | 1 | 2 | 5–6f big fields: `low`, strength 1 | flat, wide, galloping, long_straight, fair |
| Goodwood | RH | turf | 2 | 4 | +1 | 4 | 2 | 5–6f: `low` (high is a real disadvantage), strength 2 | undulating, downhill, sweeping_turns, tricky |
| Doncaster | LH | turf | 2 | 1 | −1 | 1 | 3 | straight 5–8f: `high` (stands' rail), strength 1, condition `soft` | flat, wide, galloping, long_straight, fair |
| Sandown | RH | turf | 5 | 2 | +2 | 2 | 3 | none noted (5f is a separate straight course) | galloping, uphill_finish, stiff |
| Haydock | LH | turf | 2 (→ 4 on soft) | 1 | 0 | 2 | 5 | straight 5–6f: `pace_side`, strength 1 | flat, galloping, long_straight, soft_ground_test |
| Chester | LH | turf | 1 | 5 | +2 | 4 | 2 | 5–7.5f: `low`, strength 3 · 8f+: `low`, strength 2 | tight, circular, short_straight, constant_turn |
| Kempton (AW) | RH | polytrack | 1 | 3 | +1 | 3 | 1 | 5–7f: `low` (wide draws get trapped deep), strength 2 | flat, oval, short_straight |
| Lingfield (AW) | LH | polytrack | 1 | 4 | −1 | 3 | 1 | none strong noted | sharp, downhill_sweep, quick_straight |
| Wolverhampton (AW) | LH | tapeta | 1 | 4 | +2 | 3 | 1 | most distances: `low` to middle, strength 2 | tight, flat, oval, sharp_bends, inside_trip |

Notes the engine should honour beyond the table:

- **Chester**: early `gate` speed is nearly as important as draw; a slow-starting low-drawn horse loses the advantage. Making ground wide is close to impossible — model as a steep extra energy cost for any wide trip on the turns.
- **Sandown**: being outpaced turning in is hard to recover from — pace-collapse comebacks should be rarer here than the stiffness alone implies.
- **Goodwood**: jockey `tactics` should matter more than average (staying out of trouble in the straight).
- **Lingfield (AW)**: hold-up horses are favoured *conditional on* a clean run off the final bend, so `traffic_risk` and `pace_bias` interact: a blocked closer here loses more than elsewhere.
- **Haydock**: the two settings for `stiffness` (2 on good, 4 on soft/heavy) are the clearest case for making track stiffness a function of going rather than a constant.
- **Newmarket July**: the front-running bias strengthens on fast summer ground.
- **Doncaster** and **York**: the "fair track" reputation means hard-luck stories should be rare; keep `traffic_risk` at 1 even in big fields.

## Estimates for the 16 testing tracks (3 Dec 2026, not owner-rated)

Added so the calendar could carry about 18 meetings a week. Every rating below is an
estimate in the scales above from the tracks' general reputations; the owner's pass
replaces them, and `packages/content/TODO.md` carries them as unverified until then.

| Course | Hand | Surface | stiffness | tightness | pace_bias | traffic_risk | ground_sens. | draw_bias |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Epsom Downs | LH | turf | 3 | 4 | +1 | 4 | 3 | 5–6f: `high`, strength 2 |
| Newbury | straight / LH | turf | 3 | 1 | −1 | 1 | 3 | straight 5–8f: `pace_side`, strength 1 |
| Windsor | RH (figure of eight) | turf | 1 | 2 | +1 | 2 | 2 | 5–6f: `pace_side`, strength 1 |
| Leicester | straight / RH | turf | 4 | 2 | 0 | 2 | 3 | none |
| Nottingham | LH | turf | 2 | 1 | 0 | 1 | 3 | none |
| Pontefract | LH | turf | 5 | 4 | +2 | 3 | 4 | 5–6f: `low`, strength 2 |
| Beverley | RH | turf | 4 | 3 | +2 | 3 | 3 | 5f: `low`, strength 3 |
| Redcar | straight / LH | turf | 1 | 1 | −1 | 1 | 2 | straight 5–8f: `pace_side`, strength 1 |
| Ripon | straight / RH | turf | 2 | 3 | +1 | 3 | 2 | straight 5–6f: `pace_side`, strength 2 |
| Great Yarmouth | straight / LH | turf | 2 | 1 | 0 | 1 | 2 | straight 5–8f: `pace_side`, strength 1 |
| Bath | LH | turf | 3 | 3 | +1 | 3 | 2 | 5–5½f: `low`, strength 2 |
| Brighton | LH | turf | 2 | 4 | +1 | 3 | 3 | 5–7f: `low`, strength 1 |
| Salisbury | straight / RH | turf | 5 | 2 | 0 | 2 | 3 | straight 5–8f: `high`, strength 1 |
| Newcastle (AW) | straight / LH | tapeta | 3 | 1 | −1 | 1 | 1 | straight 5–8f: `pace_side`, strength 1 |
| Southwell (AW) | LH | tapeta | 2 | 4 | +2 | 3 | 1 | 5–8f: `low`, strength 2 |
| Chelmsford City (AW) | LH | polytrack | 1 | 3 | +2 | 3 | 1 | 5–7f: `low`, strength 1 |

## Owner's words (verbatim, keep for reference)

- Newmarket (Rowley Mile): Wide, galloping, and undulating straight with a famous dip before a stiff uphill finish. Suits long-striding, prominent racers, while the draw on the straight course often splits into distinct groups depending on where the pace is.
- Newmarket (July Course): Undulating and downhill for much of the way before climbing sharply in the final furlong. It is sharper than the Rowley Mile and favors nimble, front-running horses, especially on faster summer ground.
- Ascot: Stiff, galloping, right-handed triangular track with a punishing uphill finish that tests stamina to the limit. Big-field straight races frequently develop a strong draw bias toward whichever rail the early pace favors.
- York: Flat, wide, left-handed galloping track with a long, fair home straight that rewards big, rhythmic striders. There is very little hard-luck traffic, though low draws tend to hold an edge in big-field sprints.
- Goodwood: Tricky, undulating, and sharply downhill around sweeping turns, favoring handy, well-balanced horses. High draws in sprints can be a major disadvantage, and riders need to stay out of trouble in the home straight.
- Doncaster: Wide, flat, left-handed galloping course with a very long straight that gives hold-up horses plenty of time to get organized. It is one of the fairest tracks in the country, though soft ground can create a bias toward the stands' rail.
- Sandown: Right-handed, galloping track featuring a famously stiff uphill finish from the pond turn to the line. It heavily favors prominent racers and horses with strong stamina, as getting outpaced turning in is hard to recover from.
- Haydock: Flat, left-handed, and galloping with a long home straight, though it turns into a grueling test of endurance when the ground turns soft or heavy. The straight sprint track is generally fair, with pace usually dictating where the best ground is.
- Chester: Tight, sharp, left-handed circular track where horses are constantly on the turn with a very short straight. A low draw and early gate speed are huge advantages, as making up ground wide around the bends is nearly impossible.
- Kempton (AW): Flat, right-handed Polytrack oval with two distinct bends and a relatively short home straight. It favors handy horses with a sharp turn of foot, while wide draws over shorter trips can leave runners trapped deep.
- Lingfield (AW): Sharp, left-handed Polytrack course with a downhill sweep into a quick home straight. It suits hold-up horses with a late burst of speed, provided they get a clean run off the final bend.
- Wolverhampton (AW): Tight, flat, left-handed Tapeta oval with sharp bends that heavily reward tactical speed and an inside trip. Getting caught wide around the turns is costly, making low-to-middle draws ideal over most distances.
- Epsom: Left-handed, sharply undulating, and cambered horseshoe track featuring a steep climb, a rapid downhill sweep around Tattenham Corner, and a sharp camber toward the stands' rail. Demands balanced, agile horses that handle downhill turns, while the sharp five-furlong sprint course is one of the fastest in the world and heavily favors early speed and high draws.
- Newbury: Wide, flat, left-handed galloping oval with sweeping turns and a long, five-furlong home straight. Offers a very fair test that suits big, long-striding horses with minimal draw or pace bias, though fields on the straight course often gravitate toward the stands' side on softer ground.
- Windsor: Flat, figure-of-eight turf track with a tight right-handed loop into a long, left-handed straight. Suits nimble horses with a sharp turn of foot, and runners frequently switch across to the stands' rail in the straight when the ground turns soft.
- Leicester: Right-handed, pear-shaped track featuring a stiff, uphill four-furlong finish on the round course and a straight sprint track that climbs steadily in the final two furlongs. Tests stamina and favors prominent racers who can sustain a gallop up the hill, with low draws often holding an edge when the turf eases.
- Nottingham: Flat, left-handed galloping oval with wide, sweeping bends and a long four-and-a-half-furlong home straight. Very fair track that gives hold-up horses plenty of time to organize a challenge, though tight turns on shorter round races can still reward prominent runners.
- Pontefract: Left-handed, undulating oval of over two miles with no straight course and a relentless, stiff uphill climb to the winning post. Strongly favors tough, front-running horses with good tactical speed, while low draws carry a major advantage over a mile due to the quick turn into the first bend.
- Beverley: Right-handed, pear-shaped track with a sharp turn into the straight and a steep, punishing uphill climb over the final three furlongs. Heavily favors front-runners and low draws on the inside rail, as horses drawn wide lose crucial ground around the bend before hitting the hill.
- Redcar: Flat, left-handed oval with a dead-straight mile course and long, sweeping bends. Provides a very fair, galloping test for all running styles, though runners on the straight track often split into groups or favor the stands' side rail depending on ground conditions.
- Ripon: Right-handed, sharp oval with tight bends, pronounced ridges, and a five-furlong straight that undulates like a roller coaster. Favors agile front-runners who can handle the dips and kick off the final ridge, with high draws near the stands' rail typically holding the edge in sprints.
- Great Yarmouth: Flat, left-handed seaside track with a dead-straight mile and a sharp final turn on the round course. Rides very fast on summer chalk ground and suits straightforward gallopers, while coastal winds and rail movements frequently dictate which side of the straight track is quickest.
- Bath: Left-handed, undulating hilltop track with tight bends, no flat sections, and a steady uphill climb throughout the home straight. Suits agile, balanced horses that handle quick turns and stay well, while dry conditions often make the firm chalk turf a specialist surface.
- Brighton: Left-handed, steeply undulating horseshoe track perched on the South Downs with a sharp downhill run into the final two furlongs before a stiff climb to the line. Demands nimble, well-balanced runners that can act on sharp cambers and uneven ground, making course form a major factor.
- Salisbury: Right-handed track with a tight loop feeding into a long, undulating straight that climbs steadily for nearly seven furlongs. Strongly tests stamina and favors big, long-striding gallopers who can grind out a finish up the long hill.
- Newcastle (AW): Wide, left-handed Tapeta oval featuring a unique straight mile and a steady, uphill climb over the final three furlongs. Rides slower and more stamina-sapping than other synthetic tracks, making it a fair, galloping test where strong finishers regularly overhaul early leaders.
- Southwell (AW): Flat, left-handed Tapeta oval with sweeping turns, a four-furlong home straight, and a straight five-furlong chute. Plays as a fair, consistent galloping track that gives hold-up horses a solid chance, a major shift from its old deep Fibresand days that favored front-runners.
- Chelmsford City (AW): Left-handed, slightly over a mile Polytrack oval with broad, sweeping bends and a relatively short home straight. Rides fast and favors nimble, prominent racers who can secure an early rail position before kicking off the final turn.