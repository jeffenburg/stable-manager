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
