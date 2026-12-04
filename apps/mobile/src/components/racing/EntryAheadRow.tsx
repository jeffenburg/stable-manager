import { type SilksSpec, silksFor, type World } from "@stable/sim";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { formatShortDate } from "../../lib/format";
import { raceTitle, shortTrackName } from "../../lib/races";
import type { AheadRow } from "../../lib/season";
import { Caption, colors, DisplayText, Label, lines, type } from "../../ui";
import { Silks } from "../Silks";

/**
 * One entry, target or recent result of ours (DESIGN.md §14 "My entries" and Home; 4 Dec
 * 2026): the days to go in large type (or the placing once run), the silks, the horse and the
 * race, and the status only when it says something ("Entered" goes without saying). Opens the
 * pre-race screen on the day, the result once run, and the race card otherwise.
 */
export function EntryAheadRow({
  row,
  world,
  last,
}: {
  row: AheadRow;
  world: World;
  last: boolean;
}) {
  const router = useRouter();
  const spec = silksFor(world, row.horse);
  const ran = row.result !== null;
  const open = () => {
    const id = row.race.id;
    if (ran) router.push({ pathname: "/race/live/[id]", params: { id, mode: "result" } });
    else if (row.today && row.kind === "entry")
      router.push({ pathname: "/race/prerace/[id]", params: { id } });
    else router.push({ pathname: "/race/[id]", params: { id } });
  };
  const won = row.result?.position === 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.horse.name}, ${raceTitle(row.race)}`}
      onPress={open}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      <View style={styles.days}>
        {ran ? (
          <>
            <DisplayText
              size={22}
              weight={800}
              color={won ? colors.good : colors.text}
              align="center"
            >
              {ordinal(row.result?.position ?? 0)}
            </DisplayText>
            <Label align="center">of {row.result?.runners}</Label>
          </>
        ) : row.days === 0 ? (
          <DisplayText size={15} weight={800} color={colors.accent} align="center">
            TODAY
          </DisplayText>
        ) : (
          <>
            <DisplayText
              size={24}
              weight={800}
              color={row.days <= 2 ? colors.accent : colors.text}
              align="center"
            >
              {String(row.days)}
            </DisplayText>
            <Label align="center">{row.days === 1 ? "day" : "days"}</Label>
          </>
        )}
      </View>
      <View style={styles.silks}>
        {spec ? <Silks spec={spec as SilksSpec} size={26} framed={false} /> : null}
      </View>
      <View style={styles.text}>
        <DisplayText size={type.numberMd} weight={700} color={colors.accent} numberOfLines={1}>
          {row.horse.name}
        </DisplayText>
        <Caption numberOfLines={1}>
          {raceTitle(row.race)} · {shortTrackName(row.track.name)}
        </Caption>
        <Caption numberOfLines={1} color={colors.faint}>
          {formatShortDate(row.date)} · {row.race.off_time}
        </Caption>
      </View>
      {row.status && row.status !== "Entered" ? (
        <Caption
          color={row.kind === "aim" ? colors.accentBright : colors.textSoft}
          style={styles.status}
        >
          {row.status}
        </Caption>
      ) : null}
    </Pressable>
  );
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 60,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
  days: { width: 50, alignItems: "center" },
  silks: { width: 28, alignItems: "center" },
  text: { flex: 1, minWidth: 0 },
  status: { maxWidth: 92, textAlign: "right" },
});
