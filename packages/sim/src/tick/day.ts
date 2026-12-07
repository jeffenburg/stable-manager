import { bankMonth } from "../money/bank";
import {
  emptyFlow,
  isFirstOfMonth,
  type MoneyEvent,
  type MoneyFlow,
  monthEnd,
  playerBalance,
  playerDayMoney,
} from "../money/money";
import { settleArrears } from "../money/owners";
import { abandonFixtures } from "../racing/abandon";
import { answerBookings, officeBookings } from "../racing/booking";
import { closeEntries, type DayEvent, declareRunners } from "../racing/entries";
import { followedDeclared } from "../racing/following";
import { handicapperDay } from "../racing/handicapper";
import { hasPlayerRunner } from "../racing/instructions";
import { followedJockeyNews } from "../racing/jockey-news";
import { jockeysNewYear, jockeyWeek } from "../racing/jockeys";
import { isMarketDay, marketWeek } from "../racing/market";
import { moraleWeek } from "../racing/morale";
import { answerOffers } from "../racing/offers";
import { reputationWeek } from "../racing/reputation";
import { runRace } from "../racing/results";
import { retainedBookings, retainerMonth, retainersYearEnd } from "../racing/retainers";
import { playerSales } from "../racing/selling";
import { rebookUnavailable } from "../racing/suspensions";
import { createRng } from "../rng";
import type { IsoDate, World } from "../schema";
import { cropDay } from "../season/crop";
import { octoberDay } from "../season/october";
import { injuryRetirements, retirementPass } from "../season/retire";
import { seasonReviewDay, yearEndNote } from "../season/review";
import { archiveIfDue, rollIfDue } from "../season/roll";
import { backFromTheWinter, paddockWeek, winterPlans } from "../season/winter";
import { yearAhead } from "../season/year-ahead";
import { contractsDay, poachMonth, restingMorale } from "../staff/contracts";
import { vacancyDay } from "../staff/hiring";
import { addDays } from "../time/date";
import { raceAftermath } from "../training/aftermath";
import { chancesWeek } from "../training/chances-note";
import {
  developWorld,
  growthBands,
  isDevelopmentDay,
  newYearAgeing,
} from "../training/development";
import { applyTraining, regimeFor, regimeIndex } from "../training/regimes";
import { springReports } from "../training/spring";
import { targetsDay } from "../training/target";

/**
 * The day tick (DESIGN.md §3 "The daily loop"), as far as it goes in Session 5:
 * advance the date by one day, close the entries that close today (or that
 * closed before the save began and have not been processed), declare the races
 * whose declarations close today, apply every horse's training regime, then run every
 * race on today's card in off-time order and write the results back, except the ones
 * with a runner of the player's, which wait for the pre-race screen (DESIGN.md §4). Training, money beyond entry fees and the
 * handicapper come with Phase 2.
 *
 * Deterministic: everything draws from `${seed}/day:${date}`.
 */
export interface DayTick {
  world: World;
  date: IsoDate;
  events: DayEvent[];
  /** Money that crossed the world's edge today, for the conservation check (DESIGN.md §17). */
  flow: MoneyFlow;
}

export function tickDay(world: World): DayTick {
  const date = addDays(world.current_date, 1);
  const rng = createRng(`${world.seed}/day:${date}`);
  // Snapshot the dynamic states first, so the day's changes read against this morning.
  let w: World = {
    ...world,
    current_date: date,
    horses: world.horses.map((h) => ({
      ...h,
      state: {
        ...h.state,
        yesterday: {
          fitness: h.state.fitness,
          fatigue: h.state.fatigue,
          freshness: h.state.freshness,
          condition: h.state.condition,
        },
      },
    })),
  };
  const events: DayEvent[] = [];
  const flow = emptyFlow();
  // The racing year (DESIGN.md §4): next year's calendar on 1 October, the archive on 1 January.
  w = archiveIfDue(rollIfDue(w, date), date);
  // The new crop (DESIGN.md §11): made on 1 September, sent on 1 November, broken in by spring.
  w = cropDay(w, date);
  // The October sale: the catalogue on 15 September, the room's lots on their days.
  w = octoberDay(w, date);
  // Jockeys (DESIGN.md §7 "Booking a jockey"): last night's answers, and the office books a rider
  // for any of ours still without one as declarations close.
  w = officeBookings(
    retainedBookings(answerBookings(rebookUnavailable(w, date), date), date),
    date,
  );
  // Retainers: a twelfth of each fee and the agent's tip on the 1st; the season's end on 31 Dec.
  w = retainersYearEnd(retainerMonth(w, date, flow), date);

  // Races are in id order, which is calendar order. Looked up by id in a map rebuilt only when
  // the races change (7 Dec 2026: a `find` per race was quadratic, and slow once next year's
  // calendar doubles the list on 1 October).
  let racesSeen: World["races"] | null = null;
  let racesById = new Map<string, World["races"][number]>();
  const raceNow = (id: string) => {
    if (racesSeen !== w.races) {
      racesSeen = w.races;
      racesById = new Map(w.races.map((r) => [r.id, r]));
    }
    return racesById.get(id);
  };
  for (const race of world.races) {
    let current = raceNow(race.id) ?? race;
    if (
      (current.status === "scheduled" || current.status === "entries_open") &&
      current.entries_close_at <= date
    ) {
      const closed = closeEntries(w, race.id, rng.fork(`close:${race.id}`), date, flow);
      w = closed.world;
      if (closed.event) events.push(closed.event);
      current = raceNow(race.id) ?? current;
    }
    if (current.status === "entries_closed" && current.decs_close_at <= date) {
      const declared = declareRunners(w, race.id, rng.fork(`declare:${race.id}`), date);
      w = declared.world;
      if (declared.event) events.push(declared.event);
      // A horse the player follows is in the field: a line from the office (DESIGN.md §12).
      if (declared.event) w = followedDeclared(w, race.id, date);
    }
  }
  // The morning inspection (DESIGN.md §4): a waterlogged or frozen turf meeting is lost,
  // its races abandoned and every entry fee refunded.
  const inspected = abandonFixtures(w, date, flow);
  w = inspected.world;
  events.push(...inspected.events);
  // The owners answer yesterday's offers (DESIGN.md §12 "Offers").
  w = answerOffers(w, date, flow);
  // Our horses up for sale: maybe a buyer today (DESIGN.md §12 "Selling one of ours").
  w = playerSales(w, date, flow);
  // Tuesday: the handicapper reassesses everything that has run since last week
  // (DESIGN.md §7), before today's racing so a Tuesday run waits for next week.
  // Targets (DESIGN.md §6 "Aim at"): drop those gone by or missed, remind before entries close.
  const targets = targetsDay(w, date);
  w = targets.world;
  if (targets.event.reminded > 0 || targets.event.dropped > 0) events.push(targets.event);
  const assessed = handicapperDay(w, date);
  w = assessed.world;
  if (assessed.event) events.push(assessed.event);

  // Every race due to run in this tick: today's card, plus anything left over from
  // earlier days (the save's first day, or a race of the player's left unstarted).
  const fixtureDate = new Map(w.fixtures.map((f) => [f.id, f.date]));
  const due = w.races
    .filter((r) => r.status === "declared" && (fixtureDate.get(r.fixture_id) ?? "") <= date)
    .sort(
      (a, b) =>
        (fixtureDate.get(a.fixture_id) ?? "").localeCompare(fixtureDate.get(b.fixture_id) ?? "") ||
        a.off_time.localeCompare(b.off_time) ||
        a.id.localeCompare(b.id),
    );
  const dueIds = new Set(due.map((r) => r.id));
  const racing = new Set(
    w.entries
      .filter((e) => e.declared && e.withdrawn_reason === null && dueIds.has(e.race_id))
      .map((e) => e.horse_id),
  );

  // Leftovers first: they belong to a day already lived, before today's training.
  const runDue = (race: (typeof due)[number]) => {
    const run = runRace(w, race, date, flow);
    if (!run) return;
    w = run.world;
    events.push(run.event);
  };
  for (const race of due) {
    if (fixtureDate.get(race.fixture_id) !== date) runDue(race);
  }

  // 1 January: every horse is a year older (from its foaling date, nothing to do), and the
  // yard grows less sure of the ones past their peak (DESIGN.md §5 "Ageing").
  w = jockeysNewYear(newYearAgeing(w, date), date);

  // Training: every horse not racing in this tick does its regime's day.
  // Monday: a week of development for every horse, ours included (DESIGN.md §5), on the
  // regime each is on, before the day's training.
  if (isDevelopmentDay(date)) {
    const index = regimeIndex(w, date);
    const developed = developWorld(w, date, rng.fork("development"), (h) =>
      regimeFor(h, w, date, index),
    );
    // The yard's reads on growing horses loosen with the week's growth (7 Dec 2026).
    const rep = reputationWeek(growthBands(developed.world, date));
    w = jockeyWeek(
      moraleWeek(rep, (p) => restingMorale(rep, p)),
      date,
    );
    events.push(developed.event);
  }
  // Monday too: the AI market, horses that no longer suit a yard sold to one they do.
  if (isMarketDay(date)) {
    const market = marketWeek(w, date, rng.fork("market"), flow);
    w = market.world;
    events.push(market.event);
  }
  // February and March Mondays: the spring report on a three-year-old's first proper work (7 Dec 2026).
  w = springReports(w, date);
  const trained = applyTraining(w, date, rng.fork("training"), racing);
  w = trained.world;
  events.push(trained.event);
  // Two days after a run of ours: how the horse came out of it, and a next target (DESIGN.md §6).
  w = raceAftermath(w, date);
  // Retirements (DESIGN.md §11): the AI yards on a severe injury, and on 15 November the AI
  // yards' pass and the stand-in's advice about ours.
  w = retirementPass(injuryRetirements(w, date), date);
  // The turf season's review the day after its last meeting, and the year end note on
  // 31 December (DESIGN.md §14).
  w = winterPlans(yearEndNote(seasonReviewDay(w, date), date), date);
  // 1 February: any of the trainer's own still out with nothing in view (7 Dec 2026).
  w = backFromTheWinter(w, date);
  // Early January: the year ahead, its big meetings and a first race for each horse (7 Dec 2026).
  w = yearAhead(w, date);
  // Mondays: how the horses out in the paddock are doing (7 Dec 2026).
  w = paddockWeek(w, date);
  // Mondays: where an idle horse of ours could win, a nudge for two at most (7 Dec 2026).
  w = chancesWeek(w, date);

  // Staff (DESIGN.md §9, brief 6.8 part B): applicants writing in, the vacancy closing, a
  // bigger yard's deadline, our assistant's contract.
  w = contractsDay(vacancyDay(w, date), date);

  // Late owners whose grace period ends today settle up.
  w = settleArrears(w, date, flow);

  // The first of the month: owners pay, the yard pays (DESIGN.md §10).
  let monthLines: MoneyEvent["month_end"] = null;
  if (isFirstOfMonth(date)) {
    const closed = monthEnd(w, date, flow, rng.fork("owners"));
    w = closed.world;
    monthLines = closed.lines;
    // The statement, the count against the limit, and the end of the game at three.
    if (monthLines) {
      const bank = bankMonth(w, date, monthLines);
      if (bank) w = bank.world;
    }
    // A bigger yard may come for our assistant.
    w = poachMonth(w, date);
  }

  // Today's racing, except the races with a runner of the player's, which wait for the
  // pre-race screen.
  for (const race of due) {
    if (fixtureDate.get(race.fixture_id) !== date) continue;
    if (hasPlayerRunner(w, race.id)) {
      const ours = w.entries
        .filter((e) => e.race_id === race.id && e.declared && e.stable_id === w.player_stable_id)
        .map((e) => e.horse_id);
      events.push({ type: "race_pending", race_id: race.id, date, our_horse_ids: ours });
      continue;
    }
    runDue(race);
  }
  // Followed riders: a big win today, or declared on one of ours (DESIGN.md §9).
  w = followedJockeyNews(w, date);
  const day = playerDayMoney(w, date);
  if (monthLines || day.prize_in > 0 || day.race_costs > 0 || day.late_in > 0) {
    events.push({
      type: "money",
      date,
      month_end: monthLines,
      prize_in: day.prize_in,
      race_costs: day.race_costs,
      late_in: day.late_in,
      balance: playerBalance(w),
    });
  }
  return { world: w, date, events, flow };
}
