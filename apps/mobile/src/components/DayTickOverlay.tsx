import { lotsInRing, reviewToday } from "@stable/sim";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { formatShortDate } from "../lib/format";
import { tickLogLines } from "../lib/tick-log";
import { useWorldStore } from "../state/world-store";
import { BodyText, Button, Caption, colors, DisplayText, Label, Pane, space, type } from "../ui";

/** Minimum time the overlay stays up, set by readability, not by work (DESIGN.md §14). */
const MIN_DISPLAY_MS = 600;
/** Delay between log lines appearing. */
const LINE_MS = 160;
/** How long a day with nothing for the player lingers after its last line. */
const LINGER_MS = 350;

/**
 * The day tick overlay. Continue runs the tick in the store; this shows the
 * date rolling on and the log of what happened, one line at a time, then
 * closes itself unless one of our horses ran, in which case it waits for
 * Watch or Skip to result.
 *
 * A plain View over the whole app, not a Modal: native modals proved unreliable
 * to dismiss in Expo Go on the new architecture, and this sits outside the
 * navigator anyway, so nothing needs a separate window.
 */
export function DayTickOverlay() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const lastTick = useWorldStore((s) => s.lastTick);
  const open = useWorldStore((s) => s.tickOpen);
  const ticking = useWorldStore((s) => s.ticking);
  const tickError = useWorldStore((s) => s.tickError);
  const closeTick = useWorldStore((s) => s.closeTick);
  const skip = useWorldStore((s) => s.skip);
  const stopSkip = useWorldStore((s) => s.stopSkip);
  const [shown, setShown] = useState(0);
  const [openedAt, setOpenedAt] = useState(0);

  const log = useMemo(
    () => (world && lastTick ? tickLogLines(world, lastTick.events) : null),
    [world, lastTick],
  );

  useEffect(() => {
    if (!open) return;
    setShown(0);
    setOpenedAt(Date.now());
  }, [open]);

  const total = log?.lines.length ?? 0;
  const done = shown >= total;
  // The turf season's review came today: the log waits for See the season (DESIGN.md §14).
  const review =
    world && lastTick && world.current_date === lastTick.date ? reviewToday(world) : null;
  // Starred lots in the ring today (7 Dec 2026): the overlay waits for Go to the sale.
  const ring = world && lastTick && world.current_date === lastTick.date ? lotsInRing(world) : [];
  const needsPlayer = (log?.ourRuns.length ?? 0) > 0 || review !== null || ring.length > 0;

  // One timer per step: the next line while lines remain, then the close. `shown` is a
  // dependency on purpose, so each line schedules the one after it.
  useEffect(() => {
    if (!open || !log || ticking) return;
    if (shown < total) {
      const t = setTimeout(() => setShown(shown + 1), LINE_MS);
      return () => clearTimeout(t);
    }
    if (needsPlayer) return;
    const elapsed = Date.now() - openedAt;
    const t = setTimeout(closeTick, Math.max(MIN_DISPLAY_MS - elapsed, LINGER_MS));
    return () => clearTimeout(t);
  }, [open, log, ticking, shown, total, needsPlayer, openedAt, closeTick]);

  const goLive = (raceId: string, mode: "watch" | "result") => {
    closeTick();
    router.push({ pathname: "/race/live/[id]", params: { id: raceId, mode } });
  };
  const goPreRace = (raceId: string) => {
    closeTick();
    router.push({ pathname: "/race/prerace/[id]", params: { id: raceId } });
  };

  const goReview = (year: number) => {
    closeTick();
    router.push(`/review/${year}`);
  };

  if (!open) return null;

  if (!log || !lastTick) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.backdrop]} accessibilityViewIsModal>
        <View style={styles.centre}>
          <Pane padding={16} contentStyle={styles.content}>
            <Label>
              {tickError ? "The day tick failed" : skip ? "Skipping ahead" : "Advancing"}
            </Label>
            <DisplayText size={type.screenTitle} weight={800} uppercase tracking={0.01}>
              {world ? formatShortDate(world.current_date) : ""}
            </DisplayText>
            {tickError ? (
              <>
                <BodyText size={12} color={colors.warn}>
                  {tickError.slice(0, 400)}
                </BodyText>
                <Button label="Close" variant="secondary" height={40} onPress={closeTick} />
              </>
            ) : skip ? (
              <>
                <Caption>
                  Day {skip.done + 1} of {skip.total} · stops early if one of ours runs or the vet
                  needs a decision
                </Caption>
                <Button label="Stop" variant="secondary" height={40} onPress={stopSkip} />
              </>
            ) : (
              <Caption>Running the day…</Caption>
            )}
          </Pane>
        </View>
      </View>
    );
  }

  return (
    <View style={[StyleSheet.absoluteFill, styles.backdrop]} accessibilityViewIsModal>
      <View style={styles.centre}>
        <Pane padding={16} contentStyle={styles.content}>
          <Label>{needsPlayer && done ? "Today" : "Advancing"}</Label>
          <DisplayText size={type.screenTitle} weight={800} uppercase tracking={0.01}>
            {formatShortDate(lastTick.date)}
          </DisplayText>
          {lastTick.skipped && lastTick.skipped > 1 ? (
            <Caption>
              {lastTick.skipped} days on
              {lastTick.stoppedFor ? ` · stopped: ${lastTick.stoppedFor}` : ""}
            </Caption>
          ) : lastTick.stoppedFor && lastTick.skipped === 1 ? (
            <Caption>Stopped: {lastTick.stoppedFor}</Caption>
          ) : null}
          <View style={styles.lines}>
            {log.lines.slice(0, shown).map((line, i) => (
              <BodyText
                key={line}
                size={type.row}
                color={i === shown - 1 ? colors.text : colors.textSoft}
              >
                {line}
              </BodyText>
            ))}
          </View>
          {done ? (
            <View style={styles.actions}>
              {log.ourRuns.map((run) => (
                <View key={run.race_id} style={styles.runBlock}>
                  {run.pending ? (
                    // The one place a runner still to race is named (7 Dec 2026): larger.
                    <BodyText size={type.body} weight={600}>
                      {run.horse_names.join(" and ")} · {run.track} {run.off_time}
                    </BodyText>
                  ) : (
                    <Caption>
                      {run.horse_names.join(" and ")} · {run.track} {run.off_time}
                    </Caption>
                  )}
                  {run.pending ? (
                    <Button
                      label="Go to the race"
                      height={44}
                      onPress={() => goPreRace(run.race_id)}
                    />
                  ) : (
                    <View style={styles.buttons}>
                      <Button
                        label="Watch"
                        flex
                        height={44}
                        onPress={() => goLive(run.race_id, "watch")}
                      />
                      <Button
                        label="Skip to result"
                        variant="secondary"
                        flex
                        height={44}
                        onPress={() => goLive(run.race_id, "result")}
                      />
                    </View>
                  )}
                </View>
              ))}
              {ring.length > 0 ? (
                <View style={styles.runBlock}>
                  <BodyText size={type.body} weight={600}>
                    In the ring today · {ring.length} of your starred{" "}
                    {ring.length === 1 ? "lot" : "lots"}
                  </BodyText>
                  <Button
                    label="Go to the sale"
                    height={44}
                    onPress={() => {
                      closeTick();
                      router.push("/sale");
                    }}
                  />
                </View>
              ) : null}
              {review ? (
                <View style={styles.runBlock}>
                  <Caption>That's the turf done for {review.year}.</Caption>
                  <Button
                    label="See the season"
                    height={44}
                    onPress={() => goReview(review.year)}
                  />
                </View>
              ) : null}
              <Button label="Carry on" variant="secondary" height={40} onPress={closeTick} />
            </View>
          ) : null}
        </Pane>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: "rgba(5,8,6,0.78)", zIndex: 100, elevation: 100 },
  centre: { flex: 1, justifyContent: "center", paddingHorizontal: space[5] },
  content: { gap: space[2] },
  lines: { minHeight: 60, gap: 4, marginTop: space[1] },
  actions: { gap: space[3], marginTop: space[2] },
  runBlock: { gap: 6 },
  buttons: { flexDirection: "row", gap: 8 },
});
