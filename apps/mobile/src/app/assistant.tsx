import { Ionicons } from "@expo/vector-icons";
import {
  type Horse,
  planOf,
  policyOf,
  REASON_WORDS,
  REGIMES,
  regimeIndex,
  regimeToday,
  type TrainingPolicy,
} from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../components/PlayerHeader";
import { yardHand, yardHandLine } from "../lib/staff";
import { usePlayerHorses, usePlayerStable } from "../state/selectors";
import { showToast } from "../state/toast-store";
import { useWorldStore } from "../state/world-store";
import {
  BodyText,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  OptionPill,
  Pane,
  Pill,
  Screen,
  SectionHeader,
  shadow,
  type,
} from "../ui";

const EASE_DAYS = [3, 4, 5, 6, 7] as const;
const FRESHNESS = [30, 35, 40, 45] as const;
const TARGETS = [80, 85, 90, 95] as const;

/**
 * The assistant trainer's screen (DESIGN.md §6 "The assistant trainer runs the yard", §14):
 * the standing rules he trains by, then every horse with today's regime, why, and whose
 * hands it is in.
 */
export default function AssistantScreen() {
  const handWorld = useWorldStore((s) => s.world);
  const hand = useMemo(() => (handWorld ? yardHand(handWorld) : null), [handWorld]);
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const setTrainingPolicy = useWorldStore((s) => s.setTrainingPolicy);
  const setPlanMode = useWorldStore((s) => s.setPlanMode);
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  const index = useMemo(() => (world ? regimeIndex(world, world.current_date) : null), [world]);
  if (!world || !stable || !index) return null;
  const policy = policyOf(stable);
  const set = (patch: Partial<TrainingPolicy>) => setTrainingPolicy({ ...policy, ...patch });
  // A yearling has no regime for the assistant to run until it is broken in.
  const inTraining = horses.filter((h) => h.status !== "retired" && h.status !== "yearling");

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/office"))}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleText}>
          <DisplayText
            size={type.screenTitle}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            The assistant
          </DisplayText>
          {hand ? (
            <Caption color={colors.textSoft} style={shadow.text}>
              {yardHandLine(hand)}
            </Caption>
          ) : null}
          <Caption style={shadow.text}>
            {hand ? hand.first : "The assistant"} sets the regimes by your rules. Change a horse's
            regime by hand and it is yours until you hand it back.
          </Caption>
        </View>
      </View>

      <SectionHeader title="Standing rules" />
      <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.rules}>
        <Rule label="Easy after a run" hint="Days of easy work after every race, your horses too.">
          <OptionPill
            label="Off"
            selected={!policy.ease_after_run}
            onPress={() => set({ ease_after_run: false })}
          />
          {EASE_DAYS.map((d) => (
            <OptionPill
              key={d}
              label={`${d} days`}
              selected={policy.ease_after_run && policy.ease_days === d}
              onPress={() => set({ ease_after_run: true, ease_days: d })}
            />
          ))}
        </Rule>
        <Rule label="Freshness floor" hint="Below this a horse gets an easy week.">
          {FRESHNESS.map((f) => (
            <OptionPill
              key={f}
              label={String(f)}
              selected={policy.min_freshness === f}
              onPress={() => set({ min_freshness: f })}
            />
          ))}
        </Rule>
        <Rule
          label="Fit for a run at"
          hint="The fitness he works a horse toward when it is entered."
        >
          {TARGETS.map((t) => (
            <OptionPill
              key={t}
              label={String(t)}
              selected={policy.target_fitness === t}
              onPress={() => set({ target_fitness: t })}
            />
          ))}
        </Rule>
        <Rule
          label="Strong work"
          hint="Two gallops a week to get a backward horse fit in time; harder on legs."
        >
          <OptionPill
            label="Never"
            selected={!policy.strong_work}
            onPress={() => set({ strong_work: false })}
          />
          <OptionPill
            label="When needed"
            selected={policy.strong_work}
            onPress={() => set({ strong_work: true })}
          />
        </Rule>
        <Rule label="Idle horses" hint="A horse with no run coming and fitness under 55.">
          <OptionPill
            label="Tick over"
            selected={!policy.forward_idle}
            onPress={() => set({ forward_idle: false })}
          />
          <OptionPill
            label="Bring forward"
            selected={policy.forward_idle}
            onPress={() => set({ forward_idle: true })}
          />
        </Rule>
      </Pane>

      <SectionHeader
        title="Horses"
        right={
          <Caption>{`${inTraining.filter((h) => planOf(h).mode === "assistant").length} of ${inTraining.length} with ${hand?.first ?? "the assistant"}`}</Caption>
        }
      />
      <Pane paddingVertical={2} paddingHorizontal={12}>
        {inTraining.map((h, i) => (
          <HorseRow
            key={h.id}
            horse={h}
            last={i === inTraining.length - 1}
            index={index}
            onOpen={() => router.push(`/horse/${h.id}`)}
            onFlip={() => {
              const next = planOf(h).mode === "assistant" ? "manual" : "assistant";
              setPlanMode(h.id, next);
              showToast(next === "assistant" ? "With the assistant" : "In your hands", h.name);
            }}
          />
        ))}
        {inTraining.length === 0 ? (
          <Caption style={styles.empty}>No horses in training.</Caption>
        ) : null}
      </Pane>
    </Screen>
  );
}

function Rule({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.rule}>
      <Label>{label}</Label>
      <View style={styles.pills}>{children}</View>
      <Caption>{hint}</Caption>
    </View>
  );
}

function HorseRow({
  horse,
  last,
  index,
  onOpen,
  onFlip,
}: {
  horse: Horse;
  last: boolean;
  index: ReturnType<typeof regimeIndex>;
  onOpen: () => void;
  onFlip: () => void;
}) {
  const world = useWorldStore((s) => s.world);
  if (!world) return null;
  const today = regimeToday(horse, world, world.current_date, index);
  const spec = REGIMES[today.regime.kind];
  const assisted = planOf(horse).mode === "assistant";
  return (
    <View style={[styles.row, last && styles.last]}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.rowMain}>
        <Pill
          label={spec.code}
          variant={spec.work ? "accent" : "dark"}
          color={today.regime.kind === "box_rest" ? colors.bad : undefined}
        />
        <View style={styles.flex}>
          <BodyText weight={600} numberOfLines={1}>
            {horse.name}
          </BodyText>
          <Caption numberOfLines={1}>
            {spec.label} · {REASON_WORDS[today.reason]}
          </Caption>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={assisted ? "Take into your hands" : "Hand to the assistant"}
        onPress={onFlip}
        hitSlop={6}
      >
        <Pill label={assisted ? "Assistant" : "You"} variant={assisted ? "glass" : "accent"} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 4, paddingVertical: 6 },
  back: { paddingVertical: 4, paddingRight: 4 },
  titleText: { flex: 1, gap: 2 },
  rules: { gap: 14 },
  rule: { gap: 6 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  last: { borderBottomWidth: 0 },
  flex: { flex: 1, minWidth: 0 },
  empty: { paddingVertical: 10 },
});
