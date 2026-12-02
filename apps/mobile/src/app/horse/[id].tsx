import { Ionicons } from "@expo/vector-icons";
import { coatColour, ownerSilks, racingAge, TYPE_CODE_LABEL } from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  FinanceTab,
  FormTab,
  ProfileTab,
  StaffTab,
  TrainingTab,
} from "../../components/horse/HorseTabs";
import { Silks } from "../../components/horse/Silks";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoneyCompact } from "../../lib/format";
import { flatMark, ownerName, typeCode } from "../../lib/horse";
import { STATUS_LABEL } from "../../lib/perceived";
import { usePlayerStable } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  colors,
  DisplayText,
  HeadlineStrip,
  Pane,
  Pill,
  Screen,
  shadow,
  space,
  TabStrip,
  type,
} from "../../ui";

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "form", label: "Form" },
  { key: "training", label: "Training" },
  { key: "staff", label: "Staff" },
  { key: "finance", label: "Finance" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/** The horse profile: the most-used screen in the game (DESIGN.md §14). */
export default function HorseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const horse = useMemo(() => world?.horses.find((h) => h.id === id) ?? null, [world, id]);
  const [tab, setTab] = useState<Tab>("profile");

  if (!world || !stable || !horse) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Horse not found.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const age = racingAge(horse.dob, world.current_date);
  const code = typeCode(horse);
  const mark = flatMark(horse);
  const record = horse.state.handicap_marks.find(
    (m) => m.jurisdiction === "GB" && m.code === "flat",
  );
  const silks = ownerSilks(horse.owner_id);

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Button label="Find a race" flex onPress={() => router.push("/(tabs)/racing")} />
          <Button label="Vet check" variant="secondary" flex disabled />
        </View>
      }
    >
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to yard"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleText}>
          <DisplayText
            size={type.horseName}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            {horse.name}
          </DisplayText>
          <BodyText size={type.row} color={colors.textSoft} style={[shadow.text, styles.subtitle]}>
            {age}yo {coatColour(horse.id)} {horse.sex} · {horse.sire_text} × {horse.dam_text} ·{" "}
            {ownerName(world, horse)}
          </BodyText>
          <View style={styles.pills}>
            <Pill label={TYPE_CODE_LABEL[code]} variant="accent" />
            <Pill label={STATUS_LABEL[horse.status]} variant="glass" />
            {horse.headgear.length > 0 ? (
              <Pill label={horse.headgear.join(" · ")} variant="dark" />
            ) : null}
          </View>
        </View>
        <Silks silks={silks} />
      </View>

      <HeadlineStrip
        items={[
          { value: mark === null ? "—" : String(mark), label: "Mark", color: colors.accent },
          { value: String(Math.round(horse.state.fitness)), label: "Fitness" },
          { value: `${record?.runs_count ?? 0} · ${record?.wins ?? 0}`, label: "Runs · Wins" },
          { value: formatMoneyCompact(0), label: "Won" },
          { value: formatMoneyCompact(horse.value), label: "Value" },
        ]}
      />

      <TabStrip items={TABS} value={tab} onChange={setTab} />

      {tab === "profile" ? <ProfileTab horse={horse} /> : null}
      {tab === "form" ? <FormTab /> : null}
      {tab === "training" ? <TrainingTab horse={horse} /> : null}
      {tab === "staff" ? <StaffTab horse={horse} world={world} stable={stable} /> : null}
      {tab === "finance" ? <FinanceTab horse={horse} stable={stable} /> : null}
      <View style={{ height: space[2] }} />
    </Screen>
  );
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
  subtitle: { marginTop: 5 },
  pills: { flexDirection: "row", gap: 6, marginTop: 8, flexWrap: "wrap" },
  footer: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: space[4],
    paddingTop: space[2],
  },
});
