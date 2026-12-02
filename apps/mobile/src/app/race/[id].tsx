import { Ionicons } from "@expo/vector-icons";
import { isEligible } from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatDayMonth, formatMoney, formatMoneyCompact, formatShortDate } from "../../lib/format";
import { ageSex, flatMark, typeCode } from "../../lib/horse";
import {
  conditionsLine,
  distanceLabel,
  prizeBreakdown,
  raceTitle,
  shortTrackName,
} from "../../lib/races";
import { usePlayerHorses } from "../../state/selectors";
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
  NumberText,
  Pane,
  Screen,
  SectionHeader,
  shadow,
  space,
  type,
} from "../../ui";

const SURFACE_LABEL = {
  turf: "Turf",
  polytrack: "Polytrack",
  tapeta: "Tapeta",
  fibresand: "Fibresand",
  dirt: "Dirt",
} as const;

/** Race detail: conditions, the course, the prize breakdown and which of our horses could run. */
export default function RaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const horses = usePlayerHorses();

  const data = useMemo(() => {
    if (!world) return null;
    const race = world.races.find((r) => r.id === id);
    if (!race) return null;
    const fixture = world.fixtures.find((f) => f.id === race.fixture_id);
    const track = world.tracks.find((t) => t.id === race.track_id);
    const course = track?.courses.find((c) => c.id === race.course_id);
    const jurisdiction = world.jurisdictions.find((j) => j.code === track?.jurisdiction);
    if (!fixture || !track || !course || !jurisdiction) return null;
    const eligibility = horses.map((h) => ({
      horse: h,
      result: isEligible(h, race, { raceDate: fixture.date }),
    }));
    return { race, fixture, track, course, jurisdiction, eligibility };
  }, [world, id, horses]);

  if (!world || !data) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Race not found.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const { race, fixture, track, course, jurisdiction, eligibility } = data;
  const prizes = prizeBreakdown(race.prize_fund, jurisdiction.rules.prize_distribution);
  const drawNote = course.draw_bias.find((d) => d.distance_f === race.distance_f);
  const eligibleCount = eligibility.filter((e) => e.result.eligible).length;

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Button label="Enter a horse" flex disabled />
        </View>
      }
    >
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to race finder"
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
          >
            {formatShortDate(fixture.date)} · {race.off_time} · {shortTrackName(track.name)}
          </DisplayText>
          <DisplayText
            size={type.screenTitleLong}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            {raceTitle(race)}
          </DisplayText>
          <BodyText size={type.row} color={colors.textSoft} style={[shadow.text, styles.subtitle]}>
            {conditionsLine(race)} · {formatMoney(race.prize_fund)} · entries close{" "}
            {formatDayMonth(race.entries_close_at)}
          </BodyText>
        </View>
      </View>

      <HeadlineStrip
        items={[
          { value: distanceLabel(race), label: course.name },
          { value: SURFACE_LABEL[course.surface], label: course.handedness },
          { value: formatMoneyCompact(prizes[0]?.amount ?? 0), label: "To the winner" },
          {
            value: String(eligibleCount),
            label: "Ours eligible",
            color: eligibleCount > 0 ? colors.accent : undefined,
          },
        ]}
      />

      <Pane paddingVertical={9} paddingHorizontal={12} leftBorder={colors.good}>
        <BodyText size={12} color={colors.textSoft}>
          <DisplayText size={13} weight={700} uppercase tracking={0.05}>
            Course{" "}
          </DisplayText>
          {describeCourse(course.handedness, course.straight_length_f, track.topography)}
          {drawNote && drawNote.favours !== "none"
            ? ` Draw: ${drawNote.favours} numbers favoured over this trip (about ${drawNote.lb} lb).`
            : drawNote
              ? " Draw bias depends on the ground and the rail."
              : ""}
        </BodyText>
      </Pane>

      <SectionHeader title="Your horses" />
      <Pane>
        {eligibility.length === 0 ? (
          <View style={styles.empty}>
            <BodyText color={colors.muted}>No horses in the yard.</BodyText>
          </View>
        ) : null}
        {eligibility.map(({ horse, result }, i) => (
          <Pressable
            key={horse.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/horse/[id]", params: { id: horse.id } })}
            android_ripple={{ color: "rgba(255,255,255,0.08)" }}
            style={[styles.row, i === eligibility.length - 1 && styles.last]}
          >
            <View style={styles.text}>
              <DisplayText size={type.numberMd} weight={700} numberOfLines={1}>
                {horse.name}
              </DisplayText>
              <Caption numberOfLines={2}>
                {ageSex(horse, world.current_date)} · {typeCode(horse)}
                {result.eligible ? "" : ` · ${result.reasons.join(", ")}`}
              </Caption>
            </View>
            <NumberText value={flatMark(horse)} size={type.numberMd} style={{ width: 30 }} />
            <DisplayText
              size={type.numberSm}
              weight={700}
              color={result.eligible ? colors.good : colors.faint}
              align="right"
              style={{ width: 64 }}
            >
              {result.eligible ? "Eligible" : "No"}
            </DisplayText>
          </Pressable>
        ))}
      </Pane>

      <SectionHeader title="Prize money" />
      <Pane paddingVertical={6} paddingHorizontal={14}>
        {prizes.map((p, i) => (
          <View key={p.place} style={[styles.kv, i < prizes.length - 1 && styles.kvDivider]}>
            <BodyText size={type.row} color={colors.label}>
              {p.place}
            </BodyText>
            <DisplayText size={type.numberMd} weight={700}>
              {formatMoney(p.amount)}
            </DisplayText>
          </View>
        ))}
        <View style={styles.kv}>
          <Label>Trainer 10% · jockey 7% deducted from each share</Label>
        </View>
      </Pane>
      <View style={{ height: space[2] }} />
    </Screen>
  );
}

function describeCourse(
  handedness: "left" | "right" | "straight",
  straightF: number,
  topography: readonly string[],
): string {
  const hand =
    handedness === "straight"
      ? "Straight course"
      : `${handedness === "left" ? "Left" : "Right"}-handed`;
  const straight =
    handedness === "straight"
      ? ""
      : `, ${straightF % 1 === 0 ? straightF : straightF.toFixed(1)}f home straight`;
  const topo = topography.length ? `; ${topography.join(", ").replace(/_/g, " ")}.` : ".";
  return `${hand}${straight}${topo}`;
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  back: {
    width: 44,
    height: 44,
    marginLeft: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  titleText: { flex: 1, minWidth: 0 },
  subtitle: { marginTop: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  text: { flex: 1, minWidth: 0 },
  last: { borderBottomWidth: 0 },
  empty: { padding: 14 },
  kv: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 7,
  },
  kvDivider: { borderBottomWidth: 1, borderBottomColor: lines.row },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
