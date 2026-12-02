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
