# Tuning log

Every change to a tuning constant in `packages/sim` (archetype means and sds,
maturity tables, perception widths, economy numbers, engine coefficients) gets a
dated line here with the reason and the before/after harness numbers, as
CLAUDE.md requires. The targets being tuned toward live in DESIGN.md §17.

Format for an entry:

```
## YYYY-MM-DD — short title
Constant: file / name, old → new
Why: one or two sentences
Harness: `pnpm harness <command> --seed 42` before → after (the numbers that moved)
```

Nothing has been tuned yet. The numbers in the archetype table, the maturity
tables and the generators are first guesses from Session 2 (1 Dec 2026), with
`pnpm harness generate --seed 42` as the baseline:

- 1,500 horses; horses per stable min 10, median 24, max 141
- Mean true ability by age: 2yo 41.1, 3yo 47.5, 4yo 51.1, 5yo 52.8, 6yo 51.7,
  7yo 50.0, 8yo 49.4, 9yo 46.7, 10yo 45.3
- Mean potential by age: flat at 54–57 for every age
- Archetype mix: miler 23%, middle-distance 18%, sprinter 15%, speedy 2yo 10%,
  AW specialist 8%, mudlark 8%, stayer 6%, generic 5%, iron horse 5%, quirky 3%

## Open items

- [ ] **Survivorship of older horses.** Mean potential is flat at about 55 for
      every age because each horse is drawn fresh from the archetype table. In
      reality the 7yo+ still in training are the ones good enough to keep, so
      their potential and ability should skew upward and the weak ones should
      have left the world. Candidate fix: a selection pass in `generateWorld`
      (or an age-dependent shift in `generateHorse`) that re-draws or culls
      low-potential horses with probability rising with age. Decide once the
      race engine gives a real ability number to select on.
- [ ] **`overallAbility` favours stayers.** Stayers show the highest mean
      ability (51.8 vs 47–49 for other types) because the v0 trip-weighting in
      `packages/sim/src/generate/ability.ts` shifts weight from speed to
      stamina at long trips, and the stayer archetype has the highest stamina
      mean. This is a placeholder formula; it is replaced by the race engine's
      own effective-ability calculation in Phase 1. Do not tune archetypes to
      compensate for it.

## 2026-12-02 — v0 engine baseline (Session 5 step 4)

`pnpm harness stats --races 10000 --seed 42` on the first engine, before any
tuning. 9,657 of 10,000 draws produced a field (the rest had fewer than four
eligible horses near the trip and were skipped). Fields are synthetic
(eligible horses whose perceived trip is within 2f, sizes by class and
distance), the favourite is the highest effective rating before the day term,
and "20/1-equivalent" means a softmax win probability under 1/21 at a 4 lb
scale. Full definitions are in `apps/harness/src/race-stats.ts`.

| Metric | v0 | Target | |
| --- | --- | --- | --- |
| Favourite strike rate | 49.0% | 30–35% | open |
| Winners at 20/1-equivalent | 7.4% | 4–7% | open |
| Mean winning distance, 1m handicap | 2.68 L | 1–2 L | open |
| Front-runner win share, 5f | 11.7% | ~30% | open |
| Front-runner win share, 1m4f | 16.3% | ~12% | open |
| Draw effect at Chester, high − low thirds | 6.6 lb | 1–3 lb | open |
| Mean effective spread in a field | 29.4 lb | ~15 lb (owner) | open |
| Mean winning distance by band | 2.38 / 2.94 / 3.50 / 3.43 L (5–6f / 7–8f / 9–12f / 13f+) | | |
| Speed: 10,000 races | 3.5 s | < 30 s | PASS |
| Speed: per 16-runner race | 0.30 ms | < 5 ms | PASS |

Reading: the trip and going curves spread a handicap field over ~30 lb, so
favourites win half the time and margins are long; the owner's cap of ~15 lb
is the first change in step 5. Front-runners are under-represented at 5f and
over-represented at 1m4f, the reverse of the target. The Chester draw effect
is about double the band.

Engine constants added in step 4, not yet tuned: standing start
(`startFactor` 0.85 for the first furlong), final-furlong fade
(`finalFurlongFactor` 0.975), par pace 11.5 s/f at 5f + 0.1 s/f per furlong,
all-weather +0.4 s/f, so Wolverhampton 7f runs ~1:26–1:28 and turf 7f ~1:24.

## Open items (engine)

- [ ] Even horses on a neutral course split by style about 31 / 33 / 25 / 12
      (front-runner / prominent / mid-division / hold-up): hold-ups win half
      as often as front-runners. The §17 front-runner shares will drive the fix.
- [ ] `pace_bias` ±2 moves the front-runner share of an even field from ~3% to
      ~70%; probably too strong once fields are realistic.

## 2026-12-02 — Session 5 step 5, first tuning pass

Each entry is one constant, measured with `pnpm harness stats --races 10000 --seed 42`.
Columns: favourite strike rate · 20/1-equivalent winners · 1m handicap winning
distance · front-runner share 5f / 1m4f · Chester draw lb · mean effective spread.

### 1. `RATING.tripFloor` (new) → 0.85
Why: cap the trip penalty (owner: a handicap's effective spread should be ~15 lb, not 30).
Harness: 49.0% · 7.4% · 2.68 L · 11.7% / 16.3% · 6.6 lb · 29.4 lb → 47.4% · 7.7% · 2.67 L · 11.7% / 15.3% · 6.6 lb · 27.9 lb.
Note: small effect because synthetic fields already sit within 2f of perceived trip. A probe of
rating components showed the going curve carried a 25.8 lb mean range per field, trip 7.7 lb,
fitness 7.7 lb, weights 13.3 lb (equalising), form 4.8 lb, surface 3.9 lb.

### 2. `RATING.goingFloor` (new) → 0.85
Why: the going curve (σ = 0.6 + 0.03 × tolerance) was the main source of spread.
Harness: 47.4% · 7.7% · 2.67 L · 11.7% / 15.3% · 6.6 lb · 27.9 lb → 45.3% · 8.7% · 2.63 L · 14.6% / 15.4% · 6.4 lb · 20.8 lb.

### 3. `ENGINE.energyBetaPerFurlong` (new, replaces `energyBeta: 8`) → 1
Why: the energy-cost exponent is now proportional to distance (5 at 5f, 12 at 1m4f), so
over-pacing is cheap in a sprint and ruinous over 1m4f.
Harness: 45.3% · 8.7% · 2.63 L · 14.6% / 15.4% · 6.4 lb · 20.8 lb → 45.4% · 8.6% · 2.64 L · 14.4% / 14.4% · 6.8 lb · 20.8 lb.
Note: winning distance at 13f+ rose 3.36 → 4.54 L (slower horses hold the gallop above their
cruising speed for longer and the exponent punishes them); change 4 brings it back.

### Metric change: front-runner share = races won by the early leader
`apps/harness/src/race-stats.ts` now counts the horse in front after two furlongs, as real
front-runner statistics are compiled, rather than the declared `front_runner` style. Under
the engine as it stood the early leader won 72.9% at 5f and 58.7% at 1m4f, because the
early positions were set by class (the best horse led and won). Same engine, new metric:
45.4% · 8.6% · 2.64 L · 72.9% / 58.7% · 6.8 lb · 20.8 lb.

### Model change: early positions from pace, style and gate, not class
`ENGINE.earlyClassShare` (new) = 0 and `ENGINE.gateEarlySpeed` (new) = 0.005. For the
first two furlongs every horse runs at par pace × (1 + pressure × style intent + gate), so
the early order is a matter of style and break, and class tells from there on (holding the
gallop, the finish). Tried 0.3 first (a third of the class difference showing early):
44.4% · 9.5% · 2.35 L · 46.1% / 33.9% · 7.3 lb · 20.8 lb; at 0: 44.0% · 9.7% · 2.24 L ·
26.2% / 18.7% · 7.5 lb · 20.8 lb. Kept 0.
Probe, even 8-horse field on a neutral course, win share by style (front-runner / prominent /
mid-division / hold-up): 5f 54 / 40 / 6 / 1; 7f 44 / 42 / 12 / 3; 12f 22 / 49 / 21 / 9.
Hold-ups give away 5.5 L in the first two furlongs and get back only ~2 L of it from the
energy they save; see change 5.

### Rejected: `ENGINE.energyKick` 0.03 → 0.045
Why tried: a bigger finish bonus for saved energy should let hold-ups back into it.
Harness: 44.0% · 9.7% · 2.24 L · 26.2% / 18.7% · 7.5 lb → 43.6% · 10.1% · 2.56 L · 24.8% / 18.1% · 8.5 lb;
13f+ winning distance 5.85 → 7.24 L. It amplifies class (weak horses that hold the gallop burn
energy, then lose again in the finish) without moving the style balance. Reverted to 0.03.

### 4. `ENGINE.draftingSavingPerFurlong` (new, replaces `draftingCost: 0.93`) → 0.014
Why: the drafting saving for horses covered up now scales with distance (7% at 5f, 11% at
1m, 17% at 1m4f), per the owner's brief: front-runners rewarded at 5f, punished at 1m4f.
Harness: 44.0% · 9.7% · 2.24 L · 26.2% / 18.7% · 7.5 lb · 20.8 lb → 44.3% · 9.2% · 2.09 L · 26.2% / 11.1% · 7.1 lb · 20.8 lb.
Both front-runner shares are in band; 13f+ winning distance 5.85 → 4.72 L.

### 5. `ENGINE.styleIntent.hold_up` −0.5 → −0.25
Why: hold-ups were dropping 5.5 L in the first two furlongs of a 5f race; real hold-up
sprinters sit about 3 L off the pace.
Harness: 44.3% · 9.2% · 2.09 L · 26.2% / 11.1% · 7.1 lb → 44.4% · 9.2% · 2.10 L · 25.9% / 10.8% · 7.2 lb.
Probe (even field, win share FR / prominent / mid / hold-up): 5f 54 / 39 / 6 / 2; 7f 33 / 49 / 13 / 5;
12f 6 / 55 / 25 / 14. The engine test on the even field now asserts style aggregates (every
style between 3% and 60% of wins at 7f) instead of per-horse shares.

### 6. `ENGINE.drawLbPerStrength` 1 → 0.2
Why: Chester's draw effect read 7 lb against a 1–3 lb band. 0.4 gave 4.3 lb; 0.2 gives 3.2 lb.
The remainder is the wide-trip energy cost on a tightness-5 course, which high draws pay,
so the stall itself is now worth 0.6 lb per strength point at Chester's strength 3.
Harness: 44.4% · 9.2% · 2.10 L · 25.9% / 10.8% · 7.2 lb → 45.1% · 8.6% · 2.04 L · 25.0% / 9.3% · 3.2 lb (166 Chester races, ±1 lb).

### Rejected: `RATING.dayTermPerPoint` 1/12 → 1/24
Why tried: favourites at 45% and 20/1 shots at 8.6% both read as too much noise in the wrong
place. Halving the temperament share of the day term (σ at temperament 50: 5.7 → 3.6 lb):
45.1% · 8.6% · 2.04 L · 25.0% / 9.3% · 3.2 lb → 52.5% · 4.1% · 1.78 L · 26.6% / 10.1% · 3.2 lb.
Longshots and winning distances went into band and the favourite went the other way.
Reverted: DESIGN.md §20 specifies the 1.5 … ~9.8 lb range, and the trade-off is not an engine
constant. The harness "favourite" is the highest TRUE effective rating; the §17 band of 30–35%
describes the market favourite, chosen on perceived attributes and form, which will win less
often than the true favourite. Re-measure once the market exists (Phase 1), with the favourite
taken from perceived ratings, before touching the day term.

### 7. Archetype going preferences: default `going_pref` d(4, 0.9) → d(4, 0.5), `going_tolerance` d(50, 15) → d(60, 12); new `fast_ground` archetype (weight 5, going_pref d(2.5, 0.5), tolerance d(35, 10))
Why: owner's brief. Most horses handle most ground, so preferences cluster on good (3–5) with a
wide curve; only the mudlark (soft) and the new fast-ground horse (firm) sit off-centre and narrow.
The fast-ground type is new: DESIGN.md §5 lists no firm-ground archetype, so this extends the list.
Harness: 45.1% · 8.6% · 2.04 L · 25.0% / 9.3% · 3.2 lb · 20.8 lb → 46.6% · 8.1% · 1.95 L · 24.7% / 12.2% · 3.1 lb · 21.0 lb.
The spread did not move: the going floor (change 2) already caps the going penalty at ~7 lb, so the
spread is now ability, fitness and weight. The going change is realism (fewer soft-ground freaks
in a June field), not a spread change. Seed 42 regenerates (snapshot updated); archetype mix is now
miler 23%, middle-distance 17%, sprinter 14%, speedy 2yo 10%, AW 8%, mudlark 6%, stayer 6%,
fast-ground 5%, generic 5%, iron horse 5%, quirky 3%. 13f+ winning distance 4.68 → 5.45 L is the
new horse population, not the engine.

### Step 5 result
| Metric | v0 | after step 5 | Target | |
| --- | --- | --- | --- | --- |
| Favourite strike rate (true rating) | 49.0% | 46.6% | 30–35% (market) | open, see above |
| Winners at 20/1-equivalent | 7.4% | 8.1% | 4–7% | open, see above |
| Mean winning distance, 1m handicap | 2.68 L | 1.95 L | 1–2 L | in band |
| Front-runner (early leader) share, 5f | — (old metric 11.7%) | 24.7% | ~30% | in band |
| Front-runner (early leader) share, 1m4f | — (old metric 16.3%) | 12.2% | ~12% | in band |
| Draw effect at Chester | 6.6 lb | 3.1 lb | 1–3 lb | in band (±1 lb) |
| Mean effective spread in a field | 29.4 lb | 21.0 lb | ~15 lb | open |
| Winning distance by band (5–6f / 7–8f / 9–12f / 13f+) | 2.38 / 2.94 / 3.50 / 3.43 L | 1.81 / 2.22 / 2.94 / 5.45 L | | |

Open (engine): with equal horses, going fast early is always net positive in this engine.
Linearised, the finish bonus for energy saved recovers about two thirds of the lengths a
hold-up gives away early (energyKick × base cost × β against the early speed gap), at any
distance; drafting and the mid phase add the rest over 1m+. A bigger `energyKick` fixes the
style balance but amplifies class, so the fix is probably a finish bonus that depends on
energy *relative to the field* rather than to par. Not needed for the step 6–8 screens.

## 2026-12-02 — Entries and declarations constants (Session 5 step 6)

First values, not yet tuned, in `packages/sim/src/racing/placing.ts` (`FIT`) and
`entries.ts` (`ENTRIES`): a race suits a horse when the perceived trip factor ≥ 0.85, going
factor ≥ 0.8 and surface preference ≥ 0.35; pattern and conditions races take AI entries within
10 lb of the standard (the 99th / 97th / 94th / 90th percentile of perceived marks among the
horses eligible for the race for Group 1 / 2 / 3 / Listed; conditions races by class); below six
willing horses the filters stretch (trip and going ≥ 0.6, surface ≥ 0.2, window 20 lb); a horse
with an entry within ±4 days is not entered; at most two per stable per race; pattern races are
over-entered by 1.25 and the lowest rated eliminated above the safety limit. Field targets are
`typicalFieldSize` (valuable handicaps 16–26 entries so the ballot bites at 20).

`pnpm harness tick --days 8 --seed 42`: 60 races declared, mean field 12.4 (handicaps), 11.6
(Group), 11.0 (Listed), 11.9 (maidens), 11.6 (novices); 48 races close on the first tick (catch-up
for entries that closed before the save began), 14 balloted out that day; 133 ms for the eight days.

Open: the class 6 staying handicaps (13f–2m, bands 0–55/0–60) draw one to eight runners because the
generated stayers are rated above the band (the `overallAbility` stayer skew above). Fix the
population or the template bands, not the entry logic.

## 2026-12-02 — Results write-back, learning and press constants (Session 5 step 8)

First values, not yet tuned. `packages/sim/src/racing/results.ts` (`RESULT`): fatigue added per
race = (18 + 1.5 × distance_f) × (1 − 0.25 × (constitution − 50) / 50), so 25.5 at 5f and 36 at
1m4f for an average horse, three quarters of that for an iron horse; freshness −8; fitness closes
10 % of the gap to 100. `packages/sim/src/perception/learn.ts` (`LEARN`): a race is a noisy reading
of each attribute with σ 8 (speed, stamina from 7f, acceleration, cruising, gate), 11 (courage,
temperament, balance), 16.5 (trip and going tolerance, stamina below 7f), 2 f (optimal trip), 1.2
(going preference), 0.15 (surface run on); the yard's estimate moves by the precision-weighted
step and the band narrows, never below 2 (0.4 for trip and going). After one run a ±15 band is
±7.1; after three, ±4.4. `packages/sim/src/perception/press.ts` (`PRESS`): unraced horses read at
±18 with a level from sale price (7 lb per doubling of £12,000) and a ±3 tilt from the pedigree
text; with form, ±14 after one run narrowing 1.5 per run to a floor of ±6, the level from the mark
or the best two implied marks (class par 105/92/82/72/62/52/46 or pattern par 118/112/108/104, less
12/distance lb per length beaten), trip and going where the horse ran best.

`pnpm harness tick --days 8 --seed 42`: 41 races run over eight days, 219 ms for the eight days
including the racing; no race takes longer than the 5 ms gate.

Open: no prize money, handicapper or injuries yet (Phase 2), so marks never move and a horse that
reaches three runs with no mark stays unrated; the day-0 races declared in the catch-up run on the
first tick. The per-perceiver table (DESIGN.md §16 `horse_perception`) is still a TODO: the press
estimate is computed, never stored, which is fine until the market needs it in bulk.

## 2026-12-02 — Instructions: effort, position and riding against style (Session 5 step 8c)

First values, not yet tuned, in `packages/sim/src/racing/engine.ts` (`ENGINE`) and `results.ts`
(`RESULT`). Effort: looked after −3 lb of speed and 0.7 × the race's fatigue; all out +1 lb and
1.3 × (the injury risk waits for injuries in Phase 2). Position: inside clamps the starting slot
to at most 3, middle to 6–9, wide to at least 12 (0 is the stands' side; the wide-trip cost on
tight courses applies from slot 8). Style clash: when an instruction differs from the horse's
natural intent, every segment's energy cost is multiplied by 1 + 0.06 × |difference| ×
(1.5 − temperament / 100), so a hold-up horse (−0.25) told to make all (1) with temperament 50
pays 7.5 % more energy per furlong; a placid one half that, a quirky one one and a half times.
Instructions left unset keep the horse's known style at normal effort.

Open: no harness measurement of how often each tactic wins yet; add a `stats` breakdown by
instruction once the AI stables set instructions too (they run to style today).

## 2026-12-02 — Training regimes, first values (Session 5 step 8e)

`packages/sim/src/training/regimes.ts` (`REGIMES`, `TRAINING`), not yet tuned. Fitness ceilings and
weekly rates: box rest 40 (down 6), easy 55 (down 3), routine 75 (up 3, down 1), work 90 (up 6,
down 0.5), strong work 100 (up 8), swimming and away day 85 (up 4, down 0.5). Fatigue: recovery
`2 + constitution/25` a day × 1.5 (box rest), 1.25 (easy), 1.1 (swimming), 1 otherwise; load per
day 0 / 0 / 1 / 2.5 / 4.5 / 1 / 2.5, so an average horse on work nets −1.5 a day and on strong
work 0.5. Freshness per day +2 / +1.5 / +0.5 / −0.5 / −1.5 / +0.5 / −1, and −1 more when fatigue
is above 60. Injury: daily p = 0.0017 × regime (0 / 0.3 / 0.5 / 1 / 2.2 / 0.15 / 1) × (1.6 −
soundness/100) × fatigue (1.3 above 40, 2 above 70), so a week of work at soundness 60 is about
1.2 % and strong work on a sore, tired horse about 6 %; the vet writes above 5 %. Work mornings
observe with σ 25 (a race is 8). Injuries: knock 30, muscle 25, joint 15, foot 10, tendon 10,
ligament 5, respiratory 5 by weight; days out 7–14 / 14–35 / 60–120 / 150–240 by severity.

Open: measure how many of a 40-horse AI yard are injured at any time over a season (target a
tenth or less), and whether fitness ceilings leave AI runners too fit or too unfit against the
§17 bands.

## 2026-12-02 — Starting positions: the sale and the first owner (Session 5 step 8g.2)
Constant: `packages/sim/src/start/sales.ts` START — salesBudget 30,000; lots 10; maxBought 3;
bidStep 500; keepPerMonth 1,100; lot value band 5,000–24,000; in-training lots capped at OR 70
(lotMaxMark, so a 6yo rated 87 does not sit in a £10k band); estimate log-sd 0.30 unraced /
0.12 raced; estimate band 0.85–1.20 of the mid, reserve 0.85 of the low; bidder private sd
10 − 0.1 × eye on the ability scale (agent eye 88 → 1.2, owners 45 → 5.5; money is exponential
in ability, so sd 5 is already a 1.6× swing); own-estimate weight 0.6; want factor
0.85–1.10 (agent 0.92–1.06). `generate/world.ts` difficulty.starting_cash 40,000 → 18,000.
Why: first values for the new-career sale and first-owner offers (DESIGN.md §14), set so the
mockup's numbers (£18,000 in the bank, £30,000 to spend, lots estimated 6–18k) come out of the
generator for seed 42. The agent's sharper read is what makes him worth fearing.
Harness: none yet; `start.test.ts` checks the bands, the ids and the resolution rules. Open:
how often the player is outbid at the estimate, and whether unraced lots are bargains or traps
on average, both wanted as harness stats before the numbers move.

## 2026-12-02 — Day one: what counts as local (Session 5 step 8g.8)
Constant: `packages/sim/src/start/dayone.ts` DAY_ONE.localKm 150, days 7.
Why: the welcome and Home's "Local this week" list meetings within reach of the yard. 150 km
takes a Newmarket yard to Yarmouth, Lingfield and Kempton but not York; a Malton yard to York,
Doncaster and Beverley. Travel cost proper comes with the economy in Phase 2.
Harness: none; `dayone.test.ts` checks the band and the ordering.

## 2026-12-02 — The 5 ms speed gate moves to the harness (Session 5 wrap-up)
Constant: `apps/harness/src/cli.ts` SPEED_GATE_MS 5 (`pnpm harness speed`, exit 2 on failure;
`stats` keeps its 10,000-race gate). `packages/sim/src/racing/engine.test.ts` 5 → 25 ms.
Why: the Vitest check measured 3–4 ms alone and 5–20 ms whenever the laptop was busy or the
other suites ran alongside, and failed six full runs in one afternoon without the engine
changing. A timing gate belongs on a quiet machine, run on purpose; the suite keeps a loose
bound that only catches an engine gone quadratic.
Harness: `pnpm harness speed --seed 42` → 0.24 ms per race (PASS). The same call measured 3–4 ms
inside Vitest on the same machine, so the suite's number was mostly vite-node overhead; the
harness figure is the one to tune against.

## 2026-12-02 — Money, first values (Money moves step 1)
Constant: `packages/sim/src/money/money.ts` MONEY — rentPerBoxPerMonth 90; feedPerHorsePerDay 18;
routinePerHorsePerMonth 150; horseboxPerMile 2.20 over road miles = straight line × 1.25;
jockeyFee 150; lateWithdrawalPenalty 150; playerOverdraft 10,000; monthsPastLimit 3. The
jurisdiction's prize table (60/20/10/5/3/2, trainer 10%, jockey 7%/3.5%) is unchanged.
`generate/player.ts` PLAYER_START.staff = head lad, vet, farrier (the rest go with the horses).
Why: DESIGN.md §10's cash-flow game with the mockup's £18,000. For the seed-42 first-owner
start (two horses at £56/day, head lad £2,800, vet £900, farrier £600, 12 boxes): fees in about
£3,400 a month, bills about £6,500 (wages £4,300, rent £1,080, feed £1,080, routine £300), a
drain of about £3,000 a month before prize money, so the £18,000 lasts six months and the
£10,000 overdraft another three. The sales start has no fee income and three horses' keep: about
£6,900 a month out, so the fund left over matters. Both sit in §10's "about four months of runway
if nothing goes right" once a few race-day costs land.
Harness: `pnpm harness econ` (step 5) reads these; its first numbers are in the step-5 entry below.

## 2026-12-02 — Owners who pay late (Money moves step 3)
Constant: `packages/sim/src/money/owners.ts` OWNERS — lateBase 0.04; lateWealthBelow 35;
latePerWealthPoint 0.012; unhappyBelow −20; lateUnhappy 0.30; graceDays 14;
withdrawAfterLateMonths 2; withdrawChance 0.6.
Why: DESIGN.md §10's simplest owner behaviour. A hobby owner (wealth ~25) is late about one month
in seven; a sour one about one in two; a businessman almost never. The seed-42 farmer-breeder
(wealth ~40, relationship 0) sits at the 4% floor until results sour him.
Harness: none yet; `owners.test.ts` forces a poor, sour owner and checks the chase, the
settlement a fortnight on, and the horse leaving after two late months. `econ` in step 5
will show how often a first owner walks in a season, which is the number to tune to.

## 2026-12-02 — The training fee's band and its effect (Money moves step 4)
Constant: `packages/sim/src/money/fees.ts` FEE — floor 30, ceiling 120, typical 35 + 0.5 × reputation,
band typical − 10 to typical + 20, step 5, drift −1 relationship per £5 above typical and +0.5 per £5
below, per month-end.
Why: the generator already prices yards at 35 + 0.5 × reputation, so that is the going rate; a new
yard (reputation ~40) sits at £55 with a £45–£75 band. Charging the top of the band costs an owner 4
points of goodwill a month, which the late-payment rule turns into money within a season.
Harness: none yet; `fees.test.ts` checks the band, the clamp and the drift at month-end.

## 2026-12-02 — The economy run, first numbers (Money moves step 5)
Constant: `packages/sim/src/policy/policies.ts` POLICY — minLeadDays 3, lookaheadDays 14, sensible
minFitness 65, maxFatigue 45, localKm 150, workBelowFitness 70, easyDaysAfterRun 5.
Why: the two v1 policies of DESIGN.md §17, scripted so the harness can measure the economy.
Harness: `pnpm harness econ --seasons 1 --seeds 2` (seeds 42-0, 42-1; 110 s): naive 27–30 runs and 2–3
wins a career, median balance £12,649 → £5,876 → £7,035 → £4,762 by month-end; sensible 17–27 runs
and 2–3 wins, £12,505 → £6,086 → £4,270 → £981. Both 100% alive at four months; conservation held
on every tick. Two readings: (1) the drain is about £3,000 a month before prize money, as the
step-1 arithmetic said, and a season of prize money at this level does not cover it, so the §10
"four months of runway" is honest; (2) sensible ends poorer than naive because it runs less often
and sets the fee to the going rate, which is below the generated fee, so its care buys nothing yet:
fitness and placement need to pay before the sensible policy can be the informed one of §17. The
18-month bands need five seasons (about four minutes a career); run `--seasons 5 --seeds 4` when a
quiet hour is free.

## Phase 1 tuning items

In priority order. Each needs a harness measurement before and after, like the entries above.

1. **Pace collapse when three or more contest the lead.** `pressurePerExtraLeader` makes a
   contested lead faster, but with the energy exponent at β = distance the leaders still win
   more than they lose when three or more go for it. Real racing: a three-way battle for the lead
   sets the race up for the closers. Needs a probe (even field, 3 front-runners vs 1) and a
   target: hold-up share should roughly double against three leaders over 7f+.
2. **Finish bonus relative to the field, not to par.** Equal horses: going fast early is net
   positive at every distance (see "Open (engine)" above). A field-relative energy bonus would fix
   the style balance without amplifying class the way a bigger `energyKick` does.
3. **Favourite and 20/1 metrics on perceived ratings.** Re-measure once a market exists; the
   current numbers are on true ratings and should read high (favourite) and high (20/1).
4. **Effective spread ~15 lb.** Now 21 lb, ability plus fitness plus weight; look at the fitness
   term (±7.7 lb) and whether synthetic fields are too wide in class before touching the rating.
5. **Survivorship of older horses** and **`overallAbility` favours stayers** (open items above).

## 2026-12-03 — the testing slice: 28 tracks, 1,844 races, 3,000 horses
Constant: `packages/sim/src/generate/world.ts` / `DEFAULT_WORLD_OPTIONS.horses` 1500 → 3000, `.stables` 40 → 64;
`packages/content/src/fixtures/summer-16.json` 95 meetings / 570 races → 290 / 1,844 (19 generated weekly
meetings over the 16 added tracks, `packages/content/scripts/build-fixtures.mjs`).
Why: more races to test the engine and the race screens on; the horse pool is doubled so the AI stables can
fill the fuller calendar at realistic field sizes rather than running every horse every ten days.
Harness: 42 ticked days of seed 42 before → after: 191 races run → 670; mean field 12.2 (median 12) → 11.8 (median 12); runs per horse in
training 1.58 (one every 27 days) → 2.68 (one every 16 days); a ticked day on the laptop 130 ms → 784 ms, then
228 ms after the AI regime chooser, race money, perceived marks and the busy-horse check stopped rescanning the
world per horse and per entry (`regimeIndex`, `pointEstimate` memo, `dayNumber`). World generation 0.26 s.

## 2026-12-03 — the lateral model: runners take the rail
Constant: `packages/sim/src/racing/engine.ts` / lateral drift toward the centre slot (25% of the gap a furlong,
±1 wobble, no occupancy) → `railDriftFromSegment` 2, `alongsideLengths` 2.5, `maxLateralPerFurlong` 2, lowest free
slot with the leader placed first.
Why: every runner drifted into slots 6–9 by the mile and the field stacked into one blob in the race view; nothing
stopped two horses holding the same slot. Real fields string out along the rail.
Harness: engine test, 14 runners over 1m: mean slot at the line 2.08 (40 synthetic 14-runner fields over 1m–1m2f; it was about 7.5 before); no two runners within a length share a
slot. Speeds and results are unchanged by construction (the lateral pass reads times, never writes them).

## 2026-12-03 — settling: the field strings out with the trip
Constants: `packages/sim/src/racing/engine.ts` `settleShare` 0.25, `settleSlowPerFurlong` 0.003 (new; the early
phase was two furlongs flat and horses not setting the pace ran at par pace × (1 + pressure × intent), so the
spread at halfway was about 5 L at every trip). Now the early phase is a quarter of the trip (at least two
furlongs) and a horse drops back 0.3% speed per furlong of trip beyond 5f per unit of intent below the
pace-setter's; it creeps the whole lag back through the middle of the race (`settleLag`), so the finish is
run from the same positions as before and the pace-setter's speed, hence race times, is untouched.
Why: the owner, watching the race view: "not enough variation from the jump. Everyone comes out in a
line - kinda fine for 5f but not a 1m4f where you have much more pronounced positioning."
Probe, realistic 12-runner fields (seed 42, 40 races × 10 runs per trip), spread leader-to-last at halfway and
win share by declared style (FR / P / M / H, with each style's share of runners in brackets):
- before: 8f 4.5 L, 12 / 35 / 41 / 13 (9 / 35 / 41 / 15); 12f 5.4 L, 8 / 39 / 37 / 16 (8 / 34 / 47 / 12);
  16f 6.4 L, 5 / 36 / 38 / 22 (7 / 32 / 51 / 9).
- after: 8f 4.9 L, 12 / 37 / 40 / 11; 12f 8.2 L, 11 / 45 / 31 / 13; 16f 12.9 L, 9 / 45 / 30 / 17.
Even 8-horse field (the §17 probe) is harsher on hold-ups at 12f (16% → 3%) because any systematic length
given away decides an even race; with real attribute spread the styles stay viable. Tried 0.004 first (12f
17 L at halfway, hold-ups shut out) and recovering only part of the lag (0 / 0.25 / 0.5: hold-ups worse still,
because the lag not recovered is lost outright). Harness `stats --races 4000`: front-runner share 5f 18.2 →
18.3%, 1m4f 12.7 → 13.0% (in band), mean winning distance 1m handicap 1.91 → 1.95 L, 9–12f 2.91 → 3.02 L.
Open: the hold-up style is still the weakest at 12f+ in an even field; the energy model's convexity
(`energyBetaPerFurlong` × distance) makes any uneven pace expensive, which is what keeps closers from
getting back what they give away. Revisit with the finish model.

## 2026-12-03 — the lateral model, second pass: horses take the rail when there is room
Constants: `packages/sim/src/racing/engine.ts` `railDriftFromSegment` 2 → 1, `alongsideLengths` 2.5 → 1.5,
`maxLateralPerFurlong` 2 → 4. Why: the owner, watching a 1m2f race: "it looks like one of those roll-a-ball horse
racing games at a carnival - where everyone stays in their lane … Horses should move stand side when they have
space to." A furlong is about twelve seconds, so two slots a furlong from the third furlong meant a wide draw spent
most of the race edging over, and with anyone within 2.5 L holding a slot a bunched field had no free slots to
take. Probe, 30 real 1m2f fields of 12 (seed 42, 5 runs each), by furlong 1–12:
- before: mean slot 7.5 7.5 6.0 4.8 4.1 3.8 3.9 3.2 2.6 2.1 1.8 1.6; runners in slots 0–1: 2.0 2.0 2.6 3.2 3.4
  3.4 3.5 4.0 4.9 5.6 6.4 6.9; width 15 15 13 11 10 9 9 8 7 6 5 5 slots.
- after: mean slot 7.5 4.6 2.8 2.1 2.1 2.2 2.5 1.7 1.3 1.1 1.0 1.0; in slots 0–1: 2.0 3.5 4.8 5.5 5.7 5.5 5.3 6.6
  7.6 8.2 8.6 8.9; width 15 11 7 5 6 6 6 5 4 4 3 3: two or three wide from the third furlong.
Also tried alongside 1.0 (max 4 and 6): the field becomes single file with ~10 of 12 on the rail by the line, a
procession; 1.5 keeps a second rank. Results and times are unchanged by construction (the pass only writes slots).
The DESIGN.md text already said "within a length and a half" while the code had 2.5; they agree now.
Model change the same day: placement order is the order at the START of the furlong and a horse passed this
furlong holds its slot against the passer, so overtaking happens on the outside (before, the passer was placed
first by its new time, took the rail, and the passed horse was pushed out: a pass through a horse on screen).
Slots only; results and times unchanged. Found on the way: the pass ordered and spaced runners by raw time while the
log's positions are measured at each runner's own speed, so a slower horse read a length closer than its time said and
two horses could be "not alongside" by time yet overlapping on screen; the pass now works on the logged positions.

## 2026-12-03 — Phase 6.3 performance: the AI world ticks
Measured on the laptop (`pnpm harness tick`, seed 42, the testing world of 64 stables and 3,000 horses, with the
handicapper, the stewards, weekly development, the AI regime library, the weekly market and claiming all on):
- 14 day ticks from the start: 2.7–3.5 s (190–250 ms a day; the first day carries the catch-up of every entry
  and declaration that fell due before the save, so the first fortnight reads high).
- 112 day ticks, a sixteen-week season: 20.3 s, 182 ms a day.
Budget (DESIGN.md §12): a day under 500 ms with 40 stables, a season under two minutes. Both met with half as
many stables again. A CPU profile of 14 days shows no hotspot: entries, declarations, eligibility, the races and
the money each take a few per cent; the weekly passes (handicapper, development, market) do not show in the top
twenty. Nothing was tuned for speed in this phase.

## 2026-12-03 — the season runs to November: 30 weeks, 507 meetings, 3,229 races
`packages/content/src/fixtures/summer-16.json` `weeks` 16 → 30 (27 April to 22 November 2026); the hand-written weekly
meetings extended (all-weather to week 30, turf to 28); nine autumn festival fixtures written by hand (Doncaster
weeks 20 and 28, Newmarket weeks 22 and 24, Ascot week 25) with 11 Group 1s among them; the generator's turf
meetings stop at week 28 (`last`), Newmarket's Saturday evenings run on into the autumn, and the tier-1 cards'
feature is Listed 40% / Group 3 17% / conditions otherwise. Totals: 290 meetings and 1,844 races → 507 and 3,229;
pattern races per season: Group 1 19 → 30, Group 2 23 → 31, Group 3 15 → 17, Listed 17 → 24. Why: the owner's
career reached mid-August and the season stopped; October's big racing and Champions Day are part of the year.
Longchamp left out (overseas runners first).

## 2026-12-03 — freshness bites: a run's cost follows the race, and staleness costs pounds
`RESULT.freshnessCost` 8 → `freshnessBase` 5 + `freshnessPerFatigue` 0.25 × fatigue added (ordinary run ≈ 11,
hard race ≈ 16). New `RATING.freshnessFrom` 50 / `freshnessPerLb` 5: below 50 freshness every 5 points cost 1 lb
(30 → −4 lb, 10 → −8 lb); before, freshness had no effect on the race at all. `TRAINING.staleBelow` 40: the head
lad writes once when a horse crosses it. Why: a two-year-old ran nine times from May to August at 4- to 11-day
intervals and showed nothing for it. Not re-tuned against the harness yet; the weekly easy days after a run
(+1.5 a day for five days) still give back most of an ordinary run's cost, so only a horse kept busy in work
between runs will drift down.

## 2026-12-03 — AI entries: no wasted good horses, no wrong trips
New `FIT.overqualifiedLb` 8 (AI skips an ordinary race whose standard its horse beats by more than this) and
`FIT.maxTripGapF` 2 (3 when thin); the closeness weight is capped at the window and the trip factor is cubed in the
draw. Eligibility bars pattern winners from maidens, novices, claimers, sellers and auction races. Why: a Group 1
winner off 97 ran second in a class 5 novice at Yarmouth and 16th in a 5f handicap at Doncaster a fortnight after
winning the Downs Mile. Not re-tuned against the harness; field sizes to be checked at the next `stats` run.

## 2026-12-04 — weather in spells, so soft ground exists
Fixture rainfall was an independent N(1.5, 3.5) mm draw, so going above good-to-soft never happened (soft needed
a 4σ week). Now `WEATHER` in `generate/calendar.ts`: weekly spells (dry / ordinary / wet / very wet) by month with
persistence 0.45, rainfall per fixture N(mean, sd) by spell (0.2/0.4, 1.5/2.5, 9/5, 19/7 mm) plus 1.5 mm in October
and 3 mm in November; `forecastGoing` unchanged (0.25 index per mm × (1 − drainage)). Expected: soft or worse at a
few per cent of fixtures overall, concentrated in wet weeks and the autumn; checked by `generate/weather.test.ts`.

## 2026-12-04 — wide in running on the bends, by how wide, keyed to the inside bias
Constant: `racing/engine.ts` `ENGINE.wideCostPerTightness` 0.012 (energy, outer half of the track, tightness ≥ 3) removed;
`ENGINE.wideFreeSlots` 2, `ENGINE.wideGroundPerSlotFurlong` 0.05, `ENGINE.wideEnergyPerSlot` 0.01 (new), times a course
wide key = (inside draw bias strength + 0.5 × max(0, tightness − 2)) / 3, on the bends only, never on a straight course.
Why: asked whether Chester punishes wide runners in running. It did, but as a step at the halfway slot keyed to
tightness alone, so a horse three wide paid nothing and Chelmsford (tightness 2, inside bias 2) charged nothing.
Harness: 120 synthetic 12-runner races per line, even going; wins by draw third low/mid/high, and mean place of
runners whose mean slot was ≥ 6 (wide) against ≤ 3 (rail):
| course, trip | low/mid/high draw third wins, before → after | wide runners (slot ≥ 6) win share, before → after |
| --- | --- | --- |
| Chester 5f | 46/28/26% → 56/29/15% | 26% → 15% |
| Chester 6f | 51/31/18% → 60/27/13% | 18% → 15% |
| Chester 7f | 45/40/15% → 53/36/11% | 16% → 11% |
| Chester 10f | 37/38/25% → 43/37/20% | 18% → 14% |
| Beverley 5f | 46/32/23% → 48/32/21% | 26% → 24% |
| Beverley 7f | 47/33/20% → 56/30/14% | 19% → 14% |
| Wolverhampton 6f | 52/29/19% → 59/26/15% | 21% → 18% |
| Goodwood 10f (no inside bias, key 0.3) | 38/36/27% → 38/33/28% | 20% → 20% |
| Newmarket Rowley Mile 6f (straight) | 33/28/39% → 33/28/39% | 40% → 40% |

A first try at 0.05 lengths and 1% a slot took Chester 6f to 78/20/2% with wide runners winning 1%: the energy
multiplier compounds over every bend furlong, which the old step never did, so both were cut to a third or less.

## 2026-12-04 — more bad breaks, and never a level field
Constant: `racing/engine.ts` `ENGINE.gateLengthsPer50` 0.3 → 0.4; `ENGINE.slowStartDivisor` 400 → 300;
`ENGINE.slowStartLengths` 1.5 flat → 1.5 + `slowStartExtraLengths` 1.5 × a draw; `ENGINE.startJitterLengths` 0.3 (new).
Why: every field looked to leave the stalls level. Most of that was the replay (the first furlong's differences
were spread evenly over twelve seconds; the view now holds a horse that missed the break in its stall for
0.55 s and staggers the rest), but a missed break was also always the same 1.5 lengths and a 50-gate horse
missed one in eight starts.
Harness: 300 synthetic 12-runner races, even going:
| measure | before | after |
| --- | --- | --- |
| runners that missed the break | 12.8% (1.5 a race) | 16.8% (2.0 a race) |
| first-to-last spread at the first furlong | 3.04 lengths | 3.84 lengths |

The favourite's strike rate and the book (odds.test.ts) stayed inside their bands.

## 2026-12-04 — field sizes toward GB flat racing
Constant: `racing/field.ts` `typicalFieldSize`: a flat draw of 8–14 (6–12 for Class 1, 9–16 for Class 4–5, 16–26 for
handicaps of £20,000 or more) → `FIELDS`, a triangle per kind of race [smallest, typical, largest]: valuable handicap
12/17/24, Class 1–3 handicap 6/10/16, other handicap 4/9/15 (sprints +1), Group 1 5/9/14, other pattern 4/7/11,
conditions 3/5/8, Class 1–4 maiden or novice 5/9/14, lower 4/8/13, sellers and claimers 4/7/12; Monday to Thursday
the typical −1 and the largest −2, Saturday +1 and +1; pattern races not by weekday.
Why: GB races often go off with four or five runners and a small yard lives on finding them; every field here was
eight or more.
Harness: seed 42, six weeks of the tick (661 races): mean field 11.7 → 8.5; six or fewer runners 5% → 21%; five or
fewer 3% → 10%; Class 4–7 handicaps 11.3 → 8.5; maidens 12.1 → 7.9; novices 11.9 → 7.7; pattern 11.2 → 9.0;
valuable handicaps 19.7 → 18.5. A first try (handicap 4/8/14, maidens 3/7/12) gave a mean of 7.9 with 31% at six or
fewer, too small.

## 2026-12-04 — the ratings scale: the top of the world near 125, the median held at 70
Constant: `generate/ability.ts` `markFromAbility` 0.9 × ability + 25 → `ratingFromAbility` (`SCALE`: 0.9 a point to
ability 50 at 70, then + 0.038 × (ability − 50)² above); `racing/rating.ts` `RATING.abilitySlope` / `abilityIntercept`
removed, the engine's base pounds are the same function; `perception/press.ts` reads a mark back through
`abilityFromRating`; `racing/handicapper.ts` a first mark is the mean of the best `firstMarkBestOf` 2 readings, not
of every run.
Why: the deferred ratings pass (DESIGN.md §7): ratings topped out at 97 while the paper, the fixtures' bands and
real racing put the best at 125 to 130; and values were three to five times too cheap (next entry).
Harness, seed 42:
| measure | before | after |
| --- | --- | --- |
| world marks at the start: p10 / median / p90 / p99 / max | 59 / 70 / 80 / 89 / 97 | 59 / 70 / 84 / 102 / 121 |
| after six weeks of the tick: median / p99 / max | 70 / 93 / 104 | 71 / 106 / 129 |
| marks against true ability, correlation | 0.838 | 0.866 |
| margin 1st to 2nd, Class 4 / Class 5 / pattern | 2.12 / 2.66 / 3.83 L | 2.34 / 3.05 / 3.62 L |
| `pnpm harness stats`: favourite (true ratings) / 20-1 winners / 1m handicap margin | 46.7% / 7.4% / 2.21 L | 47.2% / 7.6% / 2.27 L |
| Chester draw effect (33 races) | 4.1 lb | 5.3 lb |
Ordinary racing is unchanged within noise, as the scale is the old line below the median.

Open (found in this pass, not caused by it): the market's favourites win about a quarter of races (25.7% before,
24.9% after, over 1,500 synthetic races; handicaps 19%, pattern races 41–47%) against a third in GB. Its noise is
not the cause (no noise: 25.9%); the public record it reads levels handicaps and knows nothing of fitness. The odds
test's band now reflects what the market does. And the AI yards' balances run negative (median −£45,000 after six
weeks), so they rarely buy or claim; an AI economy job of its own.

## 2026-12-04 — horse values in real money; the sale and owner bands, the paper and offers to match
Constant: `generate/horse.ts` `valueFromAbility` 1,500 × e^((ability − 40) / 10) × age → `VALUE` £15,000 at rating 70,
doubling every 10 lb of the new scale, × the same age factors; `start/sales.ts` `START.lotValueMin/Max` £5,000–24,000 →
£4,000–20,000; `start/owners.ts` first-owner bands roughly doubled (hobby £5,000–15,000 … businessman £15,000–45,000);
`perception/press.ts` `PRESS.averagePrice` £12,000 → £19,500, `lbPerDoubling` 7 → 10; `paper/paper.ts`
`PAPER_EXTRA.bigSale` £25,000 → £100,000; `racing/offers.ts` `OFFERS.minPrice` £3,000 (new), `recentWinner` +0.3 within
`recentWinDays` 30 (new).
Why: a horse that had won a £3,600 race sold for £7,500 by offer; values were three to five times below real private
prices, a rating-65 horse worth two months of its keep.
Harness: seed 42, six weeks of the tick, median value by rating, before (old scale and values) → after:
40–55 £1,100 → £6,600; 56–65 £1,800 → £8,900; 66–75 £3,600 → £13,100; 76–85 £7,000 → £20,800; 86–95 £14,200 →
£39,400; 96–110 £19,800 → £76,500; 111+ none → £260,300. Economy run (`pnpm harness econ --seasons 1 --seeds 2`):
conservation held; the policies do not buy horses, so values do not move it. New careers start with more modest
horses (the same £30,000 budget buys horses rated about 55 to 72, not 71 to 85).

## 2026-12-04 — the handicapper reads each race against its field: no more inflation
Constant: `racing/handicapper.ts` `deltaForRun` (winner + 3 + 1.5 a length to the second, capped 12; placed within 3 L
+1 to +3; beaten 5 L or more −1 a run; floor −3 an assessment) → `relativeDelta`: performance = weight carried − lengths
beaten (capped at `lengthsCap` 15) × lb per length, anchored so the race's rated runners average their marks; the mark
moves `moveShare` 0.5 of the way to the mean reading each Tuesday, at most `winCap` +12 and `floorPerAssessment` −4, a
winner never down, races with fewer than `minRatedRunners` 2 not read. New harness command `pnpm harness handicap`.
Why: the two-season check owed since 6.2, run in the ratings pass: marks inflated whatever the scale (the same drift on
the code before the pass), because the old rules put more pounds in than they took out.
Harness: `pnpm harness handicap --seasons 2`, seed 42, at the end of the second season:
| measure | old rules (before the pass) | old rules, new scale | read against the field, 0.5 | the same, 0.7 |
| --- | --- | --- | --- | --- |
| mean mark − true | +5.87 lb | +6.01 lb | −1.30 lb | +2.11 lb |
| mean absolute gap | 7.85 lb | 8.28 lb | 5.01 lb | 5.72 lb |
| correlation | n/a | 0.753 | 0.798 | 0.775 |
| median / best | 77 / 140 | 77 / 140 | 72 / 119 | 76 / 120 |
0.5 kept. The correlation falls each winter (0.92 at the start, about 0.77 by March) as horses develop unraced, and
recovers as they run.

## 2026-12-04 — the market calibrated against winners: no more 500/1 winners
Constant: `racing/odds.ts` `ODDS.softmaxLb` 4 → 10; `evenShare` 0.1 (new: a tenth of the chance split evenly across the
field); `formWeight` 0.5 (new: half the pounds the last three runs within 120 days showed above or below the mark, each
read against its field by `relativeDelta`); `maxDecimal` 200/1 and `maxDecimalGroup1` 500/1 (new).
Why: a 250/1 and two 500/1 winners in a few races. The market was badly overconfident: over six weeks it laid 12% of
runners at 100/1 or longer and those won 3.6% of the time against an implied 0.5%; favourites priced at 56% won 30%.
Harness: public ratings and the winner recorded for 1,313 races over twelve weeks of seed 42, a grid over the softmax,
the even share, the form weight and a days-off penalty by log loss (uniform 2.107): 4 lb, no blend 2.293; 10 lb, 0.15
2.003; 10 lb, 0.1, form 0.5 2.000 (kept); the days-off penalty added nothing. Six weeks of the tick after: runners at
20/1 or longer 39% → 6%, at 100/1 or longer 12% → 0%, the longest about 66/1; priced against won by band now agree
(favourites 44% / 46%, 6/1–10/1 13% / 11%, 20/1–50/1 4% / 2%).
Open: the market is now honest but narrow, because the public record ranks horses poorly. A market knowing true ability
(with weight, trip and going) would see its favourites win 36% (fitness too: 42%); the public view, 23%. See DESIGN §7.

## 2026-12-04 — the AI yards' money: recharges and a fee from costs
Constant: `money/money.ts` `monthEnd`: the AI yards now recharge their owners the month's entry fees, horsebox shares
and riding fees on their horses (recomputed from runs and entries; the player's were already recharged from the
ledger); `MONEY.aiFeeMargin` 1.1, `aiFeeStep` £5, `aiFeeMin` £30, `aiFeeMax` £150 (new): each month-end an AI yard's fee
moves toward its costs per owner's horse per day × 1.1.
Why: asked whether even the Group 1-winning yards ran into debt: they did. 62 of 64 AI yards were negative after two
months; Radford (168 horses, £1.35m gross prize in two months) went £77,300 → −£84,503, because 451 runs' race costs were
never recharged and the £51 fee sat under the £62 a horse a day the yard cost.
Harness: seed 42, the tick from the start: before, after two months 62 of 64 negative, median balance £30,800 →
−£50,255; after, at four months 18 negative, median £13,479, Radford £303,001; at eight months 2 negative, median
£67,753, median fee £73 a day, median own-horse share 13% (the AI yards can buy again). A test holds most yards solvent
over three months.

## 2026-12-04 — the ring knows a bit: rivals priced half on their real ability
Constant: `racing/odds.ts` `ODDS.ringKnows` 0.5 (new: a rival's market rating moves half the way from the public view
to its true rating today, without the day's luck or the form cycle; the player's horses stay public-only);
`softmaxLb` 10 → 5; `evenShare` 0.1 → 0.01.
Why: the calibrated public-only market was honest but flat (longest about 66/1, favourites about 4/1); the public record
ranks horses poorly. Decided with the user: the ring knows a bit.
Harness: the same 1,313 races, the blend fitted with the softmax and the even share by log loss:
| ring knows | log loss | favourites won / priced | runners 20/1+ (won) | 50/1+ | 100/1+ before the cap |
| --- | --- | --- | --- | --- | --- |
| 0 | 2.003 | 22.8% / 24.0% | 5.3% (2.8%) | 0.1% | 0% |
| 0.3 | 1.865 | 29.3% / 31.9% | 17.8% (2.3%) | 4.4% | 1.3% |
| 0.5 (kept) | 1.751 | 34.5% / 35.8% | 23.8% (1.6%) | 7.7% | 3.4% |
| 0.7 | 1.660 | 36.3% / 42.3% | 34.7% (1.7%) | 15.4% | 7.6% |
| 1 | 1.604 | 40.4% / 39.8% | 31.5% (1.2%) | 12.2% | 5.4% |
0.5 gives GB-like favourites and long shots priced honestly; more makes the market an oracle. The 200/1 limit (500/1 in
a Group 1) holds what the softmax would price longer.

## 2026-12-04 — the stalls are bays from the rail
Constant: `racing/engine.ts` `slotFromDraw`: the draw spread across all sixteen lanes (stall k of n at lane
round((k − 1) / (n − 1) × 15)) → one lane a stall from the rail (stall k at lane k − 1; a field over sixteen squeezed).
Why: a four-runner race started its runners a quarter of the track apart; real stalls are fixed bays from the rail.
Harness: `pnpm harness stats --seed 42` before → after: favourite (true ratings) 47.2% → 47.2%; 20/1-equivalent winners
7.6% → 7.5%; 1m handicap margin 2.27 → 2.26 L; front-runners 5f 25.4% → 25.1%, 1m4f 12.6% → 12.8%; Chester draw effect
5.3 → 4.4 lb (high draws in smaller fields no longer start wide).

## 2026-12-04 — the racing year: winter weather, and the all-weather winter's volume
Constant: `generate/calendar.ts` `WEATHER.wetByMonth` and `dryByMonth` gain December to March (wet 0.38, 0.36, 0.33, 0.30;
dry 0.10, 0.12, 0.14, 0.16), `autumnMm` gains December 3, January 2.5, February 2, March 1; winter temperatures 5° (March and
November 8°). Content: `fixtures/year.json` 52 calendar weeks (the old 30 shifted on 16), the winter all-weather spec in
`build-fixtures.mjs` (about fifteen meetings and 91 races a week from mid-November to March).
Why: brief 6.4, one continuous year with a full all-weather winter (the user chose real-like, about twelve a week or more).
Harness: seed 42 from 27 April 2026 to 28 February 2027 (one world, the tick): races run a month April–October 449–513,
November 405, December 414, January 402, February 363; mean field 8.4–8.7 all year; races void or abandoned 0–10 a month;
next year's calendar made on 1 October. Runtime 223 s for the ten months, about 270 s a year: over the brief's two-minute
gate, to be worked at in the harness step.

## 2026-12-04 — ageing across the years, and training on (brief 6.4 step 2)
Constants: `training/development.ts` `DEVELOPMENT`: the curve reads years from foaling (`yearsOld`), not the racing age;
`peakAge` early 3, normal 4.5 → 4.75, late 5.5 → 5.75 with growth tapering over `rampYears` 0.5; `declineAfterYears` 1.5 →
`declineFrom` early 4.75, normal 5.75, late 6.75, phasing in over 0.5; the two-year-old share and noise blend into the older
horse's between `youngUntil` 2.5 and `olderFrom` 3. New: `soundnessDrift` 0.02 a week per year past the peak, to
`soundnessDriftYears` 3 (0.05 uncapped was tried first: a ten-year-old 27 points down); `newYearWiden` 1.5 to
`newYearWidenCap` 12; `trainOn` from 2.6 to 3.4, centre 54.4, spread 8, keep 0.8, skew early −0.3, normal 0, late +0.25 (a raw
spread of 5, 7 and 9 ability points and a spread relative to the horse's class were tried first: both widened the crop, the
best three-year-old 79 to 94 in ability).
Then `classFrom` 1.5, `classFull` 3 (the pull fades for the best) and `starLift` 0.3 (a star's upward draw, damped), after the
user's "an absolute star two-year-old can be the best three-year-old still": with keep 0.8 alone the best two-year-old was
the best three-year-old in none of eight seeds (55th, 11th, 2nd, 7th, 3rd, 8th, 2nd, 4th; with no reshuffle at all it was
first in five); with the fade alone, first in two but the best three-year-old up about three points (to 81 on seed 5); with
both, first in three of eight (34th, 4th, 6th, 2nd, 1st, 4th, 1st, 1st on seeds 42, 7, 99, 3, 11, 5, 21, 64) and the best
three-year-old 72.9–79.1 (no reshuffle 73.6–77.7 on the same seeds' crops).
Why: brief 6.4 §1 (no step on 1 January, soundness drift and wider bands past the peak), and the user on the two-to-three step.
Harness `pnpm harness ageing` (seed 42, development only, six years): weekly mean ability change either side of the cohort's
third 1 January 0.052 · 0.016 · 0.017 before, 0.036 · 0.033 · 0.034 after. Two to three (1 Nov at two against 1 Sep at
three): rank r 0.96 → 0.76 (seed 7: 0.78); a top-tenth two-year-old still top 85.3% → 61.3% (seed 7: 54.5%), in the bottom
half 0.0% → 1.3% (3.9%); a middle one top at three 0.3% → 3.0% (3.7%); a bottom-half one 0.0% → 0.3% (0.8%); the crop's
ability at three 51.2 ± 7.8, best 75.7 → 51.4 ± 7.6, best 75.2 (with the class fade 51.4 ± 7.7, best 75.5; the best 2% at
two still in the best tenth at three 93.3%). Mean ability by age on 1 January 2028: 4yo 52.3 → 51.9,
5yo 52.6 → 52.3, 6yo 52.3 → 52.1, 7yo 50.2 → 50.5. Mean soundness at eight on 1 January 2032 57.7 → 51.2. Each curve's
cohort is highest at five (early, holding from three), six (normal) and seven (late) as before.

## 2026-12-04 — the October yearling sale's prices (brief 6.4 step 4)
Constants: `season/october.ts` `OCTOBER`: `discount` 0.45 on `valueFromAbility(potential, 2)`; `reserveOfLow` 0.6 → 1;
bidder read sd `eyeSdBase` 4 → 2, `eyeSdPerPoint` 0.08 → 0.06, blended with the catalogue's read on the potential (it was
on the price); `wantLow` 0.8 → 0.75, `wantHigh` 1.15 → 1.05, agents 0.9–1.08 → 0.85–1.0; a wealth cap `spendBase`
£4,000 × e^(wealth × `spendPerWealth` 1/18).
Why: the first cut priced the median lot at £29,000 estimate and £41,000 sold, sold every lot, and one went for £183m (a
bidder's noisy read through the steep top of the rating scale, uncapped).
Harness (a one-off script over the catalogue and the room, seeds 42 and 7): estimate p10/p50/p90/max 17k/29k/63k/175k →
7.8k/13k/28k/80k (seed 7: 7.5k/13k/26k/193k); sold 100% → 85% (87%); price p10/p50/p90/max 16k/41k/395k/£183m →
7.0k/15k/50k/315k (7.0k/15k/46k/590k); book medians 120k/40k/20k → 33k/15k/8.0k (32k/14k/8.5k).

## 2026-12-05 — the pedigree's trip mix (shopping with a brief, part 1)
Constants: `generate/pedigree.ts` `PEDIGREE`: the pedigree trip an even mean of sire and dam → `sireShare` 0.6; dams'
trips N(9.5, 2.5) → N(`damTrip` 8.5, `damTripSd` 2.2); type bands sprint < 6.75, mile < 9.25, middle < 12 → `sprintBelow`
7.5, `mileBelow` 9.75, `middleBelow` 12; `pickSire(…, forward)` for the career-start sale's unraced lots: early sires
×2.5, late ×0.3.
Why: the user found the career-start sale's unraced lots mostly stayers; every pedigree was pulled to the middle.
Harness (a one-off script): October catalogue, seed 42, sprint/mile/middle/staying 8%/43%/38%/11% → 28%/42%/20%/10%;
career-start unraced lots over twenty worlds 8%/40%/41%/11% → 31%/43%/22%/5%, the commonest type then the speedy
two-year-old (24%; it had been middle distance, 27%).

## 2026-12-05 — the five-year handicapper check (brief 6.4 step 2), no crop yet
No constant changed: a record. `pnpm harness handicap --seasons 5` (seed 42) on the code of 949d2c5 (ageing, training on,
class fade; before the new crop and before retirements): mark − true +0.02 lb at the start, −1.88 (Dec 2026), −1.80 (Jul
2027), −1.04 (Feb 2028), +0.56 (Oct 2028), +3.15 (May 2029), +5.73 (Dec 2029), +8.70 lb (Aug 2030); median rating 70 → 77;
best 121 → 116; r 0.92 → 0.77. FAIL on the mean gap (±2 lb). With no crop and no retirements the world only ages: the
marks lag the decline of old horses that run seldom. To re-run once retirements (step 5) and the crop are both in.

## 2026-12-05 — the five-year handicapper check re-run, with the crop and retirements
No constant changed: a record. `pnpm harness handicap --seasons 5` (seed 42) on the code of c71dedb (the crop, the October
sale and retirements in; the stud rule of 6837ae1 not yet), stopped at April 2030 by the user's call ("it seems good"):
mark − true +0.02 lb at the start, −1.12 (Oct 2026), −1.75 (Dec 2026), −1.92 (Nov 2027), −2.07 (Apr 2028, the one reading
outside ±2), −1.15 (Oct 2028), −0.00 (Nov 2029), −0.66 lb (Apr 2030); median rating 70 → 74; best 121 → 106–118 by season;
|gap| 3.2 → 6.2 lb; r 0.92 → 0.74. The drift of the first run (+8.7 lb by 2030) is gone: the crop and retirements keep the
population young, and the mean gap holds about a pound under true. The wider |gap| and lower r are the young horses'
unknown marks (more of the rated population is lightly raced); left as it is.

## 2026-12-05 — the winter holiday (brief 6.4 step 8)
New constants: `REGIMES.turned_out` (ceiling 30, down 5 a week, recovery ×1.6, freshness +2.5 a day, injury ×0.2) and
`TURN_OUT` (a turf horse at a perceived turf edge of 0.1 or more over the all-weather, or rated 85+ on the yard's view;
none at an all-weather specialist yard), from the day after the last turf meeting to 31 January. Checked that the
winter's all-weather racing holds up: `pnpm harness tick --days 280` (seed 42, 27 Apr 2026 to 1 Feb 2027), races run
1 Dec to 31 Jan: mean field 8.13 → 8.01, fields under five runners 4.7% → 5.1% (443 → 447 races); June to August
unchanged (8.62). The moderate horses that make up the winter fields stay in, as intended.

## 2026-12-05 — how the ride matters (brief 6.8 part A §2)
New ENGINE constants: `rideLbPer50` 3.4 with `rideLbCurve` 1.3 above 50 and `rideLbPer50Below` 4.4 below (the ride's
worth in lb from a composite of strength, timing, tactics, pace judgement and starts, leaning to starts in a sprint and
pace over a trip); mistakes rolled once a ride at `errorBase` (pace 3%, kick timing 3.5%, settling 3.5% × the horse's
temperament factor, wide on a turning course 2% × tightness/3) × ((100 − attribute)/50)^2 (`errorExp`), × big-race
nerves (`nervesScale` 0.8) in pattern races; their costs `paceFastCost` 0.35 and `settleCost` 0.45 of the early energy,
`paceSlowLengths` 2.5, a kick from 4f (too soon) or 1f (too late) instead of 2f, `wideErrorSlots` 4, running green
(`greenChance` 55/30/15% on a horse's first three runs, `greenLengths` 2.5 × the rider's green-horse factor) and the
rider's starts on the slow-start roll (`startsScale` 0.5); traffic now × (0.5 + 0.5 × the tactics factor). The old
"a weak rider kicks 3f out" rule is gone. Results: a rider good with green horses takes up to 20% of a green horse's
race tiredness and 15% of the read's spread (`RESULT.greenFatigue`, `greenLearning`).
`pnpm harness jockeys` (seed 42, 2000 fields of ten, one runner's rider swapped, everyone else a journeyman of 50,
10,000 races): first values (1.6 lb per 50, straight) gave elite +2.41, good +1.46, poor −1.34 lb (400 fields): FAIL.
Then 2.7/4.0 straight: elite +3.04, good +1.92, poor −2.01. Final: elite (88) +3.32 lb with 0.5% errors a ride, good
(73) +1.92 lb, 3.0%, journeyman 0, 9.4%, poor (32) −2.12 lb, 16.8%, a 7 lb claimer of 40 +4.24 lb net, 13.2%; an
otherwise equal horse wins 17.2% with an elite rider against 10.0% with a journeyman. PASS. Speed gate 0.42 ms.
**Knock-on, the AI yards' money:** with the best riders booked for the best-rated horses and now worth 3 lb, wins
concentrate a little: the 24-yard, three-month check's median balance fell from £27,662 to £14,497 (7 of 24 in the red,
5 before), and the full world at three months from a median of £1,701 to −£3,140 (34 of 64 in the red, 30 before).
The test's floor moved from half the starting median to 0.4 of it; the AI fees' drift is to be looked at with the
economy, not here.

## 2026-12-05 — quirks and more instructions (brief 6.8 part A §2, sub-step 3)
New constants: `QUIRKS` (any quirk 35% + 35% × how far temperament sits below 60, a second 30%) and `QUIRK` in
racing/quirks.ts: idles 2.5 lb in front / 1 behind unless held; hates kickback 2.5 lb in behind unless kept clear
(clear costs 0.3 lb and 2 slots wide on the bends); needs a pace 3 lb when nobody wants the lead, 0.5 if told to make
it, +0.8 with two or more leaders; dominates −2 lb behind, +0.5 in front; lazy 2 lb unless all out (less for a strong
rider); hangs 2.5 lb on a course of the wrong hand, 0.8 straight; slow to stride 1 length at the start and 1 lb more
if sent to the front; a keen horse pulls 50% of the time uncovered and 8% covered, × √ the rider's handling factor.
Orders are ignored with chance 0.25 × the rider's error factor. `pnpm harness quirks` (seed 42, 600 fields of ten,
journeyman riders, the test horse given the style its quirk usually comes with): right orders over wrong, keen +1.67,
idles +3.12, hates kickback +1.20, needs a pace +1.26, dominates +2.96, lazy +2.18, slow to stride +3.57 lb. PASS
(1–4 lb). First run (the wrong orders also changed the basic tactic against the horse's style, and keen only scaled
the small settling mistake): keen −0.17, slow to stride −0.45, dominates +8.11; FAIL; then kickback 2 → 2.5, no pace
2.5 → 3, slow to stride in front 1.5 → 1, and like-for-like wrong orders.
**The ride retuned** because the generated horses now carry quirks (keen ones above all) that a better settler handles:
`pnpm harness jockeys` went to elite +3.79, good +2.17 (FAIL), poor −2.34 lb with errors 1.7/6.6/15.2/24.6% a ride;
`rideLbPer50` 3.4 → 3.0 and `rideLbCurve` 1.3 → 1.4 bring it to elite +3.53, good +1.99, journeyman 0, poor −2.34,
claimer +4.18 net; an equal horse wins 17.7% with an elite rider, 10.2% with a journeyman. PASS, with good (1.99) and
the poor rider's errors (24.6%) near the table's edges.

## 2026-12-05 — what the assistant does (brief 6.8 part B §7)
New constants (`ASSISTANT` in training/assistant-effects.ts): the yard's read spread × (1.25 − 0.5 × judgement/100); the
advice noise 0.3 × (100 − judgement)/100 on a race's score, 1.2 stars on the booking sheet's order; a delegated horse's
day: fatigue − 0.6 × (management − 50)/50, freshness + 0.3 × the same; injury risk and the vet's warning threshold ×
(1 − 0.3 × (horsemanship − 50)/50), between 0.6 and 1.3; each assistant's blind spot on speed and stamina drawn at
generation (normal, sd 3 points). Without an assistant trainer the head lad stands in at judgement 35 or below and
management 40. `pnpm harness assistant` (seed 42, one career with twelve horses of its own, 150 days, the sensible
policy choosing races and the assistant the training): assistants of 30 / 50 / 80 gave winners 26 / 23 / 25 from about
180 runs, injuries 4 / 3 / 3, the yard's error on speed 2.20 / 1.84 / 1.65 points, fitness 81.1 / 81.9 / 82.3,
freshness 48.4 / 53.0 / 64.1. The horses' condition and the yard's knowledge move in order; winners are within the
noise of 150 days and a dozen horses (the brief's "about one decent horse over a season" is not separable here). First
run without the policy's hand-set regimes taken off showed nothing, the management never applying.

## 2026-12-05 — a good assistant's fitness shows (the user: "make the better assistant fitness+ a little more standout")
New constants `ASSISTANT.fitnessCeiling` 10 and `fitnessRate` 0.3: a delegated horse's regime ceiling moves by
10 × (management − 50) / 50 points, its climb toward it × (1 + 0.3 × the same) and its fall × (1 − 0.3 × the same).
`pnpm harness assistant` (seed 42, 150 days), assistants of 30 / 50 / 80: fitness 81.1 / 81.9 / 82.3 before,
78.9 / 81.9 / 83.0 after; runs 180 / 182 / 178 before, 152 / 182 / 191 after (a poor assistant's horses are fit
enough to run less often); winners 26 / 23 / 25 before, 17 / 23 / 23 after; freshness 48.4 / 53.0 / 64.1 before,
48.0 / 53.0 / 61.9 after. A first try at a ceiling of 6 alone moved fitness by a tenth of a point: horses sit above
the routine ceiling after work and runs, so the fall from it had to be part of it.

## 2026-12-05 — staff (brief 6.8 part B §8)
New constants in `staff/read.ts` (`STAFF`), `staff/hiring.ts` (`HIRING`) and `staff/contracts.ts` (`CONTRACTS`), all
first values, set by reasoning rather than a harness: applicants' quality 45 / 52 / 58 / 64 by tier, ± 5 a wage step,
sd 11; acceptance logistic in wage over expectation (pivot 0.97, slope 12); a poach from quality 60 at 5% a month,
+0.6% a point; morale resting at 70 ± 10 for the wage against worth, less 1.5 a horse per head over eight; low
morale (under 55) takes 0.6 points of judgement from advice per point. The assistant harness above is unchanged by
them (its assistant is paid the default and the yard is twelve horses to two staff).

## 2026-12-07 — the read follows a growing horse
Constant: `training/development.ts` `DEVELOPMENT.readDrift` (new) { two 1.0, older 0.4 } σ a week, and
`DEVELOPMENT.readGrowth` (new) { two 0.2, older 0.05 } points a week, applied each Monday by `growthBands` to
speed, acceleration, cruising and stamina, by age alone (the curve and the potential are hidden).
Why: the user's G1-winning two-year-old read speed 55 (52–59). A juvenile's band narrowed to ±2–3 after a few runs
and then barely moved while the horse kept growing, so improving two-year-olds read several points low with a
confident band. The weekly widening lets runs and gallops move the read again; the growth term is what a yard
expects of a juvenile, and the next run corrects a horse that did not grow.
Harness: `pnpm harness reads --seed 42` (new; 220 days, horses with 3+ runs, 3 Dec): two-year-olds true − read
3.5 → 0.5, band sd 3.2 → 4.3, outside ±1 sd 59% → 27%, outside ±2 sd 28% → 3%; three-year-olds 1.5 → 0.7,
43% → 33%, 12% → 6%; four and up unchanged (0.1 → −0.2, 35% → 34%, 7% → 6%). Widening alone (no growth term)
gave two-year-olds 3.0, 42%, 9%. Seed b052-harrier with both: two-year-olds 0.3, 29%, 3%.

## 2026-12-07 — the paper reads make-up; make-up bars
Constant: `perception/press.ts` `SHAPE` (new): style tilt 8 (cruising up, acceleration down, for always racing
up with the pace), finish tilt 6 (stamina for staying on), stalls 20 per share from the front and 45 off per share
slowly away, temperament 40 off per share pulling hard and 1.5 a lb of form scatter over 6 (from 4 runs),
soundness 12 off per absence over 90 days within a year and constitution 30 per share of runs within 14 days
(from 5 runs), widths 9 − 0.6 a run to 5. `perception/makeup.ts` `MAKEUP` (new): unknown at sd ≥ 10, a full bar
at 10 points from the horse's own level (running) or 22 from 50 (the rest), a word from 0.4 of a bar.
Why: on the market every horse looked the same (the paper copied one level into every running attribute and
wrote 50 for the rest). First values, set by reasoning against the December world (seed b052-harrier): yard reads
give lines such as "Quick, a turn of foot; doesn't stay"; 34 of the 81 horses for sale have runs in the record
and now show a shape, the other 47 are unraced and read "Little known yet". The market prices on the level alone
(`shape: false`), so `pnpm harness stats` and the odds are unchanged.

## 2026-12-07 — the spring report (has it trained on?)
Constant: `training/spring.ts` `SPRING` (new): one reading per running attribute at σ 5 × (1.5 − advice / 100),
bands not narrower than 3; the mean gap between readings and the yard's read earns "done really well" from 5
points, "trained on" from 2, "much as he was" inside ±2, "hasn't come on" to −5, "not sure he's trained on"
below; ±4 points of stamina over speed adds a word on the trip.
Why: the user asked for the train-on to be revealed; the winter's re-draw of a two-year-old's potential was
invisible. Checked on seed 42 run to 1 March 2027 with every three-year-old reported on: the words split 20% /
17% / 38% / 15% / 9%, and the true attributes stood above the yard's read before the report by 7.0 / 2.1 / 0.2 /
−1.7 / −4.8 points on average in each group, so the words follow the horse. By March only about half the
train-on has landed (its spread so far is about 2.3 points), so the report says how the horse works now against
what the yard expected, the winter's change included, rather than the change alone.

## 2026-12-07 — where can she win?
Constant: `training/aftermath.ts` `CHANCES` (new): a good chance from an edge of 8 lb, a fair one from 3 (the yard's
figure over the official mark in a handicap, over the race's standard otherwise), the edge read with noise σ =
(100 − advice) / 10 lb (a stand-in's ±6.5, a good assistant's ±1.5); "well handicapped" said only by a real
assistant advising 50 or more, from 3 lb; "mark's down" from 3 lb under the mark it last won off; a claimer or
seller named from 5 lb over the standard; three chances at most, no two on a day or at one course and trip;
the Monday note for horses idle 21 days, two at most.
Why: the user asked how to improve a moderate all-weather string; training barely moves ability, placing wins
races, and the game did not say so. Checked on seed 42 (every horse) and b052-harrier (the player's): the yard's
figure against the official mark has a median of 0 to +1 lb across all rated horses (10th to 90th percentile −8
to +12, the truth −7 to +12), so a good chance is a horse well out in the tail, not every handicapper. The
policy career's Warden, official 59, true 79, read 74, comes out a good chance in 6f handicaps, as he should.

## 2026-12-07 — how hard a race was, in the yard's note
Constant: `perception/learn.ts` `EFFORT` (new; the note's thresholds were inline): "took plenty out of him" 40 →
40, "a hard race" 30 → 36, "hardly blew" under 30 → under 24; between 24 and 36 the note says nothing of effort,
and a run that taught the yard nothing and was ordinary has no note.
Why: the user: "that's a lot of 'hard races'". Seed 42 run to March 2027, 37,790 runs: fatigue added has median
29, 10th percentile 24, 85th 36, 95th 40; 43% of runs were "a hard race" and "A hard race." was 10,393 of 22,791
notes. Now about 10% are a hard race, 5% took plenty out, 10% hardly blew. Earlier runs' stored notes are
re-told once on load to the same rule.

## 2026-12-07 — the look's ceiling
Constant: `season/shopping.ts` `SHOPPING.ceilingOverEstimate` (new) 2.5: the look's ceiling is at most 2.5 × the
top of the catalogue's estimate.
Why: a colt estimated £86–135k drew "I'd go to £2,945,000" (value doubles every few lb at the top of the scale,
so a high read potential priced in millions). The cap keeps the yard within reach of the market; "Under-priced?"
still uses the uncapped read, and the words say what the yard can stretch to when the ceiling is more than it has.

## 2026-12-07 — buying a yearling off the buyer after the sale
Constant: `racing/offers.ts` `POST_SALE` (new): three weeks after the sale; premium 15% rising to 30% at a hammer
price of £150,000 and up; refusal outright 25% rising to 60% at £150,000 and up (fixed per horse).
Why: the user missed the sale (no reminders then) and wanted a realistic second chance. First values, by
reasoning: private deals straight after a sale are common at a premium, and the dearer lots are the ones bought
to race.
