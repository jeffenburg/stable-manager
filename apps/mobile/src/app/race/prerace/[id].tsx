import { Ionicons } from "@expo/vector-icons";
import {
  courseCharacterWords,
  type Effort,
  formatWeight,
  type MoreInstructions,
  PLAIN_ORDERS,
  type RidePosition,
  type RunningInstruction,
  rideReading,
  silksFor,
  suggestOrders,
  type World,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../../../components/PlayerHeader";
import { MoreOrders } from "../../../components/racing/MoreOrders";
import { PatternMasthead } from "../../../components/racing/PatternMasthead";
import { WithdrawLink } from "../../../components/racing/WithdrawLink";
import { Silks } from "../../../components/Silks";
import { formatMoneyCompact, formatShortDate } from "../../../lib/format";
import { flatMark } from "../../../lib/horse";
import {
  defaultPosition,
  defaultTactic,
  EFFORTS,
  instructionReading,
  POSITIONS,
  TACTICS,
} from "../../../lib/instructions";
import { meetingWords } from "../../../lib/meetings";
import {
  goingShort,
  goingTerm,
  goingVerdict,
  type RacecardRow,
  raceContext,
  racecardRows,
  tripVerdict,
} from "../../../lib/racecard";
import { distanceLabel, prizeBreakdown, raceTitle, shortTrackName } from "../../../lib/races";
import { adviserName } from "../../../lib/sale";
import { useWorldStore } from "../../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  Label,
  lines,
  Pane,
  Pill,
  Screen,
  SectionHeader,
  shadow,
  space,
  type,
} from "../../../ui";

/**
 * The pre-race screen (DESIGN.md §14): the field, the declared going, the
 * course note, our runner's headline and jockey, the instruction blocks, and
 * Start race. Before race day it is the instructions editor; after the race
 * it hands over to the replay.
 */
export default function PreRaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  const setInstructions = useWorldStore((s) => s.setInstructions);
  const startRace = useWorldStore((s) => s.startRace);

  const data = useMemo(() => {
    if (!world || !id) return null;
    const ctx = raceContext(world, id);
    if (!ctx) return null;
    const rows = racecardRows(world, ctx.race, playerStableId);
    return { ctx, rows, ours: rows.filter((r) => r.ours) };
  }, [world, id, playerStableId]);

  if (!world || !data) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Race not found.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const { ctx, rows, ours } = data;
  const { race, fixture, track, course } = ctx;
  const raceDay = fixture.date <= world.current_date;
  const declared = race.status === "declared";
  const run = race.status === "run";
  const adviser = adviserName(world);
  const courseNote = `${describeCourse(course.handedness, course.straight_length_f)} ${courseCharacterWords(course, race.distance_f, ctx.going)}`;

  const go = (mode: "watch" | "result") => {
    const result = startRace(race.id);
    if (!result.ok) return;
    router.replace({ pathname: "/race/live/[id]", params: { id: race.id, mode } });
  };

  const winnerPrize =
    prizeBreakdown(race.prize_fund, ctx.jurisdiction.rules.prize_distribution)[0]?.amount ?? 0;
  const placesTo = ctx.jurisdiction.rules.prize_distribution.filter((x) => x > 0).length;
  const factsLine = `${distanceLabel(race)} · ${rows.length} runners · going ${goingShort(goingTerm(ctx))}${ctx.goingAnnounced ? " (declared)" : " (forecast)"}${!raceDay && declared ? ` · runs ${formatShortDate(fixture.date)}` : ""}`;
  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {run ? (
            <>
              <Button
                label="Result"
                variant="secondary"
                flex
                onPress={() =>
                  router.replace({
                    pathname: "/race/live/[id]",
                    params: { id: race.id, mode: "result" },
                  })
                }
              />
              <Button
                label="Replay"
                flex
                onPress={() =>
                  router.replace({
                    pathname: "/race/live/[id]",
                    params: { id: race.id, mode: "watch" },
                  })
                }
              />
            </>
          ) : declared && raceDay ? (
            <>
              <Button
                label="Skip to result"
                variant="secondary"
                flex
                onPress={() => go("result")}
              />
              <Button label="Start race" flex height={52} onPress={() => go("watch")} />
            </>
          ) : (
            <Button label="Done" variant="secondary" flex onPress={() => router.back()} />
          )}
        </View>
      }
    >
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleText}>
          {race.pattern_level === null ? (
            <>
              <DisplayText
                size={15}
                weight={700}
                uppercase
                tracking={0.06}
                color={colors.textSoft}
                style={shadow.text}
              >
                {formatShortDate(fixture.date)} · {race.off_time} · {shortTrackName(track.name)}
                {meetingWords(fixture) ? ` · ${meetingWords(fixture)}` : ""}
              </DisplayText>
              <DisplayText size={type.screenTitleLong} weight={800} uppercase style={shadow.text}>
                {raceTitle(race)}
              </DisplayText>
              <BodyText
                size={type.row}
                color={colors.textSoft}
                style={[shadow.text, styles.subtitle]}
              >
                {factsLine}
              </BodyText>
              <BodyText size={type.row} color={colors.good} style={[shadow.text, styles.subtitle]}>
                {formatMoneyCompact(winnerPrize)} to the winner ·{" "}
                {formatMoneyCompact(race.prize_fund)} fund
                {placesTo > 1 ? ` · places to ${ordinalWord(placesTo)}` : ""}
              </BodyText>
            </>
          ) : null}
        </View>
      </View>
      {race.pattern_level !== null ? (
        <PatternMasthead
          race={race}
          level={race.pattern_level}
          when={`${formatShortDate(fixture.date)} · ${race.off_time}`}
          where={meetingWords(fixture) ? `${track.name} · ${meetingWords(fixture)}` : track.name}
          line={`${factsLine}${placesTo > 1 ? ` · places to ${ordinalWord(placesTo)}` : ""}`}
          winnerPrize={winnerPrize}
        />
      ) : null}

      <SectionHeader title="The field" right={<Caption>{rows.length} runners</Caption>} />
      <Pane paddingVertical={10} paddingHorizontal={10}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.field}
        >
          {rows.map((row) => (
            <Disc key={row.entry.id} row={row} world={world} />
          ))}
        </ScrollView>
      </Pane>

      <Pane paddingVertical={9} paddingHorizontal={12} leftBorder={colors.good}>
        <BodyText size={12} color={colors.textSoft}>
          <DisplayText size={13} weight={700} uppercase tracking={0.05}>
            Course{" "}
          </DisplayText>
          {courseNote}
        </BodyText>
      </Pane>

      {ours.map((row) => {
        const tactic = row.entry.instructions ?? defaultTactic(row.horse.running_style);
        const effort = row.entry.effort;
        const position = row.entry.position ?? defaultPosition(row.draw, rows.length);
        const going = goingVerdict(row.horse, ctx.going);
        const trip = tripVerdict(row.horse, race.distance_f);
        const editable = declared;
        const set = (patch: {
          instructions?: RunningInstruction | null;
          effort?: Effort;
          position?: RidePosition;
          more?: MoreInstructions;
        }) => {
          if (editable) setInstructions(row.entry.id, patch);
        };
        const more = row.entry.more ?? PLAIN_ORDERS;
        // The assistant's suggestion and the jockey's reading (DESIGN.md §7, 5 Dec 2026).
        const suggestion = suggestOrders(world, row.horse, course, row.jockey ?? null);
        const reading = row.jockey ? rideReading(world, row.jockey, tactic, more) : "";
        return (
          <View key={row.entry.id} style={styles.block}>
            <SectionHeader
              title={ours.length > 1 ? `Our runner · No ${row.number}` : "Our runner"}
              right={
                <Caption>
                  {row.draw !== null ? `Drawn ${row.draw} of ${rows.length}` : "No draw yet"}
                  {row.weight_lb === null ? "" : ` · ${formatWeight(row.weight_lb)}`}
                </Caption>
              }
            />
            <Pane paddingVertical={10} paddingHorizontal={12} contentStyle={styles.runnerHead}>
              {(() => {
                const spec = silksFor(world, row.horse);
                return spec ? <Silks spec={spec} size={36} label="Silks" /> : null;
              })()}
              <View style={styles.runnerText}>
                <DisplayText
                  size={type.numberLg}
                  weight={800}
                  color={colors.accent}
                  numberOfLines={1}
                >
                  {row.horse.name}
                </DisplayText>
                <Caption numberOfLines={1}>
                  {row.jockey
                    ? `${row.jockey.first_name} ${row.jockey.last_name}${row.claim > 0 ? ` (claims ${row.claim})` : ""}`
                    : "No jockey booked yet"}
                </Caption>
              </View>
            </Pane>
            <HeadlineStrip
              items={[
                {
                  value: flatMark(row.horse) === null ? "—" : String(flatMark(row.horse)),
                  label: "OR",
                  color: colors.accent,
                },
                { value: String(Math.round(row.horse.state.fitness)), label: "Fitness" },
                {
                  value: String(Math.round(row.horse.state.fatigue)),
                  label: "Fatigue",
                  color:
                    row.horse.state.fatigue >= 70
                      ? colors.bad
                      : row.horse.state.fatigue >= 40
                        ? colors.warn
                        : colors.good,
                },
                { value: String(Math.round(row.horse.state.freshness)), label: "Freshness" },
              ]}
            />
            <View style={styles.verdicts}>
              <Verdict
                title="Trip"
                words={`${distanceLabel(race)} · ${trip.label.toLowerCase()}${trip.tone === "muted" && trip.label !== "Trip unknown" ? ` (likes ${trip.short})` : trip.tone === "warn" ? ` (likes ${trip.short})` : ""}`}
                tone={trip.tone}
              />
              <Verdict
                title="Ground"
                words={`${goingShort(goingTerm(ctx))} · ${going.label.toLowerCase()}`}
                tone={going.tone}
              />
            </View>

            <SectionHeader title="Jockey instructions" />

            <Pane paddingVertical={10} paddingHorizontal={12} contentStyle={styles.controls}>
              <Label>Tactics</Label>
              <View style={styles.chips}>
                {TACTICS.map((t) => (
                  <Chip
                    key={t.key}
                    label={t.label}
                    selected={tactic === t.key}
                    onPress={() => set({ instructions: t.key })}
                  />
                ))}
              </View>
              <Label>Effort</Label>
              <View style={styles.chips}>
                {EFFORTS.map((e) => (
                  <Chip
                    key={e.key}
                    label={e.label}
                    selected={effort === e.key}
                    onPress={() => set({ effort: e.key })}
                  />
                ))}
              </View>
              <Caption>{EFFORTS.find((e) => e.key === effort)?.hint}</Caption>
              <Label>Position</Label>
              <View style={styles.chips}>
                {POSITIONS.map((p) => (
                  <Chip
                    key={p.key}
                    label={p.label}
                    selected={position === p.key}
                    onPress={() => set({ position: p.key })}
                  />
                ))}
              </View>
              <MoreOrders value={more} disabled={!editable} onChange={(m) => set({ more: m })} />
              <BodyText size={12} italic color={colors.textSoft}>
                {instructionReading(
                  course,
                  shortTrackName(track.name),
                  tactic,
                  position,
                  row.horse.running_style,
                )}
                {reading ? ` ${reading}` : ""}
              </BodyText>
              {!editable ? (
                <Caption color={colors.faint}>
                  Instructions are fixed once the race has run.
                </Caption>
              ) : null}
            </Pane>
            {editable ? (
              <Pane
                paddingVertical={10}
                paddingHorizontal={12}
                leftBorder={colors.accent}
                contentStyle={styles.controls}
              >
                <Label>
                  {adviser === "your eye" ? "The suggestion" : `${adviser}'s suggestion`}
                </Label>
                <BodyText size={13} italic>
                  "{suggestion.reason}"
                </BodyText>
                <Button
                  label="Use these instructions"
                  variant="secondary"
                  height={40}
                  onPress={() =>
                    set({
                      instructions: suggestion.instructions,
                      effort: suggestion.effort,
                      more: suggestion.more,
                    })
                  }
                />
              </Pane>
            ) : null}
            {!run ? (
              <WithdrawLink
                entryId={row.entry.id}
                horse={row.horse}
                raceWords={`${raceTitle(race)} at ${shortTrackName(track.name)} on ${formatShortDate(fixture.date)}`}
                onWithdrawn={() => {
                  if (ours.length <= 1) router.back();
                }}
              />
            ) : null}
          </View>
        );
      })}
      {ours.length === 0 ? (
        <Pane padding={14}>
          <BodyText color={colors.muted}>None of ours runs here.</BodyText>
        </Pane>
      ) : null}
      <View style={{ height: space[2] }} />
    </Screen>
  );
}

/** One runner in the field strip: the silks, the racecard number under them, the first name beneath. */
function Disc({ row, world }: { row: RacecardRow; world: World }) {
  const spec = silksFor(world, row.horse);
  return (
    <View style={[styles.discWrap, row.ours && styles.discOurs]}>
      {spec ? (
        <Silks spec={spec} size={row.ours ? 40 : 34} framed={false} label={row.horse.name} />
      ) : (
        <View style={styles.discBlank} />
      )}
      <View style={[styles.discNumber, row.ours && styles.discNumberOurs]}>
        <DisplayText size={11} weight={800} color="#ffffff" tracking={0}>
          {String(row.number)}
        </DisplayText>
      </View>
      <Caption
        numberOfLines={2}
        align="center"
        style={styles.discName}
        color={row.ours ? colors.accent : colors.muted}
      >
        {row.horse.name}
        {row.draw !== null ? ` (${row.draw})` : ""}
      </Caption>
      {row.price ? (
        <Caption align="center" color={row.price.favourite ? colors.accent : colors.textSoft}>
          {row.price.fraction}
          {row.price.favourite ? ` ${row.price.favourite}` : ""}
        </Caption>
      ) : null}
    </View>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.chip}
    >
      <Pill label={label} variant={selected ? "accent" : "glass"} />
    </Pressable>
  );
}

/** One verdict in words, coloured by whether it is for or against us. */
function Verdict({
  title,
  words,
  tone,
}: {
  title: string;
  words: string;
  tone: "good" | "warn" | "muted";
}) {
  const colour = tone === "good" ? colors.good : tone === "warn" ? colors.bad : colors.muted;
  const mark = tone === "good" ? "✓" : tone === "warn" ? "✕" : "·";
  return (
    <Pane paddingVertical={8} paddingHorizontal={12} leftBorder={colour} style={styles.verdict}>
      <Label>{title}</Label>
      <BodyText size={type.row} color={colour} weight={600} numberOfLines={2}>
        {mark} {words}
      </BodyText>
    </Pane>
  );
}

/** "Left-handed, 4.5f home straight." */
function describeCourse(handedness: "left" | "right" | "straight", straightF: number): string {
  if (handedness === "straight") return "Straight course.";
  const hand = handedness === "left" ? "Left" : "Right";
  return `${hand}-handed, ${straightF % 1 === 0 ? straightF : straightF.toFixed(1)}f home straight.`;
}

function ordinalWord(n: number): string {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10];
  return `${n}${suffix}`;
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  back: { width: 44, height: 44, marginLeft: -12, alignItems: "center", justifyContent: "center" },
  titleText: { flex: 1, minWidth: 0 },
  subtitle: { marginTop: 4 },
  field: { gap: 10, paddingHorizontal: 2 },
  discWrap: { alignItems: "center", width: 64, gap: 2, paddingTop: 2 },
  discOurs: {
    borderRadius: 8,
    backgroundColor: lines.ourTint,
    borderWidth: 1,
    borderColor: "rgba(240,138,36,0.5)",
  },
  discBlank: { width: 34, height: 34 },
  discNumber: {
    minWidth: 20,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: "rgba(9,12,10,0.85)",
    alignItems: "center",
    justifyContent: "center",
  },
  discNumberOurs: { backgroundColor: colors.accent },
  discName: { fontSize: 10 },
  block: { gap: space[3] },
  runnerHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  runnerText: { flex: 1, minWidth: 0 },
  verdicts: { flexDirection: "row", gap: 8 },
  verdict: { flex: 1 },
  controls: { gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { minHeight: 32, justifyContent: "center" },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
