import { Ionicons } from "@expo/vector-icons";
import {
  type FollowOffer,
  followOffers,
  formatLengths,
  formatOdds,
  type Horse,
  isoWeekday,
  marketFor,
  marksPassed,
  raceCommentary,
  runnerStatus,
  type SilksSpec,
  silksFor,
  silksHex,
  trainerAside,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FollowSheet } from "../../../components/news/FollowSheet";
import { PlayerHeader } from "../../../components/PlayerHeader";
import { patternWord } from "../../../components/racing/PatternBadge";
import {
  RaceView,
  type RaceViewHandle,
  type RaceViewStage,
} from "../../../components/racing/RaceView";
import { ResultFlash } from "../../../components/racing/ResultFlash";
import { Silks } from "../../../components/Silks";
import { formatMoney, formatPersonShort } from "../../../lib/format";
import { coatFor, runnerVariant } from "../../../lib/gallop";
import { previewRace, previewSeed } from "../../../lib/preview-race";
import { raceContext } from "../../../lib/racecard";
import { distanceLabel, prizeBreakdown, raceTitle, shortTrackName } from "../../../lib/races";
import {
  furlongsLeftAt,
  leaderAt,
  orderAtTime,
  replayModel,
  SURFACE_COLOUR,
  sampleAt,
  VIEW,
} from "../../../lib/replay";
import { placingWords } from "../../../lib/tick-log";
import { conditionWords } from "../../../lib/unsaddling";
import { type RaceSpeed, usePrefsStore } from "../../../state/prefs-store";
import { usePreviewStore } from "../../../state/preview-store";
import { useRaceLog } from "../../../state/race-log";
import { useSeenStore } from "../../../state/seen-store";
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

type Phase = "running" | "frozen" | "result";

/** Commentary lines kept on screen; older ones have faded out. */
const COMMENTARY_LINES = 4;
/** Energy points above or below the field's average that fill half the bar. */
const ENERGY_SPAN = 12;
/** Running order rows before "tap to expand". */
const ORDER_COLLAPSED = 5;

/**
 * The live race (DESIGN.md §8 "Presentation", §14): the rolling race view
 * over the commentary, the running order, the assistant on the rail, then
 * the frozen finish and the result. Nothing is simulated here: the tick ran
 * the race, and the stored log is replayed in continuous motion.
 */
function silksColour(spec: SilksSpec | null): string {
  return spec ? silksHex(spec.body_colour) : colors.label;
}

export default function LiveRaceScreen() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  const stable = usePlayerStable();
  const view = useRef<RaceViewHandle>(null);
  const showEnergy = usePrefsStore((s) => s.showEnergy);
  const showSprites = usePrefsStore((s) => s.showSprites);
  const savedSpeed = usePrefsStore((s) => s.raceSpeed);
  const setRaceSpeed = usePrefsStore((s) => s.setRaceSpeed);
  const unsaddled = useSeenStore((s) => (id ? !!s.unsaddled[id] : false));
  const markUnsaddled = useSeenStore((s) => s.markUnsaddled);
  const storedLog = useRaceLog(id, mode === "preview");
  // A race opened from the dev screen for a look: its jockeys come from the synthetic field.
  const preview = usePreviewStore((s) => (s.preview && s.preview.raceId === id ? s.preview : null));
  const setPreview = usePreviewStore((s) => s.setPreview);

  const data = useMemo(() => {
    if (!world || !id) return null;
    const ctx = raceContext(world, id);
    const log = storedLog ?? undefined;
    if (!ctx || !log) return null;
    const horses = log.runners.map((hid) => world.horses.find((h) => h.id === hid));
    const names = horses.map((h, i) => h?.name ?? `No ${i + 1}`);
    // The draw in brackets after the name on every list (4 Dec 2026); the commentary keeps the bare name.
    const draws = log.runners.map(
      (hid) =>
        world.entries.find((e) => e.race_id === id && e.horse_id === hid)?.drawn ??
        preview?.draws?.[hid] ??
        null,
    );
    const labels = names.map((n, i) => (draws[i] ? `${n} (${draws[i]})` : n));
    const ours = new Set<number>();
    horses.forEach((h, i) => {
      if (h && (h.stable_id === playerStableId || h.id === preview?.ours)) ours.add(i);
    });
    const runs = world.runs.filter((r) => r.race_id === id);
    // The starting prices: from the runs once the race is run; for a preview, the market now.
    const market =
      runs.length === 0
        ? marketFor(
            world,
            ctx.race,
            ctx.course,
            ctx.going,
            log.runners.map((hid) => ({
              horse_id: hid,
              weight_lb: null,
              jockey_id: preview?.jockeys[hid] ?? null,
            })),
          )
        : [];
    const sps = log.runners.map(
      (hid) =>
        runs.find((r) => r.horse_id === hid)?.sp ??
        market.find((p) => p.horse_id === hid)?.decimal ??
        null,
    );
    const jockeys = log.runners.map((hid) => {
      const run = runs.find((r) => r.horse_id === hid);
      const jockeyId = run?.jockey_person ?? preview?.jockeys[hid];
      const j = jockeyId ? world.people.find((p) => p.id === jockeyId) : undefined;
      return j ? formatPersonShort(j.first_name, j.last_name) : "";
    });
    const fillies = new Set<number>();
    horses.forEach((h, i) => {
      if (h && (h.sex === "filly" || h.sex === "mare")) fillies.add(i);
    });
    const commentary = raceCommentary(log, names, ours, fillies);
    const model = replayModel(log);
    const viewRunners = horses.map((h, i) => ({
      number: i + 1,
      name: names[i] ?? "",
      colour: silksColour(h ? silksFor(world, h) : null),
      silks: h ? silksFor(world, h) : null,
      coat: coatFor(h?.id ?? `No ${i + 1}`),
      variant: runnerVariant(
        h?.id ?? `No ${i + 1}`,
        h?.perceived_attributes.constitution.mean ?? 50,
      ),
      ours: ours.has(i),
    }));
    return {
      ctx,
      log,
      horses,
      names,
      labels,
      ours,
      runs,
      jockeys,
      commentary,
      model,
      viewRunners,
      sps,
    };
  }, [world, id, playerStableId, storedLog, preview]);

  const S = data?.log.segments.length ?? 1;
  const [phase, setPhase] = useState<Phase>(mode === "result" ? "result" : "running");
  // The speed the player last chose, kept across races and restarts.
  const [speed, setSpeedState] = useState<RaceSpeed>(savedSpeed);
  const setSpeed = (s: RaceSpeed) => {
    setSpeedState(s);
    setRaceSpeed(s);
  };
  const [passed, setPassed] = useState(mode === "result" ? S : 0);
  const [tenths, setTenths] = useState(
    mode === "result" && data ? Math.floor(data.model.total * 10) : 0,
  );
  const [expanded, setExpanded] = useState(false);
  const [stage, setStage] = useState<RaceViewStage>(mode === "result" ? "eased" : "going_in");
  const [flash, setFlash] = useState(false);
  const [followTarget, setFollowTarget] = useState<{ horse: Horse; reason: string | null } | null>(
    null,
  );
  // Select the stored list (a stable reference) and build the set in a memo: a selector that
  // returns a new Set re-renders forever (4 Dec 2026).
  const followingList = useWorldStore((s) => s.world?.player?.following);
  const followedIds = useMemo(
    () => new Set((followingList ?? []).map((f) => f.horse_id)),
    [followingList],
  );

  // Opened straight at the result with the log still loading from the save: jump to the finish once it is in.
  useEffect(() => {
    if (mode !== "result" || !data) return;
    setPassed(data.log.segments.length);
    setTenths(Math.floor(data.model.total * 10));
  }, [mode, data]);

  // "Another" replaces the route with a new race id: start that one from the off.
  useEffect(() => {
    setPhase(mode === "result" ? "result" : "running");
    setPassed(0);
    setTenths(0);
    setExpanded(false);
    setStage(mode === "result" ? "eased" : "going_in");
  }, [mode]);

  const onBoundary = useCallback((n: number) => setPassed(n), []);
  const onClock = useCallback((n: number) => setTenths(n), []);
  const onLine = useCallback(() => setPhase((p) => (p === "running" ? "frozen" : p)), []);
  const onStage = useCallback((s: RaceViewStage) => setStage(s), []);

  // The frozen finish: a long look at a tight one, a glance at the rest.
  useEffect(() => {
    if (phase !== "frozen" || !data) return;
    const margin = data.log.result.lengths_behind[1] ?? 0;
    const hold = margin <= VIEW.tightLengths ? VIEW.holdTightMs : VIEW.holdMs;
    // The card opens first; the live view folds once it is on screen (or after a beat).
    const t = setTimeout(() => setFlash(true), hold);
    return () => clearTimeout(t);
  }, [phase, data]);
  const showResult = useCallback(() => setPhase((p) => (p === "frozen" ? "result" : p)), []);
  useEffect(() => {
    if (!flash || phase !== "frozen") return;
    const t = setTimeout(showResult, 900);
    return () => clearTimeout(t);
  }, [flash, phase, showResult]);

  // The day's crowd (Scene.tsx): a big race, a weekend or evening meeting, or a weekday.
  const scene = useMemo(() => {
    const c = data?.ctx;
    if (!c) return undefined;
    const big = c.race.pattern_level !== null || c.race.prize_fund >= 100_000;
    const busy = isoWeekday(c.fixture.date) >= 6 || c.fixture.meeting_type === "evening";
    return {
      seed: c.track.id,
      prestige: c.track.prestige,
      crowd: (big ? 2 : busy ? 1 : 0) as 0 | 1 | 2,
    };
  }, [data]);

  if (!world || !data) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>
            {storedLog === undefined ? "Loading the race…" : "This race has not been run yet."}
          </BodyText>
        </Pane>
      </Screen>
    );
  }

  const { ctx, log, names, labels, ours, runs, horses, commentary, model, viewRunners, sps } = data;
  const { race, track, course } = ctx;
  // The weightiest moment among our runs (DESIGN.md §12): a career day outranks a big day, a blow last.
  const ourMoment = (() => {
    const rank = { career_day: 3, big_day: 2, pleased: 1, routine: 0 } as const;
    let best: { run: (typeof runs)[number]; score: number } | null = null;
    for (const run of runs) {
      const m = run.moment;
      if (!m || run.stable_id !== playerStableId) continue;
      const score = rank[m.tier] * 10 + m.blow;
      if (!best || score > best.score) best = { run, score };
    }
    return best;
  })();
  const finished = phase === "result";
  const time = Math.min(model.total, tenths / 10);
  const furlongsLeft = finished || phase === "frozen" ? 0 : furlongsLeftAt(model, time);
  // Line k and the statuses describe the end of segment k, so they wait for the leader to get there.
  const segment = Math.min(S - 1, Math.max(0, passed - 1));
  // Nothing about the first furlong (a missed break above all) shows before the leader gets there.
  const started = passed > 0 || finished;
  const order = orderAtTime(model, time);
  // The rivals worth following after this race (DESIGN.md §12), once it has been run.
  const offers = finished && mode !== "preview" ? followOffers(world, race, log, track.name) : [];
  const ourIndex = [...ours][0];
  const ourHorse = ourIndex === undefined ? undefined : horses[ourIndex];
  const she = ourHorse?.sex === "filly" || ourHorse?.sex === "mare";
  const aside = ourIndex === undefined || !started ? "" : trainerAside(log, ourIndex, segment, she);
  const assistant = world.people.find(
    (p) =>
      p.role === "staff" &&
      p.stable_id === stable?.id &&
      p.attributes.staff_role === "assistant_trainer",
  );
  const asideName = assistant ? assistant.first_name : "the yard";

  // Commentary: the off line, then a line each half furlong as the leader reaches it.
  const leaderCovered = finished ? log.distance_f : leaderAt(model.pos, model.times, time);
  const spoken = commentary
    .slice(0, 1 + marksPassed(log, leaderCovered))
    .map((line, idx) => ({ ...line, idx }))
    .filter((line) => line.text.length > 0);
  const recent = spoken.slice(-COMMENTARY_LINES).reverse();

  // Running order: the first five, with our horse pinned as a sixth line when outside them.
  const collapsed = order.slice(0, ORDER_COLLAPSED);
  const ourRow = ourIndex === undefined ? undefined : order.find((o) => o.runner === ourIndex);
  if (ourRow && !collapsed.includes(ourRow)) collapsed.push(ourRow);
  const orderRows = expanded ? order : collapsed;
  const meanEnergy =
    order.reduce(
      (sum, o) => sum + sampleAt(model.energy[o.runner] ?? [], model.times, time, false),
      0,
    ) / Math.max(1, order.length);

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        finished ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            {mode === "preview" ? (
              <>
                <Button
                  label="Another"
                  variant="secondary"
                  flex
                  onPress={() => {
                    const next = previewRace(world, previewSeed());
                    if (!next) return;
                    setPreview(next);
                    router.replace({
                      pathname: "/race/live/[id]",
                      params: { id: next.raceId, mode: "preview" },
                    });
                  }}
                />
                <Button
                  label="Done"
                  flex
                  onPress={() => {
                    setPreview(null);
                    router.replace("/dev");
                  }}
                />
              </>
            ) : (
              <>
                <Button
                  label="Race card"
                  variant="secondary"
                  flex
                  onPress={() =>
                    router.replace({ pathname: "/race/[id]", params: { id: race.id } })
                  }
                />
                <Button
                  label={ours.size > 0 && !unsaddled && mode !== "preview" ? "Unsaddle" : "Done"}
                  flex
                  onPress={() => {
                    if (ours.size > 0 && !unsaddled && mode !== "preview") {
                      markUnsaddled(race.id);
                      router.replace({
                        pathname: "/race/unsaddling/[id]",
                        params: { id: race.id },
                      });
                    } else router.replace("/(tabs)");
                  }}
                />
              </>
            )}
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
            {patternWord(race.pattern_level) ? `${patternWord(race.pattern_level)} · ` : ""}
            {shortTrackName(track.name)} · {distanceLabel(race)} · {raceTitle(race)}
          </DisplayText>
          <View style={styles.liveRow}>
            {phase === "running" && stage === "running" ? <View style={styles.liveDot} /> : null}
            <DisplayText size={type.screenTitleLong} weight={800} uppercase style={shadow.text}>
              {finished
                ? "Result"
                : phase === "frozen"
                  ? "At the line"
                  : stage === "going_in"
                    ? "Going in"
                    : furlongsLeft <= 0.5
                      ? "Final furlong"
                      : `${trimF(Math.ceil(furlongsLeft * 2) / 2)}f to run`}
            </DisplayText>
          </View>
        </View>
        {!finished ? (
          <View style={styles.clockBlock}>
            <DisplayText size={type.numberLg} weight={800} style={shadow.text}>
              {formatClock(time)}
            </DisplayText>
            <Label align="right">Race time</Label>
          </View>
        ) : null}
      </View>

      {!finished ? (
        <View style={styles.controls}>
          {([1, 2, 4] as const).map((s) => (
            <Button
              key={s}
              label={`${s}×`}
              height={36}
              variant={speed === s ? "primary" : "secondary"}
              onPress={() => setSpeed(s)}
            />
          ))}
          <View style={styles.flex} />
          <Button
            label="Skip"
            height={36}
            variant="secondary"
            disabled={phase !== "running"}
            onPress={() => view.current?.skip()}
          />
        </View>
      ) : null}

      {!finished ? (
        <Animated.View exiting={FadeOut.duration(450)} layout={LinearTransition.duration(450)}>
          <Pane paddingVertical={8} paddingHorizontal={8}>
            <RaceView
              key={race.id}
              ref={view}
              model={model}
              runners={viewRunners}
              surfaceColour={SURFACE_COLOUR[course.surface]}
              prestige={track.prestige}
              scene={scene}
              playing={phase === "running"}
              speed={speed}
              showSprites={showSprites}
              startAtLine={mode === "result"}
              onBoundary={onBoundary}
              onClock={onClock}
              onLine={onLine}
              onStage={onStage}
            />
            <View style={styles.bandFooter}>
              <Caption>{ourHorse ? `Orange ring = ${ourHorse.name}` : ""}</Caption>
              <Caption>{course.name}</Caption>
            </View>
          </Pane>
        </Animated.View>
      ) : null}
      {followTarget ? (
        <FollowSheet
          horse={followTarget.horse}
          reason={followTarget.reason}
          visible
          onClose={() => setFollowTarget(null)}
        />
      ) : null}
      <ResultFlash
        visible={flash}
        onClose={() => setFlash(false)}
        onShown={showResult}
        title={`${patternWord(race.pattern_level) ? `${patternWord(race.pattern_level)} · ` : ""}${shortTrackName(track.name)} · ${distanceLabel(race)} · ${raceTitle(race)}`}
        order={log.result.order}
        lengths={log.result.lengths_behind}
        names={labels}
        silks={viewRunners.map((r) => r.silks)}
        jockeys={data.jockeys}
        ours={ours}
        sp={sps}
        prizes={prizeBreakdown(race.prize_fund, ctx.jurisdiction.rules.prize_distribution).map(
          (x) => x.amount,
        )}
        moment={ourMoment?.run.moment ?? null}
        momentHorse={ourMoment ? names[log.runners.indexOf(ourMoment.run.horse_id)] : undefined}
      />

      {!finished ? (
        <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.commentary}>
          {recent.map((line, age) => {
            const left = log.distance_f - line.covered;
            const label = line.idx === 0 ? "Off" : left <= 1e-6 ? "Line" : `${trimF(left)}f`;
            const tone =
              age === 0
                ? colors.text
                : age === 1
                  ? colors.textSoft
                  : age === 2
                    ? colors.muted
                    : colors.faint;
            return (
              <Animated.View
                key={line.idx}
                entering={FadeIn.duration(350)}
                layout={LinearTransition.duration(350)}
              >
                <BodyText size={type.row} color={tone}>
                  <DisplayText
                    size={14}
                    weight={700}
                    color={age === 0 ? colors.accent : colors.faint}
                  >
                    {label.toUpperCase()}
                    {"  "}
                  </DisplayText>
                  {line.text}
                </BodyText>
              </Animated.View>
            );
          })}
        </Pane>
      ) : null}

      {finished ? (
        <ResultPanel
          order={log.result.order}
          lengths={log.result.lengths_behind}
          names={labels}
          ours={ours}
          phrases={log.phrases}
          time={log.result.time_s}
          sectionals={log.result.sectionals_s}
          jockeys={data.jockeys}
          sp={sps}
          horses={horses}
          offers={offers}
          followed={followedIds}
          onFollow={(h, reason) => setFollowTarget({ horse: h, reason })}
          runsByHorse={new Map(runs.map((r) => [r.horse_id, r]))}
          horseIds={log.runners}
          prizes={prizeBreakdown(race.prize_fund, ctx.jurisdiction.rules.prize_distribution).map(
            (x) => x.amount,
          )}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? "Collapse running order" : "Expand running order"}
          onPress={() => setExpanded((e) => !e)}
        >
          <Pane paddingVertical={2}>
            {orderRows.map((o, i) => {
              const mine = ours.has(o.runner);
              const rank = order.indexOf(o) + 1;
              const status = started ? runnerStatus(log, o.runner, segment) : "";
              const energy = sampleAt(model.energy[o.runner] ?? [], model.times, time, false);
              // Against the field: the bar runs right of centre when this horse has more left
              // than the field's average, left when less; a dozen points fills a half.
              const diff = energy - meanEnergy;
              const half = Math.min(50, (Math.abs(diff) / ENERGY_SPAN) * 50);
              return (
                <Pressable
                  key={o.runner}
                  accessibilityRole="button"
                  accessibilityLabel={`Find ${names[o.runner]} on the track`}
                  onPress={() => view.current?.flashRunner(o.runner)}
                  style={[
                    styles.orderRow,
                    mine && styles.ourRow,
                    i === orderRows.length - 1 && styles.last,
                  ]}
                >
                  <DisplayText
                    size={type.numberSm}
                    weight={700}
                    color={mine ? colors.accent : colors.muted}
                    style={styles.rank}
                  >
                    {String(rank)}
                  </DisplayText>
                  {viewRunners[o.runner]?.silks ? (
                    <Silks
                      spec={viewRunners[o.runner]?.silks as SilksSpec}
                      size={22}
                      framed={false}
                    />
                  ) : null}
                  <View style={styles.flex}>
                    <DisplayText
                      size={type.numberMd}
                      weight={700}
                      color={mine ? colors.accent : colors.text}
                      numberOfLines={1}
                    >
                      {o.runner + 1}. {names[o.runner]}
                    </DisplayText>
                    {showEnergy ? (
                      <View style={styles.energyTrack}>
                        <View style={styles.energyCentre} />
                        <View
                          style={[
                            styles.energyFill,
                            {
                              left: `${diff >= 0 ? 50 : 50 - half}%`,
                              width: `${half}%`,
                              backgroundColor:
                                diff > 2 ? colors.good : diff < -2 ? colors.bad : colors.muted,
                            },
                          ]}
                        />
                      </View>
                    ) : null}
                  </View>
                  <Caption color={mine ? colors.accent : colors.muted}>{status}</Caption>
                  <DisplayText
                    size={type.numberSm}
                    weight={700}
                    color={colors.label}
                    align="right"
                    style={styles.behind}
                  >
                    {rank === 1 ? "—" : formatLengths(o.behind)}
                  </DisplayText>
                </Pressable>
              );
            })}
            {order.length > ORDER_COLLAPSED ? (
              <Caption color={colors.faint} style={styles.expandHint}>
                {expanded ? "Tap to show the first five" : `Tap for all ${order.length} runners`}
              </Caption>
            ) : null}
          </Pane>
        </Pressable>
      )}

      {aside && !finished ? (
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
  sp,
  runsByHorse,
  horseIds,
  prizes,
  horses,
  offers,
  followed,
  onFollow,
}: {
  order: readonly number[];
  /** The horses by runner index, for the follow sheet. */
  horses: readonly (Horse | undefined)[];
  /** The rivals worth following after this race, with the reason (DESIGN.md §12). */
  offers: readonly FollowOffer[];
  followed: ReadonlySet<string>;
  onFollow: (horse: Horse, reason: string | null) => void;
  /** Starting price per runner index, as a decimal; null when the market has none. */
  sp: readonly (number | null)[];
  /** Prize money by finishing place, gross, from the jurisdiction's table. */
  prizes: readonly number[];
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
  const router = useRouter();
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
          const horseId = horseIds[runner];
          return (
            <Pressable
              key={runner}
              accessibilityRole="button"
              accessibilityLabel={`${names[runner] ?? ""}, open the horse`}
              onPress={() =>
                horseId
                  ? router.push({ pathname: "/horse/[id]", params: { id: horseId } })
                  : undefined
              }
              android_ripple={{ color: "rgba(255,255,255,0.08)" }}
              style={({ pressed }) => [
                styles.resultRow,
                mine && styles.ourRow,
                pressed && styles.pressed,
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
                {jockeys[runner] || sp[runner] ? (
                  <Caption numberOfLines={1}>
                    {jockeys[runner]}
                    {jockeys[runner] && sp[runner] ? " · " : ""}
                    {sp[runner] ? formatOdds(sp[runner] as number) : ""}
                  </Caption>
                ) : null}
                {phrases[runner] ? (
                  <BodyText size={12} italic color={colors.muted} numberOfLines={2}>
                    {phrases[runner]}
                  </BodyText>
                ) : null}
              </View>
              {!mine && horses[runner] ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${followed.has(horseId ?? "") ? "Following" : "Follow"} ${names[runner] ?? ""}`}
                  hitSlop={8}
                  onPress={() => {
                    const h = horses[runner];
                    if (h) onFollow(h, offers.find((o) => o.horse_id === h.id)?.reason ?? null);
                  }}
                  style={styles.star}
                >
                  <Ionicons
                    name={followed.has(horseId ?? "") ? "star" : "star-outline"}
                    size={18}
                    color={followed.has(horseId ?? "") ? colors.accent : colors.faint}
                  />
                </Pressable>
              ) : null}
              <View style={styles.resultRight}>
                {/* The winner's row carries the time where the others carry their margin. */}
                <DisplayText
                  size={type.numberSm}
                  weight={700}
                  color={place === 0 ? colors.text : colors.label}
                  align="right"
                >
                  {place === 0 ? formatClock(time) : formatLengths(gap - prev)}
                </DisplayText>
                {(prizes[place] ?? 0) > 0 ? (
                  <Caption color={mine ? colors.accent : colors.good} align="right">
                    {formatMoney(prizes[place] ?? 0)}
                  </Caption>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </Pane>
      <Pane paddingVertical={8} paddingHorizontal={14}>
        <Label>Sectionals</Label>
        <BodyText size={12} color={colors.textSoft}>
          {sectionals.map((s) => s.toFixed(1)).join("  ")}
        </BodyText>
      </Pane>
      {offers.filter((o) => !followed.has(o.horse_id)).length > 0 ? (
        <Pane paddingVertical={9} paddingHorizontal={12} leftBorder={colors.accentBright}>
          <Label>One to follow</Label>
          {offers
            .filter((o) => !followed.has(o.horse_id))
            .slice(0, 2)
            .map((o) => {
              const h = horses[horseIds.indexOf(o.horse_id)];
              return (
                <Pressable
                  key={o.horse_id}
                  accessibilityRole="button"
                  onPress={() => (h ? onFollow(h, o.reason) : undefined)}
                  style={styles.offer}
                >
                  <Ionicons name="star-outline" size={16} color={colors.accentBright} />
                  <BodyText size={type.row} weight={600} color={colors.accentBright}>
                    Follow {o.name}
                  </BodyText>
                  <Caption> · {o.reason}</Caption>
                </Pressable>
              );
            })}
        </Pane>
      ) : null}
      {ourNotes.length > 0 ? <SectionHeader title="Our runner" /> : null}
      {ourNotes.map(({ name, run }) => (
        <Pane key={name} paddingVertical={9} paddingHorizontal={12} leftBorder={colors.accent}>
          <BodyText size={type.row} weight={600}>
            {name} {placingWords(run.position, run.runners)}
          </BodyText>
          <BodyText size={12} color={colors.textSoft} italic>
            {run.staff_note ?? conditionWords(run.fatigue_added, `${name}/${run.position}`)}
          </BodyText>
        </Pane>
      ))}
    </>
  );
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
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  back: { width: 44, height: 44, marginLeft: -12, alignItems: "center", justifyContent: "center" },
  titleText: { flex: 1, minWidth: 0 },
  liveRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bad },
  clockBlock: { alignItems: "flex-end", paddingTop: 4 },
  controls: { flexDirection: "row", gap: 6, alignItems: "center" },
  bandFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
    paddingHorizontal: 4,
  },
  energyTrack: {
    height: 3,
    borderRadius: 1.5,
    marginTop: 3,
    marginBottom: 2,
    backgroundColor: "rgba(0,0,0,0.45)",
    overflow: "hidden",
    maxWidth: 120,
  },
  energyFill: { position: "absolute", top: 0, height: 3, borderRadius: 1.5 },
  star: { paddingHorizontal: 4, paddingVertical: 6 },
  offer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
    flexWrap: "wrap",
  },
  energyCentre: {
    position: "absolute",
    left: "50%",
    top: -1,
    width: 1,
    height: 5,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  orderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 34,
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
  resultRight: { alignItems: "flex-end", minWidth: 64, gap: 1 },
  behind: { width: 34 },
  expandHint: { paddingHorizontal: 10, paddingVertical: 6 },
  commentary: { gap: 8 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
