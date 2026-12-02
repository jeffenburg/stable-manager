import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  AttributeTable,
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  ListRow,
  NumberText,
  Pane,
  Pill,
  Screen,
  SectionHeader,
  StatBar,
  shadow,
  space,
  TabStrip,
  type,
} from "../ui";

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "form", label: "Form" },
  { key: "training", label: "Training" },
  { key: "staff", label: "Staff" },
  { key: "finance", label: "Finance" },
] as const;

/**
 * Component gallery, reachable from the dev screen. Sample values only; this
 * is for checking the design system on a real phone, not game data.
 */
export default function UiGallery() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("profile");

  return (
    <Screen bottomInset>
      <Link href="/dev" style={styles.back}>
        <BodyText color={colors.accent} weight={600}>
          ‹ Dev
        </BodyText>
      </Link>
      <View style={styles.titleRow}>
        <DisplayText
          size={type.screenTitle}
          weight={800}
          uppercase
          tracking={0.01}
          style={shadow.text}
        >
          UI Gallery
        </DisplayText>
        <View style={styles.titleRight}>
          <NumberText value={14} size={type.headline} />
          <DisplayText size={type.sectionTab} color={colors.label}>
            {" / 16 boxes"}
          </DisplayText>
        </View>
      </View>

      <TabStrip items={TABS} value={tab} onChange={setTab} />

      <HeadlineStrip
        items={[
          { value: "68", label: "Mark", color: colors.accent },
          { value: "74", label: "Fitness" },
          { value: "3 · 1", label: "Runs · Wins" },
          { value: "£6.8k", label: "Won" },
          { value: "£24k", label: "Value" },
        ]}
      />

      <SectionHeader title="Attribute table" />
      <AttributeTable
        items={[
          { label: "Speed", value: 71 },
          { label: "Acceleration", value: 67 },
          { label: "Cruising", value: 62 },
          { label: "Stamina", value: 57 },
          { label: "Constitution", value: 55 },
          { label: "Stalls", value: 76 },
          { label: "Soundness", value: 73 },
          { label: "Courage", value: 64 },
          { label: "Balance", value: 60 },
          { label: "Temperament", value: null },
        ]}
      />

      <SectionHeader title="Pills" />
      <View style={styles.pills}>
        <Pill label="Sprinter-miler" variant="accent" />
        <Pill label="In training" variant="glass" />
        <Pill label="Runs Sat" variant="dark" />
      </View>

      <SectionHeader title="Stat bars" />
      <Pane padding={14} contentStyle={styles.bars}>
        <View style={styles.barCell}>
          <StatBar label="Fitness" value={74} />
        </View>
        <View style={styles.barCell}>
          <StatBar label="Fatigue" value={22} color={colors.good} />
        </View>
        <View style={styles.barCell}>
          <StatBar label="Freshness" value={81} color={colors.good} />
        </View>
        <View style={styles.barCell}>
          <StatBar label="Wellbeing" value={88} color={colors.good} />
        </View>
      </Pane>

      <SectionHeader title="List rows" />
      <Pane>
        <ListRow
          title="Velvet Ember"
          right={<NumberText value={74} band />}
          chevron
          onPress={() => undefined}
        />
        <ListRow
          title="Nereid"
          subtitle="5 g · stayer · ran 11 Jun"
          right={<NumberText value={88} band />}
          chevron
          onPress={() => undefined}
        />
        <ListRow
          title="Our horse, tinted"
          highlighted
          right={<Pill label="Sat 7f" variant="accent" />}
        />
        <ListRow title="Last row, no hairline" last right={<NumberText value={null} />} />
      </Pane>

      <SectionHeader title="Staff quote" />
      <Pane padding={14} leftBorder={colors.accent}>
        <BodyText italic>
          "Smart out of the stalls and plenty of toe. Wants quick ground. I'd not be rushing her up
          to a mile yet."
        </BodyText>
        <Caption style={{ marginTop: 4 }}>Tom Maguire, assistant trainer</Caption>
      </Pane>

      <SectionHeader title="Buttons" />
      <View style={styles.buttons}>
        <Button label="Find a race" flex onPress={() => undefined} />
        <Button label="Vet check" variant="secondary" flex onPress={() => undefined} />
      </View>
      <View style={styles.buttons}>
        <Button
          square
          accessibilityLabel="Continue to the next day"
          icon={<Ionicons name="play" size={18} color={colors.onAccent} />}
          onPress={() => undefined}
        />
        <Button label="Disabled" disabled flex />
      </View>
      <View style={{ height: space[6] }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", paddingVertical: 6 },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  titleRight: { flexDirection: "row", alignItems: "baseline" },
  pills: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  bars: { flexDirection: "row", flexWrap: "wrap", rowGap: 12, columnGap: 18 },
  barCell: { width: "45%" },
  buttons: { flexDirection: "row", gap: 8 },
});
