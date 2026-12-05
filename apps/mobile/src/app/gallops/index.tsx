import { Ionicons } from "@expo/vector-icons";
import { GALLOP, type GallopPace, type GallopTrip, gallopRoster } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  OptionPill,
  Pane,
  Screen,
  shadow,
  space,
  tapTarget,
  type,
} from "../../ui";

const PACES: ReadonlyArray<readonly [GallopPace, string]> = [
  ["canter", "They come up together; tells a little."],
  ["half_speed", "Some daylight between them; a fair read."],
  ["gallop", "Let down: the nearest thing to a race."],
];

/**
 * The gallops (DESIGN.md §6 "Watching your horses on the gallops"; 5 Dec 2026): pick two to
 * four of ours, the trip and the pace, and send them up the gallop to watch.
 */
export default function GallopsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const runGallop = useWorldStore((s) => s.runGallop);
  const roster = useMemo(() => (world ? gallopRoster(world) : []), [world]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [trip, setTrip] = useState<GallopTrip>(6);
  const [pace, setPace] = useState<GallopPace>("half_speed");
  if (!world) return null;
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/yard"));
  const toggle = (id: string) =>
    setChosen((c) =>
      c.includes(id) ? c.filter((x) => x !== id) : c.length >= GALLOP.maxHorses ? c : [...c, id],
    );
  const ready = chosen.length >= GALLOP.minHorses;
  const able = roster.filter((r) => r.problem === null).length;

  return (
    <Screen
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Button
            label={
              ready
                ? `Send ${chosen.length} up the gallop`
                : `Pick ${GALLOP.minHorses - chosen.length} more`
            }
            flex
            height={48}
            disabled={!ready}
            onPress={() => {
              if (runGallop(chosen, trip, pace)) router.replace("/gallops/watch");
              else showToast("They can't go together", "Try another pick");
            }}
          />
        </View>
      }
    >
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={close}
          hitSlop={8}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.flex}>
          <DisplayText
            size={13}
            weight={700}
            uppercase
            tracking={0.12}
            color={colors.accent}
            style={shadow.text}
          >
            First lot · watch them work
          </DisplayText>
          <DisplayText size={type.screenTitle} weight={800} uppercase style={shadow.text}>
            The gallops
          </DisplayText>
        </View>
      </View>

      <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
        <Label>
          Who goes · {chosen.length} of {GALLOP.maxHorses}
        </Label>
        <Caption>
          Two or three, worked together upsides, each in its own lane. Each can go once a week; it's
          a hard morning on top of their usual work.
        </Caption>
        {able < GALLOP.minHorses ? (
          <BodyText size={type.row} color={colors.textSoft}>
            Not enough horses fit to gallop today: it takes two.
          </BodyText>
        ) : null}
      </Pane>

      <Pane paddingVertical={2}>
        {roster.map(({ horse, problem }, i) => {
          const on = chosen.includes(horse.id);
          return (
            <Pressable
              key={horse.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: problem !== null }}
              disabled={problem !== null}
              onPress={() => toggle(horse.id)}
              style={[styles.row, i === roster.length - 1 && styles.last]}
            >
              <Ionicons
                name={on ? "checkbox" : "square-outline"}
                size={22}
                color={problem ? colors.faint : on ? colors.accent : colors.label}
              />
              <View style={styles.flex}>
                <BodyText weight={700} color={problem ? colors.muted : colors.text}>
                  {horse.name}
                </BodyText>
                <Caption>
                  {problem ??
                    `Fitness ${Math.round(horse.state.fitness)} · fatigue ${Math.round(horse.state.fatigue)}`}
                </Caption>
              </View>
            </Pressable>
          );
        })}
      </Pane>

      <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
        <Label>Up the gallop</Label>
        <View style={styles.pills}>
          {GALLOP.trips.map((t) => (
            <OptionPill
              key={t}
              label={`${t} furlongs`}
              selected={trip === t}
              onPress={() => setTrip(t)}
            />
          ))}
        </View>
        <Label>Pace</Label>
        <View style={styles.pills}>
          {PACES.map(([p]) => (
            <OptionPill
              key={p}
              label={GALLOP.pace[p].label}
              selected={pace === p}
              onPress={() => setPace(p)}
            />
          ))}
        </View>
        <Caption>{PACES.find(([p]) => p === pace)?.[1]}</Caption>
      </Pane>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 4 },
  back: {
    width: tapTarget,
    height: tapTarget,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -12,
  },
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: 6 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  last: { borderBottomWidth: 0 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
