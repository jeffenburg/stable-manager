import { Ionicons } from "@expo/vector-icons";
import { formatLengths, orderAt, runnerStatus, segmentCommentary, trainerAside } from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../../../components/PlayerHeader";
import { PositionStrip } from "../../../components/racing/PositionStrip";
import { formatPersonShort } from "../../../lib/format";
import { raceContext } from "../../../lib/racecard";
import { distanceLabel, raceTitle, shortTrackName } from "../../../lib/races";
import { placingWords } from "../../../lib/tick-log";
import { usePlayerStable } from "../../../state/selectors";
import { useWorldStore } from "../../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  Pane,
  Screen,
  SectionHeader,
  shadow,
  space,
  type,
} from "../../../ui";

type Speed = 1 | 4;

/**
 * The live race (DESIGN.md §14): the stored log played back segment by
 * segment at real time or 4×, the position strip, the running order with
 * lengths behind, commentary newest first, the assistant's aside, then the
 * result with margins, sectionals and each runner's comment. Nothing is
 * simulated here: the tick ran the race, and the log is replayed.
 */
export default function LiveRaceScreen() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  const stable = usePlayerStable();

  const data = useMemo(() => {
    if (!world || !id) return null;
    const ctx = raceContext(world, id);
    const log = world.race_logs.find((l) => l.id === id)?.log;
    if (!ctx || !log) return null;
    const horses = log.runners.map((hid) => world.horses.find((h) => h.id === hid));
    const names = horses.map((h, i) => h?.name ?? `No ${i + 1}`);
    const ours = new Set<number>();
    horses.forEach((h, i) => {
      if (h && h.stable_id === playerStableId) ours.add(i);
    });
    const runs = world.runs.filter((r) => r.race_id === id);
    const jockeys = runs.map((r) => world.people.find((p) => p.id === r.jockey_person));
    const commentary = log.segments.map((_, k) => segmentCommentary(log, k, names));
    return { ctx, log, horses, names, ours, runs, jockeys, commentary };
  }, [world, id, playerStableId]);

  const S = data?.log.segments.length ?? 1;
  const [k, setK] = useState(mode === "result" ? S - 1 : 0);
  const [speed, setSpeed] = useState<Speed>(1);
  const [playing, setPlaying] = useState(mode !== "result");

  useEffect(() => {
    if (!data || !playing) return;
    if (k >= S - 1) {
      setPlaying(false);
      return;
    }
    const seconds = data.log.result.sectionals_s[k + 1] ?? 12;
    const t = setTimeout(() => setK((n) => Math.min(S - 1, n + 1)), (seconds * 1000) / speed);
    return () => clearTimeout(t);
  }, [data, playing, k, S, speed]);

  if (!world || !data) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>This race has not been run yet.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const { ctx, log, names, ours, runs, horses, commentary } = data;
  const { race, track } = ctx;
  const finished = k >= S - 1;
  const furlongsLeft = log.distance_f - (log.segments[k] ?? log.distance_f);
  const order = orderAt(log, k);
  const elapsed = log.result.sectionals_s.slice(0, k + 1).reduce((a, b) => a + b, 0);
  const ourIndex = [...ours][0];
  const ourHorse = ourIndex === undefined ? undefined : horses[ourIndex];
  const she = ourHorse?.sex === "filly" || ourHorse?.sex === "mare";
  const aside = ourIndex === undefined ? "" : trainerAside(log, ourIndex, k, she);
  const assistant = world.people.find(
    (p) =>
      p.role === "staff" &&
      p.stable_id === stable?.id &&
      p.attributes.staff_role === "assistant_trainer",
  );
  const asideName = assistant ? assistant.first_name : "the yard";

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        finished ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <Button
              label="Race card"
              variant="secondary"
              flex
              onPress={() => router.replace({ pathname: "/race/[id]", params: { id: race.id } })}
            />
            <Button label="Done" flex onPress={() => router.replace("/(tabs)")} />
          </View>
        ) : undefined
      }
    >
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to race card"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleText}>
          <DisplayText
            size={15}
            weight={700}
            uppercase
            tracking={0.06}
            color={colors.textSoft}
            style={shadow.text}
            numberOfLines={2}
          >
            {shortTrackName(track.name)} · {distanceLabel(race)} · {raceTitle(race)}
          </DisplayText>
          <View style={styles.liveRow}>
            {!finished ? <View style={styles.liveDot} /> : null}
            <DisplayText size={type.screenTitleLong} weight={800} uppercase style={shadow.text}>
              {finished
                ? "Result"
                : furlongsLeft <= 0.5
                  ? "Final furlong"
                  : `${trimF(furlongsLeft)}f to run`}
            </DisplayText>
          </View>
        </View>
        {!finished ? (
          <View style={styles.controls}>
            <Button
              label="1×"
              height={40}
              variant={speed === 1 ? "primary" : "secondary"}
              onPress={() => setSpeed(1)}
            />
            <Button
              label="4×"
              height={40}
              variant={speed === 4 ? "primary" : "secondary"}
              onPress={() => setSpeed(4)}
            />
            <Button
              label="Skip"
              height={40}
              variant="secondary"
              onPress={() => {
                setPlaying(false);
                setK(S - 1);
              }}
            />
          </View>
        ) : null}
      </View>

      <Pane paddingVertical={10} paddingHorizontal={12}>
        <PositionStrip log={log} segment={k} ours={ours} />
        <View style={styles.stripFooter}>
          <Caption>Stands' side at top{ourHorse ? ` · orange = ${ourHorse.name}` : ""}</Caption>
          <DisplayText size={14} weight={700}>
            {formatClock(elapsed)}
          </DisplayText>
        </View>
      </Pane>

      {finished ? (
        <ResultPanel
          order={log.result.order}
          lengths={log.result.lengths_behind}
          names={names}
          ours={ours}
          phrases={log.phrases}
          time={log.result.time_s}
          sectionals={log.result.sectionals_s}
          jockeys={data.jockeys.map((j) => (j ? formatPersonShort(j.first_name, j.last_name) : ""))}
          runsByHorse={new Map(runs.map((r) => [r.horse_id, r]))}
          horseIds={log.runners}
        />
      ) : (
        <Pane paddingVertical={2}>
          {order.map((o, i) => {
            const mine = ours.has(o.runner);
            const status = runnerStatus(log, o.runner, k);
            return (
              <View
                key={o.runner}
                style={[
                  styles.orderRow,
                  mine && styles.ourRow,
                  i === order.length - 1 && styles.last,
                ]}
              >
                <DisplayText
                  size={type.numberSm}
                  weight={700}
                  color={mine ? colors.accent : colors.muted}
                  style={styles.rank}
                >
                  {String(i + 1)}
                </DisplayText>
                <DisplayText
                  size={type.numberMd}
                  weight={700}
                  color={mine ? colors.accent : colors.text}
                  numberOfLines={1}
                  style={styles.flex}
                >
                  {names[o.runner]}
                </DisplayText>
                <Caption color={mine ? colors.accent : colors.muted}>{status}</Caption>
                <DisplayText
                  size={type.numberSm}
                  weight={700}
                  color={colors.label}
                  align="right"
                  style={styles.behind}
                >
                  {i === 0 ? "—" : formatLengths(o.behind)}
                </DisplayText>
              </View>
            );
          })}
        </Pane>
      )}

      {!finished ? (
        <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.commentary}>
          {Array.from({ length: k + 1 }, (_, j) => k - j).map((seg, age) => {
            const left = log.distance_f - (log.segments[seg] ?? 0);
            const label = left <= 0 ? "Line" : `${trimF(left)}f`;
            const tone =
              age === 0
                ? colors.text
                : age === 1
                  ? colors.textSoft
                  : age === 2
                    ? colors.muted
                    : colors.faint;
            return (
              <BodyText key={seg} size={type.row} color={tone}>
                <DisplayText
                  size={14}
                  weight={700}
                  color={age === 0 ? colors.accent : colors.faint}
                >
                  {label.toUpperCase()}
                  {"  "}
                </DisplayText>
                {commentary[seg]}
              </BodyText>
            );
          })}
        </Pane>
      ) : null}

      {aside ? (
        <Pane paddingVertical={9} paddingHorizontal={12} leftBorder={colors.accent}>
          <BodyText size={type.row} italic>
            "{aside}"{" "}
            <BodyText size={12} color={colors.muted}>
              — {asideName}, on the rail
            </BodyText>
          </BodyText>
        </Pane>
      ) : null}
      <View style={{ height: space[2] }} />
    </Screen>
  );
}

function ResultPanel({
  order,
  lengths,
  names,
  ours,
  phrases,
  time,
  sectionals,
  jockeys,
  runsByHorse,
  horseIds,
}: {
  order: readonly number[];
  lengths: readonly number[];
  names: readonly string[];
  ours: ReadonlySet<number>;
  phrases: readonly string[];
  time: number;
  sectionals: readonly number[];
  jockeys: readonly string[];
  runsByHorse: ReadonlyMap<
    string,
    { staff_note: string | null; fatigue_added: number; position: number; runners: number }
  >;
  horseIds: readonly string[];
}) {
  const ourNotes = [...ours].flatMap((i) => {
    const run = runsByHorse.get(horseIds[i] ?? "");
    return run ? [{ name: names[i] ?? "", run }] : [];
  });
  return (
    <>
      <Pane paddingVertical={2}>
        {order.map((runner, place) => {
          const mine = ours.has(runner);
          const gap = lengths[place] ?? 0;
          const prev = place > 0 ? (lengths[place - 1] ?? 0) : 0;
          return (
            <View
              key={runner}
              style={[
                styles.resultRow,
                mine && styles.ourRow,
                place === order.length - 1 && styles.last,
              ]}
            >
              <DisplayText
                size={type.numberMd}
                weight={800}
                color={place === 0 ? colors.accent : colors.muted}
                style={styles.rank}
              >
                {String(place + 1)}
              </DisplayText>
              <View style={styles.flex}>
                <DisplayText
                  size={type.numberMd}
                  weight={700}
                  color={mine ? colors.accent : colors.text}
                  numberOfLines={1}
                >
                  {names[runner]}
                </DisplayText>
                <Caption numberOfLines={2}>
                  {jockeys[runner] ? `${jockeys[runner]} · ` : ""}
                  {phrases[runner]}
                </Caption>
              </View>
              <DisplayText
                size={type.numberSm}
                weight={700}
                color={colors.label}
                align="right"
                style={styles.behind}
              >
                {place === 0 ? "" : formatLengths(gap - prev)}
              </DisplayText>
            </View>
          );
        })}
      </Pane>
      <Pane paddingVertical={8} paddingHorizontal={14} contentStyle={styles.timeRow}>
        <View>
          <Label>Time</Label>
          <DisplayText size={type.numberLg} weight={800}>
            {formatClock(time)}
          </DisplayText>
        </View>
        <View style={styles.flex}>
          <Label>Sectionals</Label>
          <BodyText size={12} color={colors.textSoft}>
            {sectionals.map((s) => s.toFixed(1)).join("  ")}
          </BodyText>
        </View>
      </Pane>
      {ourNotes.length > 0 ? <SectionHeader title="Our runner" /> : null}
      {ourNotes.map(({ name, run }) => (
        <Pane key={name} paddingVertical={9} paddingHorizontal={12} leftBorder={colors.accent}>
          <BodyText size={type.row} weight={600}>
            {name} {placingWords(run.position, run.runners)}
          </BodyText>
          <BodyText size={12} color={colors.textSoft} italic>
            {run.staff_note ?? fatigueWords(run.fatigue_added)}
          </BodyText>
        </Pane>
      ))}
    </>
  );
}

function fatigueWords(added: number): string {
  if (added >= 40) return "That took plenty out. A quiet fortnight.";
  if (added >= 30) return "A hard race. Ten days before anything strenuous.";
  return "Hardly blew. Could run again soon.";
}

function trimF(f: number): string {
  return f % 1 === 0 ? String(f) : f.toFixed(1);
}

/** 97.4 → "1:37.4" */
function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(1)}`;
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  back: { width: 44, height: 44, marginLeft: -12, alignItems: "center", justifyContent: "center" },
  titleText: { flex: 1, minWidth: 0 },
  liveRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bad },
  controls: { flexDirection: "row", gap: 6, marginTop: 4 },
  stripFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  orderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  ourRow: { backgroundColor: lines.ourTint },
  last: { borderBottomWidth: 0 },
  rank: { width: 18 },
  flex: { flex: 1, minWidth: 0 },
  behind: { width: 34 },
  commentary: { gap: 8 },
  timeRow: { flexDirection: "row", gap: 16, alignItems: "center" },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
