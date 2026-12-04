import { silksFor } from "@stable/sim";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { formatShortDate } from "../../lib/format";
import { raceTitle, shortTrackName } from "../../lib/races";
import { runnerStateWords, type UpcomingRunner } from "../../lib/runners";
import { useWorldStore } from "../../state/world-store";
import { Caption, colors, DisplayText, lines, type } from "../../ui";
import { Silks } from "../Silks";
import { PATTERN_CODE } from "./PatternBadge";

/** Where a runner row leads: the result once run, the pre-race screen today, else the card. */
export function openRunner(router: ReturnType<typeof useRouter>, r: UpcomingRunner) {
  const id = r.race.id;
  if (r.state.kind === "result") {
    router.push({ pathname: "/race/live/[id]", params: { id, mode: "result" } });
  } else if (r.state.kind === "today") {
    router.push({ pathname: "/race/prerace/[id]", params: { id } });
  } else {
    router.push({ pathname: "/race/[id]", params: { id } });
  }
}

/** One of our runners: horse, then day, track, off time and race, with where it stands on the right. */
export function RunnerRow({
  runner,
  last,
  showDate = true,
  showHorse = true,
}: {
  runner: UpcomingRunner;
  last: boolean;
  showDate?: boolean;
  /** Off on the horse's own profile: the race leads and the silks are left out. */
  showHorse?: boolean;
}) {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const { horse, race, track, date, state } = runner;
  const silks = world ? silksFor(world, horse) : null;
  const tone =
    state.kind === "today"
      ? colors.accent
      : state.kind === "result"
        ? state.position === 1
          ? colors.good
          : colors.label
        : state.kind === "balloted"
          ? colors.faint
          : colors.textSoft;
  const withDate = showDate && state.kind !== "today" && state.kind !== "result";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${horse.name}, ${raceTitle(race)}, ${runnerStateWords(state)}`}
      onPress={() => openRunner(router, runner)}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      {silks && showHorse ? <Silks spec={silks} size={28} framed={false} /> : null}
      <View style={styles.rowText}>
        {showHorse ? (
          <>
            <DisplayText size={type.numberMd} weight={700} numberOfLines={1}>
              {horse.name}
            </DisplayText>
            <Caption numberOfLines={1}>
              {withDate ? `${formatShortDate(date)} · ` : ""}
              {shortTrackName(track.name)} {race.off_time} ·{" "}
              {race.pattern_level ? `${PATTERN_CODE[race.pattern_level]} ` : ""}
              {raceTitle(race)}
            </Caption>
          </>
        ) : (
          <>
            <DisplayText size={type.numberMd} weight={700} numberOfLines={1}>
              {raceTitle(race)}
            </DisplayText>
            <Caption numberOfLines={1}>
              {formatShortDate(date)} · {shortTrackName(track.name)} {race.off_time}
            </Caption>
          </>
        )}
      </View>
      {/* "Entered" goes without saying (4 Dec 2026); declared, balloted, today and results show. */}
      {state.kind === "entered" ? null : (
        <DisplayText size={type.numberSm} weight={700} color={tone} align="right">
          {runnerStateWords(state)}
        </DisplayText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  rowText: { flex: 1, minWidth: 0 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
