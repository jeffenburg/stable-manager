import { type BuildVerdict, VERDICT_WORDS } from "@stable/sim";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { formatShortDate } from "../../lib/format";
import { raceTitle, shortTrackName } from "../../lib/races";
import type { AimedRace } from "../../lib/targets";
import { Caption, colors, DisplayText, lines, type } from "../../ui";

export function verdictColour(v: BuildVerdict): string {
  return v === "on_course" ? colors.good : v === "tight" ? colors.warn : colors.bad;
}

/** A target of ours: the horse (or the race on its own profile), when and where, and the verdict. */
export function AimRow({
  aim,
  last,
  showHorse = true,
}: {
  aim: AimedRace;
  last: boolean;
  showHorse?: boolean;
}) {
  const router = useRouter();
  const { horse, race, track, date, build } = aim;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${horse.name}, aimed at ${raceTitle(race)}, ${VERDICT_WORDS[build.verdict]}`}
      onPress={() => router.push({ pathname: "/race/[id]", params: { id: race.id } })}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      {showHorse ? (
        <View style={styles.aim}>
          <DisplayText size={type.numberSm} weight={800} uppercase color={colors.accent}>
            Aim
          </DisplayText>
        </View>
      ) : null}
      <View style={styles.text}>
        <DisplayText size={type.numberMd} weight={700} numberOfLines={1}>
          {showHorse ? horse.name : raceTitle(race)}
        </DisplayText>
        <Caption numberOfLines={1}>
          {formatShortDate(date)} · {shortTrackName(track.name)}
          {showHorse ? ` · ${raceTitle(race)}` : ""} · {build.days_to_go}{" "}
          {build.days_to_go === 1 ? "day" : "days"}
        </Caption>
      </View>
      <DisplayText
        size={type.numberSm}
        weight={700}
        color={verdictColour(build.verdict)}
        align="right"
      >
        {VERDICT_WORDS[build.verdict]}
      </DisplayText>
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
  aim: { width: 28, alignItems: "center" },
  text: { flex: 1, minWidth: 0 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
});
