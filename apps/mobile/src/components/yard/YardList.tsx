import type { Horse, World } from "@stable/sim";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { ageSex, flatMark, nextRun, typeCode } from "../../lib/horse";
import {
  BodyText,
  bandColor,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  NumberText,
  Pane,
  type,
} from "../../ui";

const COL = { age: 28, type: 28, mark: 28, fit: 28, ftg: 28, next: 62 } as const;

/** The Yard table: header row plus one 40px row per horse, all in one panel. */
export function YardList({ horses, world }: { horses: readonly Horse[]; world: World }) {
  const router = useRouter();
  return (
    <Pane>
      <View style={styles.header}>
        <Label style={styles.grow}>Horse</Label>
        <Label style={{ width: COL.age }} align="center">
          Age
        </Label>
        <Label style={{ width: COL.type }} align="center">
          Type
        </Label>
        <Label style={{ width: COL.mark }} align="right">
          Mark
        </Label>
        <Label style={{ width: COL.fit }} align="right">
          Fit
        </Label>
        <Label style={{ width: COL.ftg }} align="right">
          Ftg
        </Label>
        <Label style={{ width: COL.next }} align="right">
          Next
        </Label>
      </View>
      {horses.map((horse, i) => (
        <YardRow
          key={horse.id}
          horse={horse}
          world={world}
          last={i === horses.length - 1}
          onPress={() => router.push({ pathname: "/horse/[id]", params: { id: horse.id } })}
        />
      ))}
      {horses.length === 0 ? (
        <View style={styles.empty}>
          <BodyText color={colors.muted}>No horses in the yard.</BodyText>
        </View>
      ) : null}
    </Pane>
  );
}

function YardRow({
  horse,
  world,
  last,
  onPress,
}: {
  horse: Horse;
  world: World;
  last: boolean;
  onPress: () => void;
}) {
  const currentDate = world.current_date;
  const mark = flatMark(horse);
  const fitness = Math.round(horse.state.fitness);
  const fatigue = Math.round(horse.state.fatigue);
  const next = nextRun(horse, world);
  const nextColor =
    next.kind === "today"
      ? colors.accent
      : next.kind === "injured"
        ? colors.bad
        : next.kind === "ran"
          ? colors.muted
          : colors.label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${horse.name}, ${ageSex(horse, currentDate)}, mark ${mark ?? "none"}, fitness ${fitness}`}
      onPress={onPress}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, last && styles.last]}
    >
      <BodyText weight={600} numberOfLines={1} style={styles.grow}>
        {horse.name}
      </BodyText>
      <Caption style={{ width: COL.age }} align="center">
        {ageSex(horse, currentDate)}
      </Caption>
      <Caption style={{ width: COL.type }} align="center">
        {typeCode(horse)}
      </Caption>
      <NumberText value={mark} size={type.numberMd} style={{ width: COL.mark }} />
      <NumberText
        value={fitness}
        size={type.numberMd}
        color={bandColor(fitness)}
        style={{ width: COL.fit }}
      />
      <NumberText
        value={fatigue}
        size={type.numberMd}
        color={fatigue >= 70 ? colors.bad : fatigue >= 40 ? colors.warn : colors.good}
        style={{ width: COL.ftg }}
      />
      <DisplayText
        size={next.kind === "ran" ? type.row : type.body}
        weight={700}
        color={nextColor}
        align="right"
        numberOfLines={1}
        style={{ width: COL.next }}
      >
        {next.text}
      </DisplayText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 26,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.strip,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  grow: { flex: 1, minWidth: 0 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
  empty: { padding: 14 },
});
