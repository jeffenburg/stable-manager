# Session 5 kickoff prompt — race engine v0 and the live race screen

Before pasting: have `packages/content/COURSE-NOTES.md` to hand (it is already in
the repo) and your Android phone with Expo Go. This session is longer than the
others; it splits naturally after step 5 if you want two evenings.

Paste everything below the line into Claude Code with the repo open.

---

Read `CLAUDE.md`, `DESIGN.md` §4 (Tracks and course character), §7 (Entries and
declarations), §8 (Race engine), §17 (Balancing targets) and §20 (Reference
formulas), `packages/content/COURSE-NOTES.md`, and `docs/design/DESIGN-NOTES.md`
before starting. This is Session 5 of the setup checklist in DESIGN.md §18.
Sessions 2–4 are complete and pushed: the sim, content, database, deployed API,
harness and the Expo app with Yard, Horse profile and Race finder.

The goal of this session is a race you can watch on the phone: a deterministic
race engine in `@stable/sim`, a minimal entries-and-declarations path so a field
forms, a race card, and the live race screen from the mockup. Every race in the
world runs through the same engine, so speed is a requirement, not a nicety.

Work one step at a time. After each step run `pnpm check`, show me the result
(and for app steps, what to look at on the phone), and stop so I can review.
Commit each step with a conventional message. Do not `git push`.

1. **Course character fields.** Extend the `Course` schema with `stiffness`,
   `tightness`, `pace_bias`, `traffic_risk`, `ground_sensitivity` (scales per
   COURSE-NOTES.md) and `draw_bias[]` entries `{ distance_f: [min, max],
   favoured: 'low' | 'high' | 'pace_side', strength: 0–3, condition?: 'soft' }`.
   Apply the ratings from COURSE-NOTES.md to `tracks.json` for all twelve
   courses, keep the measurement placeholders, update the world snapshot, and
   add a content test that every course has all five ratings. Show the race
   detail's course note in the app using the new fields in words, not numbers.

2. **Race setup.** Define `RaceSetup` in `@stable/sim`: the race, the course
   (with character), going index, and runners each carrying horse id, true
   attributes, dynamic state, weight carried, draw, jockey attributes, running
   style, instructions and headgear. Define `RaceLog`: per-segment arrays of
   position (furlongs covered), lateral slot (for a 16-dot strip), energy
   remaining and an optional event tag per runner; plus the result (finishing
   order, distances in lengths, time, per-furlong sectionals) and one
   in-running phrase per runner. Keep the log compact: typed arrays or plain
   number arrays, no nested objects per segment. Zod schemas and a size test
   (a 16-runner 7f log under 8 KB serialised).

3. **The engine.** `simulateRace(setup, seed)` per DESIGN.md §8, pure and
   deterministic, using the PRNG's `fork` per runner and per phase so adding a
   draw anywhere does not shuffle everything:
   - Step 1 effective ability per runner from §20 (trip curve, going curve,
     surface, track handedness and `balance`, fitness, fatigue, weight, form
     cycle, a per-run day term scaled by `temperament`).
   - Step 2 segments of one furlong (half-furlongs in the last two): pace set
     by the front-runners' speed and jockeys' `pace_judgement`, faster when
     several want the lead; energy cost rising steeply above cruising speed
     and with `stiffness`, soft ground and a wide trip on turns (`tightness`);
     drafting discount in behind; draw and `gate` effects decaying over the
     first three furlongs using the course's `draw_bias` (`pace_side` biases
     toward whichever side the early leaders are on); traffic rolls for
     held-up horses in the last three furlongs weighted by field size,
     `traffic_risk` and jockey `tactics`.
   - Step 3 the finish from three furlongs out: available speed from
     remaining energy, `speed`, `acceleration`, `courage` when within a length
     of another horse; jockey `strength` and timing error.
   - `stiffness` is a function of going where COURSE-NOTES.md says so
     (Haydock).
   Produce the result, sectionals and a phrase per runner from a small template
   table ("made all", "held up, short of room 2f out, kept on", "weakened
   final furlong"). Tests: determinism; same seed, same log; a horse 20 lb
   better wins the vast majority of 1,000 runs; a 5f specialist does not win
   a 1m4f race against equal-ability stayers; a sanity test that distances
   sum sensibly and sectionals add up to the time.

4. **Harness: race and stats.** `pnpm harness race --seed 42 --race <id>`
   prints the card, then the log as a per-furlong running order, then the
   result and phrases. `pnpm harness stats --races 10000` builds fields from
   the generated world's horses (random realistic fields by class and
   distance), runs them, and prints against the §17 bands: favourite strike
   rate (favourite = highest effective ability, since there is no market
   yet), winners at 20/1-equivalent, mean winning distance by distance band,
   front-runner win share at 5f vs 1m4f, draw effect at Chester, and runtime.
   **Gate: 10,000 races in under 30 s on this machine and under 5 ms per
   16-runner race.** If it fails the gate, profile and tighten before going
   on; do not reduce segment resolution to pass. Record the first numbers in
   TUNING.md as the v0 baseline, with any band that is out marked as open.

5. **First tuning pass.** Adjust the §20 constants until favourite strike
   rate, winning distances and the front-runner shares sit inside their
   bands, changing one constant at a time and logging each change in
   TUNING.md with before and after numbers. Stop after the three headline
   bands are in; the rest is Phase 1 work. Commit.

   (A natural place to pause for the evening.)

6. **Entries and declarations, minimal.** In the sim: `enterHorse(world,
   horseId, raceId)` with eligibility, fees against the stable balance, and an
   `entries` list on the race; a `closeEntries` and `declare` pass that, on
   the day tick, fills each race to a realistic field from AI stables (each AI
   stable enters horses the race suits, using the finder's scoring on
   *perceived* attributes, capped by field size, ballot by rating when
   oversubscribed), draws stalls, allocates weights from marks and
   conditions, and books jockeys (claimers for weak yards, better jockeys for
   better horses; a `jockey` slot on each entry). Wire Continue so the day
   tick runs entries and declarations for the day (still no training, money
   beyond entry fees, or races for the AI; those are Phase 2). Tests for
   eligibility refusal, field size caps, weight allocation and ballot order.

7. **Race card screen.** From the race finder detail, once declared: the
   mockup's race card — headline strip, course note, runners as racecard rows
   (number, runner with jockey/age/last run, OR, weight, draw), our horse
   tinted, Tom's one-line view from `staffOpinion` plus the course note, and
   a "Go racing" button active only on race day. "Enter a horse" on the race
   detail now works for the player's eligible horses.

8. **Live race screen.** Run `simulateRace` on the device when the player
   taps Go racing (results for the player's races are the same whether run
   on device or server because the engine is deterministic; the server run
   comes with persistence later). Play the log back per the mockup: the
   position strip (16 dots across furlong markers, stands' side at top, our
   horse in the accent), the running order with lengths behind, commentary
   lines appearing newest-first and fading, 1× / 4× / skip, the trainer's
   one-liner, then the result with distances, sectionals and each runner's
   phrase. The result writes to the horses' form (public record), updates
   perceived attributes for our horses (a race is the best work morning), and
   adds fatigue. Use `react-native-reanimated` only if already present;
   otherwise plain state updates on a timer are fine.

9. **Run it 1,000 times.** On the race card, a dev-only control that runs the
   same race 1,000 times with different seeds on device (or over the harness
   if too slow on the phone) and shows win share per runner next to the card,
   so eyeballing a race and checking its distribution share a screen.

10. **Wrap up.** Update `CLAUDE.md` (engine invariants, log format, the speed
    gate, where entries run), `TUNING.md` (baseline and every change),
    `apps/mobile/README.md`; run `pnpm check`; tag `v0.0.2`; summarise what
    Phase 1 tuning and Phase 2 (training, money, AI racing) need next. Then
    stop. I will push.
