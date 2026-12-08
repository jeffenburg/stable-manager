import { Ionicons } from "@expo/vector-icons";
import {
  buildUp,
  confidenceDots,
  describeGoing,
  describeTrip,
  earningsBySeason,
  formatDistance,
  formatOdds,
  formFor,
  type Horse,
  horseEarnings,
  MONEY,
  makeUp,
  makeUpLine,
  type PerceivedAttributes,
  planOf,
  REASON_WORDS,
  REGIMES,
  type Run,
  readyDay,
  regimeOf,
  regimeToday,
  runPrize,
  type Stable,
  staffOpinion,
  VERDICT_WORDS,
  type World,
  yardEarnings,
  yardVoice,
} from "@stable/sim";
import { useRouter } from "expo-router";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { formatDayMonth, formatMoney, formatShortDate } from "../../lib/format";
import { markArrow, markChangeAfter } from "../../lib/marks";
import { quirkWords } from "../../lib/orders";
import { signOff } from "../../lib/people";
import { describeSurfaces, STYLE_LABEL } from "../../lib/perceived";
import { goingColour, goingShort } from "../../lib/racecard";
import { shortTrackName } from "../../lib/races";
import { placingWords } from "../../lib/tick-log";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  Label,
  lines,
  MakeUpBars,
  Pane,
  Pill,
  SectionHeader,
  StatBar,
  shadow,
  type,
} from "../../ui";

/** "2nd", "11th", "23rd". */
function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  const s = n % 10;
  return `${n}${s === 1 ? "st" : s === 2 ? "nd" : s === 3 ? "rd" : "th"}`;
}

import { verdictColour } from "../racing/AimRow";
import { patternWord } from "../racing/PatternBadge";
import { ConfidenceDots } from "./ConfidenceDots";
import { RegimeSheet } from "./RegimeSheet";
import { SellSheet } from "./SellSheet";

/**
 * PROFILE: the horse's make-up in a line and as bars (7 Dec 2026: strengths and weaknesses
 * against its own level and a typical horse; class is the OR), confidence, and trip / going /
 * surface / style in words. For our horses the estimate is the yard's; for everyone
 * else's it is the press estimate (DESIGN.md §5 "Public estimates").
 */
export function ProfileTab({
  attributes,
  style,
  press,
}: {
  attributes: PerceivedAttributes;
  style: Horse["running_style"];
  press: boolean;
}) {
  const p = attributes;
  const shape = makeUp(p);
  return (
    <>
      <BodyText size={type.body} weight={600} style={[shadow.text, styles.makeUpLine]}>
        {makeUpLine(p)}
      </BodyText>
      <MakeUpBars
        sections={[
          { title: "Running", items: shape.running },
          { title: "Make-up", items: shape.character },
        ]}
      />
      {press ? (
        <Caption style={styles.pressNote}>
          The press's estimate from the public record. The yard that trains the horse knows more.
        </Caption>
      ) : (
        <ConfidenceDots value={confidenceDots(p)} />
      )}
      <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.grid}>
        <Fact label="Trip" value={describeTrip(p)} />
        <Fact label="Going" value={describeGoing(p)} />
        <Fact label="Surface" value={describeSurfaces(p)} />
        <Fact label="Style" value={STYLE_LABEL[style]} />
        <Fact label="Quirks" value={quirkWords(p.quirks ?? [])} />
      </Pane>
    </>
  );
}

/** FORM: the public form lines, latest first, with the yard's note under our own runs. */
export function FormTab({ horse, world, ours }: { horse: Horse; world: World; ours: boolean }) {
  const router = useRouter();
  const runs = formFor(world, horse.id);
  const tracks = new Map(world.tracks.map((t) => [t.id, t]));
  const jurisdiction = world.jurisdictions[0];
  const goingWord = (run: Run) => {
    const terms =
      run.surface === "turf" ? jurisdiction?.going_terms.turf : jurisdiction?.going_terms.aw;
    return goingShort(terms?.[run.going - 1] ?? "Good");
  };
  // The seasons, latest first, each with its runs and its numbers (7 Dec 2026).
  const foaled = Number(horse.dob.slice(0, 4));
  const byYear = new Map(earningsBySeason(world, horse.id).map((e) => [e.year, e]));
  const seasons = [...new Set(runs.map((r) => Number(r.date.slice(0, 4))))]
    .sort((a, b) => b - a)
    .map((year) => ({
      year,
      list: runs.filter((r) => r.date.startsWith(`${year}-`)),
      ...(byYear.get(year) ?? { runs: 0, wins: 0, won: 0, net: 0 }),
    }));
  const best = runs.reduce<Run | null>(
    (b, r) => (b === null || r.position < b.position ? r : b),
    null,
  );
  return (
    <>
      {runs.length === 0 ? (
        <>
          <SectionHeader title="Results" right={<Caption>unraced</Caption>} />
          <Pane paddingVertical={4} paddingHorizontal={12}>
            <BodyText size={type.row} color={colors.textSoft} style={styles.noRuns}>
              No runs yet.
            </BodyText>
          </Pane>
        </>
      ) : null}
      {/* One season at a time, latest first (7 Dec 2026): its own header and panel. */}
      {seasons.map((season) => (
        <Fragment key={season.year}>
          <SectionHeader
            title={`${season.year} · ${season.year - foaled}yo`}
            right={<Caption>{seasonWords(season)}</Caption>}
          />
          <Pane paddingVertical={4} paddingHorizontal={12}>
            {season.list.map((run, i) => (
              <Pressable
                key={run.id}
                accessibilityRole="button"
                accessibilityLabel={`${placingWords(run.position, run.runners)} on ${formatDayMonth(run.date)}, open the race`}
                onPress={() =>
                  router.push({
                    pathname: "/race/live/[id]",
                    params: { id: run.race_id, mode: "result" },
                  })
                }
                android_ripple={{ color: "rgba(255,255,255,0.08)" }}
                style={({ pressed }) => [
                  styles.formRow,
                  i < season.list.length - 1 && styles.formDivider,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.placing, run.position === 1 && styles.placingWon]}>
                  <DisplayText
                    size={type.numberMd}
                    weight={800}
                    color={run.position === 1 ? colors.onAccent : colors.text}
                  >
                    {String(run.position)}
                  </DisplayText>
                </View>
                <View style={styles.flex}>
                  <BodyText size={type.row} weight={600} numberOfLines={1}>
                    {formatDayMonth(run.date)} ·{" "}
                    {shortTrackName(tracks.get(run.track_id)?.name ?? "")}{" "}
                    {formatDistance(run.distance_f)} ·{" "}
                    <BodyText
                      size={type.row}
                      weight={600}
                      color={goingColour(run.going, run.surface === "turf" ? "turf" : "aw")}
                    >
                      {goingWord(run)}
                    </BodyText>{" "}
                    · {patternWord(run.pattern_level) ?? `Cl ${run.class}`}
                  </BodyText>
                  <Caption numberOfLines={2}>
                    {placingWords(run.position, run.runners)}
                    {run.position > 1 ? `, ${run.lengths_behind.toFixed(1)}L` : ""}
                    {run.sp ? ` · ${formatOdds(run.sp)}` : ""} · {run.phrase}
                  </Caption>
                  {ours && run.staff_note ? (
                    <Caption color={colors.textSoft} style={styles.note}>
                      {run.staff_note}
                    </Caption>
                  ) : null}
                  {run.stewards_flag ? (
                    <Caption color={colors.bad} style={styles.note}>
                      Running noted by the stewards
                    </Caption>
                  ) : null}
                  {runPrize(world, run) > 0 ? (
                    <Caption color={colors.good} style={styles.prize}>
                      {formatMoney(runPrize(world, run))}
                    </Caption>
                  ) : run.moment && run.moment.blow >= 3 ? (
                    <Caption color={colors.bad} style={styles.prize}>
                      Fancied and beaten
                    </Caption>
                  ) : null}
                </View>
                <MarkMove horse={horse} raceId={run.race_id} />
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.faint}
                  style={styles.chevron}
                />
              </Pressable>
            ))}
          </Pane>
        </Fragment>
      ))}
      {/* Only once it has run (6 Dec 2026): for an unraced horse it was three dashes. In the
          header's big-number strip, the best placing with its class beside it. */}
      {runs.length > 0 ? (
        <HeadlineStrip
          items={[
            best
              ? {
                  value: best.position === 1 ? "Won" : ordinal(best.position),
                  note: patternWord(best.pattern_level) ?? `Cl ${best.class}`,
                  noteColor: colors.muted,
                  label: "Best",
                  color: best.position === 1 ? colors.accent : undefined,
                }
              : { value: "—", label: "Best" },
            { value: String(runs.length), label: "Runs" },
            { value: runs[0] ? formatDayMonth(runs[0].date) : "—", label: "Last" },
          ]}
        />
      ) : null}
    </>
  );
}

/** "4 runs · 1 won · £39,000": a season's numbers in the header's right-hand slot. */
function seasonWords(e: { runs: number; wins: number; won: number }): string {
  const runs = `${e.runs} ${e.runs === 1 ? "run" : "runs"}`;
  const wins = e.wins > 0 ? ` · ${e.wins} won` : "";
  const money = e.won > 0 ? ` · ${formatMoney(e.won)}` : "";
  return `${runs}${wins}${money}`;
}

/** TRAINING: the four dynamic states with their day-on-day trend, the regime, and the sheet to change it. */
export function TrainingTab({ horse, world }: { horse: Horse; world: World }) {
  const router = useRouter();
  const s = horse.state;
  const setRegime = useWorldStore((st) => st.setRegime);
  const setPlanMode = useWorldStore((st) => st.setPlanMode);
  const [sheet, setSheet] = useState(false);
  // A yearling is being broken in: no regime, no work, until its day (DESIGN.md §11).
  if (horse.status === "yearling") {
    const word = horse.sex === "filly" ? "she" : "he";
    return (
      <>
        <SectionHeader title="Breaking in" />
        <Pane padding={14} contentStyle={styles.breaking}>
          <BodyText>
            {horse.stable_id
              ? `Long-reining and getting used to the tack, then a rider on ${word === "she" ? "her" : "his"} back. No training regime until ${word}'s broken in.`
              : "Still with the breeder."}
          </BodyText>
          {horse.stable_id ? (
            <Caption>
              Cantering with the string about {formatShortDate(readyDay(horse))}; then the work
              starts.
            </Caption>
          ) : null}
        </Pane>
      </>
    );
  }
  const plan = planOf(horse);
  const today = regimeToday(horse, world, world.current_date);
  const regime = today.regime;
  const spec = REGIMES[regime.kind];
  const underneath = regimeOf(horse);
  const build = buildUp(horse, world);
  const targetRace = build ? world.races.find((r) => r.id === build.race_id) : undefined;
  const targetTrack = targetRace
    ? world.tracks.find((t) => t.id === targetRace.track_id)?.name
    : undefined;
  const whose =
    today.reason === "manual"
      ? "Your choice"
      : plan.mode === "assistant"
        ? `The assistant · ${REASON_WORDS[today.reason]}`
        : `Easy days · ${REASON_WORDS[today.reason]}, then back to ${REGIMES[underneath.kind].label.toLowerCase()}`;
  const trend = (key: "fitness" | "fatigue" | "freshness" | "condition") => {
    const before = s.yesterday?.[key];
    return before === undefined ? 0 : Math.round(s[key] - before);
  };
  const lastReport = [...world.messages]
    .filter((m) => m.kind === "work_report" && m.horse_id === horse.id)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const injured = horse.status === "injured";
  return (
    <>
      <SectionHeader title="Overall" />
      <Pane padding={14} contentStyle={styles.bars}>
        <View style={styles.barCell}>
          <StatBar label="Fitness" delta={trend("fitness")} value={Math.round(s.fitness)} />
        </View>
        <View style={styles.barCell}>
          <StatBar
            label="Fatigue"
            delta={trend("fatigue")}
            lowerIsBetter
            value={Math.round(s.fatigue)}
            color={s.fatigue >= 70 ? colors.bad : s.fatigue >= 40 ? colors.warn : colors.good}
          />
        </View>
        <View style={styles.barCell}>
          <StatBar
            label="Freshness"
            delta={trend("freshness")}
            value={Math.round(s.freshness)}
            color={s.freshness < 40 ? colors.warn : colors.good}
          />
        </View>
        <View style={styles.barCell}>
          <StatBar
            label="Wellbeing"
            delta={trend("condition")}
            value={Math.round(s.condition)}
            color={s.condition < 60 ? colors.warn : colors.good}
          />
        </View>
      </Pane>
      <SectionHeader
        title="Regime"
        right={
          <Caption>{plan.mode === "assistant" ? "with the assistant" : "in your hands"}</Caption>
        }
      />
      <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.regime}>
        <Caption>{whose}</Caption>
        <View style={styles.regimeHead}>
          <DisplayText
            size={type.headline}
            weight={800}
            uppercase
            numberOfLines={1}
            style={styles.flex}
          >
            {spec.label}
          </DisplayText>
          {regime.gallop ? <Pill label={`${regime.gallop} gallop`} variant="glass" /> : null}
        </View>
        <BodyText size={type.row} color={colors.textSoft}>
          {spec.effect}
        </BodyText>
        <View style={styles.regimeFacts}>
          <Fact label="Ceiling" value={String(spec.ceiling)} style={styles.regimeFact} />
          <Fact
            label="Per week"
            value={`+${spec.upPerWeek} / −${spec.downPerWeek}`}
            style={styles.regimeFact}
          />
          <Fact label="Wear" value={wearWords(spec.injuryMult)} style={styles.regimeFact} />
        </View>
        {injured ? (
          <View style={styles.injuryRow}>
            <Pill label="Injured" color={colors.bad} />
            <BodyText size={type.row} color={colors.bad}>
              {horse.state.injuries[0]?.name ?? horse.state.injuries[0]?.type ?? "injury"} ·{" "}
              {horse.state.injuries[0]?.days_out ?? 0} days to go
            </BodyText>
          </View>
        ) : null}
        <View style={styles.regimeButtons}>
          <Button label="Change regime" height={44} flex onPress={() => setSheet(true)} />
          {plan.mode === "manual" ? (
            <Button
              label="Hand to the assistant"
              variant="secondary"
              height={44}
              flex
              onPress={() => {
                setPlanMode(horse.id, "assistant");
                showToast("With the assistant", horse.name);
              }}
            />
          ) : null}
        </View>
      </Pane>
      {build && targetRace ? (
        <>
          <SectionHeader title="Build-up" />
          {/* A summary (5 Dec 2026): the race in the pane, the verdict plainly, one line of why. */}
          <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.build}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open the card for ${targetRace.name}`}
              onPress={() => router.push({ pathname: "/race/[id]", params: { id: targetRace.id } })}
              style={styles.buildRace}
            >
              <View style={styles.flexText}>
                <BodyText weight={700} numberOfLines={1}>
                  {targetRace.name}
                </BodyText>
                <Caption>
                  {targetTrack ? `${shortTrackName(targetTrack)} · ` : ""}
                  {formatShortDate(build.race_date)} · {build.days_to_go}{" "}
                  {build.days_to_go === 1 ? "day" : "days"} to go
                </Caption>
              </View>
              <Caption color={colors.accent}>Card ›</Caption>
            </Pressable>
            <DisplayText
              size={type.numberMd}
              weight={800}
              uppercase
              color={verdictColour(build.verdict)}
            >
              {VERDICT_WORDS[build.verdict]}
            </DisplayText>
            <BodyText size={type.row} color={colors.textSoft}>
              {buildSummary(build)}
            </BodyText>
          </Pane>
        </>
      ) : (
        <>
          <SectionHeader title="Build-up" right={<Caption>no target</Caption>} />
          <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.build}>
            <BodyText size={type.row} color={colors.textSoft}>
              Aim at a race and the plan to it shows here.
            </BodyText>
            <Button
              label="Find a race to aim at"
              variant="secondary"
              height={44}
              onPress={() => router.push({ pathname: "/races", params: { horse: horse.id } })}
            />
          </Pane>
        </>
      )}
      <SectionHeader
        title="Work reports"
        right={lastReport ? <Caption>{formatDayMonth(lastReport.date)}</Caption> : undefined}
      />
      {lastReport ? (
        <Quote
          text={lastReport.body.split(" — ")[0] ?? lastReport.body}
          who={`${lastReport.body.split(" — ")[1] ?? "The work rider"}, after the gallop on ${formatDayMonth(lastReport.date)}`}
        />
      ) : (
        <Pane paddingVertical={12} paddingHorizontal={14}>
          <BodyText size={type.row} color={colors.textSoft}>
            None yet: the work rider writes after each gallop morning.
          </BodyText>
        </Pane>
      )}
      <RegimeSheet
        visible={sheet}
        horseName={horse.name}
        current={regime}
        injured={injured}
        onChange={(r) => {
          setRegime(horse.id, r);
          showToast(
            `Regime · ${REGIMES[r.kind].label}`,
            plan.mode === "assistant" ? `${horse.name} · now in your hands` : horse.name,
          );
        }}
        onClose={() => setSheet(false)}
      />
    </>
  );
}

/** STAFF: the latest debrief, then the assistant trainer's and head lad's opinions, from perceived attributes only. */
export function StaffTab({ horse, world, stable }: { horse: Horse; world: World; stable: Stable }) {
  const opinion = staffOpinion(horse.perceived_attributes, horse.sex, horse.id);
  const debrief = [...world.messages]
    .filter((m) => m.kind === "race_debrief" && m.horse_id === horse.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
  const staff = world.people.filter((p) => p.role === "staff" && p.stable_id === stable.id);
  const assistant = staff.find(
    (p) => p.role === "staff" && p.attributes.staff_role === "assistant_trainer",
  );
  const headLad = staff.find((p) => p.role === "staff" && p.attributes.staff_role === "head_lad");
  // Whoever speaks for the yard signs the debrief: the assistant, else the head lad.
  const voice = yardVoice(world);
  const name = (person: { first_name: string; last_name: string } | undefined, fallback: string) =>
    person ? `${person.first_name} ${person.last_name}` : fallback;
  return (
    <>
      {debrief ? (
        <Quote
          text={debrief.body.split("\n\n")[0] ?? debrief.body}
          who={`${voice ? signOff(voice) : "The yard"}, after the race on ${formatDayMonth(debrief.date)}`}
          accent
        />
      ) : null}
      {assistant ? (
        <>
          <Quote text={opinion.assistant} who={signOff(assistant)} accent />
          <Quote text={opinion.headLad} who={`${name(headLad, "Head lad")}, head lad`} />
        </>
      ) : (
        // No assistant trainer: the head lad stands in, both reads in one voice (5 Dec 2026).
        <Quote
          text={`${opinion.assistant} ${opinion.headLad}`}
          who={headLad ? `${name(headLad, "Head lad")}, head lad` : "The yard"}
          accent
        />
      )}
    </>
  );
}

/** PRESS: what the paper says about someone else's horse, and who trains it. */
export function PressTab({
  horse,
  world,
  press,
}: {
  horse: Horse;
  world: World;
  press: PerceivedAttributes;
}) {
  const opinion = staffOpinion(press, horse.sex, horse.id);
  const stable = world.stables.find((s) => s.id === horse.stable_id);
  const trainer = world.people.find((p) => p.id === stable?.trainer_person);
  return (
    <>
      <Quote text={opinion.assistant} who="The form book" />
      <Pane paddingVertical={6} paddingHorizontal={14}>
        <KeyValue
          label="Trained by"
          value={trainer ? `${trainer.first_name} ${trainer.last_name}` : "—"}
          divider
        />
        <KeyValue label="Stable" value={stable?.name ?? "—"} />
      </Pane>
    </>
  );
}

/** FINANCE: fees, prize money (gross, and what reached the yard) and value for this horse. */
export function FinanceTab({
  horse,
  stable,
  world,
}: {
  horse: Horse;
  stable: Stable;
  world: World;
}) {
  const won = horseEarnings(world, horse.id);
  const toYard = yardEarnings(world, horse.id);
  const foaled = Number(horse.dob.slice(0, 4));
  const seasons = earningsBySeason(world, horse.id);
  const own = horse.owner_id === stable.trainer_person;
  const [selling, setSelling] = useState(false);
  const listForSale = useWorldStore((s) => s.listForSale);
  const withdrawListing = useWorldStore((s) => s.withdrawListing);
  return (
    <>
      <Pane paddingVertical={6} paddingHorizontal={14}>
        {own ? (
          <KeyValue
            label="Keep"
            value={`${formatMoney(MONEY.feedPerHorsePerDay * 30 + MONEY.routinePerHorsePerMonth)} / month`}
            divider
          />
        ) : (
          <>
            <KeyValue
              label="Training fee"
              value={`${formatMoney(stable.fee_per_day)} / day`}
              divider
            />
            <KeyValue label="Owner balance" value="Paid to date" tone={colors.good} divider />
          </>
        )}
        <KeyValue label="Market value" value={formatMoney(horse.value)} />
      </Pane>
      {/* Prize money season by season, with the total (7 Dec 2026). */}
      <SectionHeader title="Prize money" />
      <Pane paddingVertical={6} paddingHorizontal={14}>
        <View style={[styles.moneyRow, styles.formDivider]}>
          <Label style={styles.moneySeason}>Season</Label>
          <Label style={styles.moneyRuns} align="right">
            Runs
          </Label>
          <Label style={styles.moneyCell} align="right">
            Won
          </Label>
          <Label style={styles.moneyCell} align="right">
            {own ? "Net" : "Yard's"}
          </Label>
        </View>
        {seasons.length === 0 ? (
          <BodyText size={type.row} color={colors.textSoft} style={styles.noRuns}>
            Unraced.
          </BodyText>
        ) : null}
        {seasons.map((e) => (
          <View key={e.year} style={[styles.moneyRow, styles.formDivider]}>
            <BodyText size={type.row} style={styles.moneySeason}>
              {e.year} · {e.year - foaled}yo
            </BodyText>
            <BodyText
              size={type.row}
              color={colors.textSoft}
              style={styles.moneyRuns}
              align="right"
            >
              {e.wins > 0 ? `${e.runs} · ${e.wins}W` : String(e.runs)}
            </BodyText>
            <BodyText
              size={type.row}
              weight={600}
              color={e.won > 0 ? colors.good : colors.textSoft}
              style={styles.moneyCell}
              align="right"
            >
              {formatMoney(e.won)}
            </BodyText>
            <BodyText size={type.row} style={styles.moneyCell} align="right">
              {formatMoney(e.net)}
            </BodyText>
          </View>
        ))}
        <View style={styles.moneyRow}>
          <BodyText size={type.row} weight={700} style={styles.moneySeason}>
            Total
          </BodyText>
          <BodyText size={type.row} weight={700} style={styles.moneyRuns} align="right">
            {seasons.reduce((n, e) => n + e.runs, 0)}
          </BodyText>
          <BodyText
            size={type.row}
            weight={700}
            color={won > 0 ? colors.good : undefined}
            style={styles.moneyCell}
            align="right"
          >
            {formatMoney(won)}
          </BodyText>
          <BodyText size={type.row} weight={700} style={styles.moneyCell} align="right">
            {formatMoney(toYard)}
          </BodyText>
        </View>
      </Pane>
      {/* Selling one of ours (DESIGN.md §12; 5 Dec 2026). */}
      {!own ? (
        <Caption>The owner's horse: theirs to sell, not ours.</Caption>
      ) : horse.status === "for_sale" ? (
        <Pane
          paddingVertical={10}
          paddingHorizontal={14}
          leftBorder={colors.accent}
          contentStyle={styles.sellPane}
        >
          <BodyText weight={700}>
            Listed for sale · reserve {formatMoney(horse.state.reserve ?? horse.value)}
          </BodyText>
          <Caption>
            Since {horse.state.listed_at ? formatShortDate(horse.state.listed_at) : "today"}. The
            first bid at or above the reserve buys{" "}
            {horse.sex === "filly" || horse.sex === "mare" ? "her" : "him"}.
          </Caption>
          <Button
            label="Take it off the market"
            variant="secondary"
            height={40}
            onPress={() => {
              withdrawListing(horse.id);
              showToast("Off the market", horse.name);
            }}
          />
        </Pane>
      ) : horse.status === "retired" ? null : (
        <Button
          label="List for sale"
          variant="secondary"
          height={44}
          onPress={() => setSelling(true)}
        />
      )}
      {own ? (
        <SellSheet
          horse={horse}
          visible={selling}
          onList={(reserve) => {
            const r = listForSale(horse.id, reserve);
            if (r.ok)
              showToast("Listed for sale", `${horse.name} · reserve ${formatMoney(reserve)}`);
            else showToast("Can't list", r.reason);
          }}
          onClose={() => setSelling(false)}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------

/** What the handicapper did on the back of a run: the new mark over its move, or nothing. */
function MarkMove({ horse, raceId }: { horse: Horse; raceId: string }) {
  const change = markChangeAfter(horse, raceId);
  if (!change) return null;
  const arrow = markArrow(change);
  const tone =
    change.from === null ? colors.accent : change.to > change.from ? colors.warn : colors.good;
  return (
    <View style={styles.markMove}>
      <DisplayText size={type.numberMd} weight={800} color={colors.text} align="right">
        {String(change.to)}
      </DisplayText>
      <Caption color={tone} align="right">
        {arrow || "new"}
      </Caption>
    </View>
  );
}

function Fact({ label, value, style }: { label: string; value: string; style?: ViewStyle }) {
  return (
    <View style={[styles.fact, style]}>
      <Label>{label}</Label>
      <DisplayText size={19} weight={700}>
        {value}
      </DisplayText>
    </View>
  );
}

function KeyValue({
  label,
  value,
  tone,
  small = false,
  divider = false,
}: {
  label: string;
  value: string;
  tone?: string;
  small?: boolean;
  divider?: boolean;
}) {
  return (
    <View style={[styles.kv, divider && styles.kvDivider]}>
      <BodyText size={type.row} color={colors.label}>
        {label}
      </BodyText>
      {small ? (
        <BodyText size={12} color={colors.textSoft}>
          {value}
        </BodyText>
      ) : (
        <DisplayText size={19} weight={700} color={tone}>
          {value}
        </DisplayText>
      )}
    </View>
  );
}

/** The regime's injury multiplier in words; never the horse's own hidden soundness. */
function wearWords(mult: number): string {
  if (mult <= 0.3) return "very little";
  if (mult < 1) return "little";
  if (mult <= 1) return "normal";
  if (mult <= 1.6) return "some";
  return "hard";
}

/** The build-up in one sentence: where fitness is, where it will be, what the race wants. */
function buildSummary(b: {
  verdict: string;
  fitness_now: number;
  fitness_on_day: number;
  target_fitness: number;
}): string {
  const line = `Fitness ${b.fitness_now} now, about ${b.fitness_on_day} by the day; ${b.target_fitness} wanted`;
  if (b.verdict === "short") return `${line}. Not fit in time on this plan.`;
  if (b.verdict === "tight") return `${line}. Only just, if nothing goes wrong.`;
  return `${line}. Ready on the day.`;
}

function Quote({ text, who, accent = false }: { text: string; who: string; accent?: boolean }) {
  return (
    <Pane padding={14} leftBorder={accent ? colors.accent : undefined}>
      <BodyText italic>"{text}"</BodyText>
      <Caption style={{ marginTop: 4 }}>{who}</Caption>
    </Pane>
  );
}

const styles = StyleSheet.create({
  moneyRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, gap: 8 },
  moneySeason: { flex: 1 },
  moneyRuns: { width: 56 },
  moneyCell: { width: 86 },
  makeUpLine: { paddingHorizontal: 2 },
  sellPane: { gap: 6 },
  breaking: { gap: 8 },
  noRuns: { paddingVertical: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 8, columnGap: 22 },
  fact: { width: "45%", gap: 1 },
  spread: { flexDirection: "row", justifyContent: "space-between" },
  bars: { flexDirection: "row", flexWrap: "wrap", rowGap: 12, columnGap: 18 },
  regime: { gap: 10 },
  regimeHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  regimeTitle: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  regimeFacts: { flexDirection: "row", gap: 8 },
  regimeButtons: { flexDirection: "row", gap: 8 },
  build: { gap: 8 },
  buildRace: { flexDirection: "row", alignItems: "center", gap: 10 },
  flexText: { flex: 1, minWidth: 0, gap: 1 },
  weeks: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  week: { alignItems: "center", gap: 4, minWidth: 40 },
  regimeFact: { width: "auto", flex: 1, minWidth: 0 },
  injuryRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  barCell: { width: "45%" },
  pressNote: { paddingHorizontal: 4 },
  formRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 9 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  chevron: { marginTop: 4 },
  formDivider: { borderBottomWidth: 1, borderBottomColor: lines.row },
  placing: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  placingWon: { backgroundColor: colors.accent },
  note: { marginTop: 3, fontStyle: "italic" },
  prize: { marginTop: 2 },
  flex: { flex: 1, minWidth: 0 },
  markMove: { alignItems: "flex-end", minWidth: 30, marginTop: 2 },
  kv: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  kvDivider: { borderBottomWidth: 1, borderBottomColor: lines.row },
});
