import {
  formatDistance,
  type YearAheadHorse,
  type YearAheadRace,
  yearAheadView,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../components/PlayerHeader";
import { patternWord } from "../components/racing/PatternBadge";
import { formatDayMonth, formatMoneyCompact } from "../lib/format";
import { showToast } from "../state/toast-store";
import { useWorldStore } from "../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  lines,
  Pane,
  Pill,
  Screen,
  SectionHeader,
  shadow,
  type,
} from "../ui";

/**
 * The year ahead (DESIGN.md §6 "The winter, as the player lives it"; 7 Dec 2026, the user: the
 * note as one message was "a massive screen of text"). Opened from January's note: the spring's
 * big meetings with their dates, then each horse of ours with the race the yard has in mind and
 * Aim, and Aim them all at the foot.
 */
export default function YearAheadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const acceptYearAhead = useWorldStore((s) => s.acceptYearAhead);
  const view = useMemo(() => (world && id ? yearAheadView(world, id) : null), [world, id]);

  if (!world || !view) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Nothing planned yet.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const aimAll = () => {
    acceptYearAhead(id, undefined);
    showToast("Aimed for the spring", `${view.open} ${view.open === 1 ? "horse" : "horses"}`);
  };

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        view.open > 0 ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <Button label={`Aim them all · ${view.open}`} flex height={48} onPress={aimAll} />
          </View>
        ) : undefined
      }
    >
      <View>
        <DisplayText
          size={13}
          weight={700}
          uppercase
          tracking={0.12}
          color={colors.accent}
          style={shadow.text}
        >
          The year ahead
        </DisplayText>
        <DisplayText size={type.screenTitle} weight={800} uppercase style={shadow.text}>
          {view.year}
        </DisplayText>
      </View>

      <SectionHeader
        title="The spring"
        right={
          view.turf_start ? (
            <Caption style={shadow.text}>Turf from {formatDayMonth(view.turf_start)}</Caption>
          ) : undefined
        }
      />
      <Pane paddingVertical={4} paddingHorizontal={14}>
        {view.meetings.map((m, i) => (
          <View key={m.name} style={[styles.row, i < view.meetings.length - 1 && styles.divider]}>
            <View style={styles.flex}>
              <BodyText size={type.row} weight={600} numberOfLines={1}>
                {m.name.replace(/^The /, "")}
              </BodyText>
              <Caption numberOfLines={1}>{m.track}</Caption>
            </View>
            <DisplayText size={type.numberMd} weight={700} align="right">
              {m.first === m.last
                ? formatDayMonth(m.first)
                : `${formatDayMonth(m.first)} – ${formatDayMonth(m.last)}`}
            </DisplayText>
          </View>
        ))}
      </Pane>

      <SectionHeader title="Your horses" />
      <Pane paddingVertical={4} paddingHorizontal={14}>
        {view.horses.length === 0 ? (
          <BodyText color={colors.textSoft} style={styles.empty}>
            No horses in training yet.
          </BodyText>
        ) : null}
        {view.horses.map((h, i) => (
          <HorseRow
            key={h.horse_id}
            horse={h}
            last={i === view.horses.length - 1}
            onRace={(raceId) => router.push({ pathname: "/race/[id]", params: { id: raceId } })}
            onHorse={() => router.push({ pathname: "/horse/[id]", params: { id: h.horse_id } })}
            onAim={() => {
              acceptYearAhead(id, h.horse_id);
              showToast(`Aimed · ${h.name}`, h.suggested?.name);
            }}
          />
        ))}
      </Pane>
    </Screen>
  );
}

function raceWords(r: YearAheadRace): string {
  const level = patternWord(r.pattern_level) ?? `Class ${r.class}`;
  return `${level} · ${formatDistance(r.distance_f)} · ${formatMoneyCompact(r.prize_fund)}`;
}

function HorseRow({
  horse,
  last,
  onRace,
  onHorse,
  onAim,
}: {
  horse: YearAheadHorse;
  last: boolean;
  onRace: (raceId: string) => void;
  onHorse: () => void;
  onAim: () => void;
}) {
  const r = horse.suggested;
  return (
    <View style={[styles.horse, !last && styles.divider]}>
      <View style={styles.flex}>
        <Pressable accessibilityRole="button" onPress={onHorse} hitSlop={4}>
          <DisplayText size={type.numberMd} weight={800} uppercase numberOfLines={1}>
            {horse.name}
          </DisplayText>
        </Pressable>
        {r ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${r.name}, the race card`}
            onPress={() => onRace(r.race_id)}
          >
            <BodyText size={type.row} weight={600} numberOfLines={1}>
              {r.name}
            </BodyText>
            <Caption numberOfLines={1}>
              {r.track} · {formatDayMonth(r.date)} · {raceWords(r)}
            </Caption>
          </Pressable>
        ) : (
          <Caption>Nothing that suits yet: the yard will keep looking.</Caption>
        )}
        {horse.aimed_elsewhere ? (
          <Caption color={colors.faint} numberOfLines={1}>
            Aimed at the {horse.aimed_elsewhere.name} instead
          </Caption>
        ) : null}
      </View>
      {r ? (
        horse.aimed ? (
          <Pill label="Aimed" variant="accent" />
        ) : (
          <Button label="Aim" variant="secondary" height={36} onPress={onAim} />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  horse: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  divider: { borderBottomWidth: 1, borderBottomColor: lines.row },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  empty: { paddingVertical: 10 },
});
