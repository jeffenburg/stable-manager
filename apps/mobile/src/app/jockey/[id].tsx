import { Ionicons } from "@expo/vector-icons";
import { JOCKEYS, type Jockey, jockeyStars, overallStars } from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { RetainSheet } from "../../components/office/RetainSheet";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoney, formatShortDate } from "../../lib/format";
import {
  jockeyHeader,
  jockeyRecordView,
  ridesWithUs,
  STAR_LABEL,
  strengthsWords,
} from "../../lib/jockey-page";
import { stonesPounds } from "../../lib/jockeys";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  Pane,
  Screen,
  SectionHeader,
  StarRating,
  shadow,
  space,
  TabStrip,
  type,
} from "../../ui";

type Tab = "profile" | "record" | "withus";
const TABS = [
  { key: "profile", label: "Profile" },
  { key: "record", label: "Record" },
  { key: "withus", label: "With us" },
] as const;

/**
 * A jockey's page (DESIGN.md §9 "The jockeys", screens; brief 6.8 §6, 5 Dec 2026): the header
 * (claim, weight, age, first-call yard, the relationship with us, any ban or injury), Follow and
 * Retain, and three tabs: Profile (stars and strengths in words), Record (this season and last,
 * by course and distance, the big races) and With us.
 */
export default function JockeyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const toggleFollow = useWorldStore((s) => s.toggleFollowJockey);
  const [tab, setTab] = useState<Tab>("profile");
  const [retaining, setRetaining] = useState(false);
  const j = world?.people.find((p): p is Jockey => p.role === "jockey" && p.id === id);
  const record = useMemo(() => (world && j ? jockeyRecordView(world, j) : null), [world, j]);
  if (!world || !j || !record) return null;
  const head = jockeyHeader(world, j);
  const stars = jockeyStars(world, j);
  const followed = (world.player?.following_jockeys ?? []).includes(j.id);
  const withUs = ridesWithUs(world, j);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/office"));
  const line = (
    label: string,
    r: { rides: number; wins: number; strike_rate: number; prize: number },
  ) =>
    `${label}: ${r.wins} from ${r.rides}${r.rides > 0 ? ` (${r.strike_rate}%)` : ""} · ${formatMoney(r.prize)}`;

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <Pressable accessibilityRole="button" onPress={close} style={styles.back} hitSlop={8}>
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Caption color={colors.accent}>Back</Caption>
      </Pressable>
      <View style={styles.head}>
        <View style={styles.flex}>
          <DisplayText
            size={type.screenTitle}
            weight={800}
            uppercase
            style={shadow.text}
            numberOfLines={1}
          >
            {j.first_name} {j.last_name}
          </DisplayText>
          <Caption style={shadow.text}>
            {head.standing}
            {j.attributes.claim > 0 ? ` · claims ${j.attributes.claim} lb` : ""} · rides at{" "}
            {stonesPounds(j.attributes.riding_weight)} · {head.age}
          </Caption>
          <Caption style={shadow.text}>
            {head.firstCall ? `First call: ${head.firstCall} · ` : "Freelance · "}With us:{" "}
            {head.relationship}
          </Caption>
          {head.out ? <Caption color={colors.warn}>{head.out}</Caption> : null}
        </View>
        <StarRating value={overallStars(stars)} size={16} label={j.last_name} />
      </View>
      <View style={styles.buttons}>
        <Button
          label={followed ? "Following ✓" : "Follow"}
          variant="secondary"
          flex
          height={40}
          onPress={() => {
            toggleFollow(j.id);
            showToast(followed ? "Unfollowed" : "Following", j.last_name);
          }}
        />
        <Button
          label="Retain…"
          variant="secondary"
          flex
          height={40}
          onPress={() => setRetaining(true)}
        />
      </View>
      <TabStrip items={TABS} value={tab} onChange={setTab} />

      {tab === "profile" ? (
        <>
          <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
            <BodyText italic>{strengthsWords(world, j)}</BodyText>
            {JOCKEYS.starred.map((k) => (
              <View key={k} style={styles.starRow}>
                <Caption style={styles.flex}>{STAR_LABEL[k]}</Caption>
                <StarRating value={stars[k]} size={13} label={STAR_LABEL[k]} />
              </View>
            ))}
          </Pane>
          <Caption>
            Stars are the yard's read: close from the start, closer each time {j.last_name} rides
            for us.
          </Caption>
        </>
      ) : null}

      {tab === "record" ? (
        <>
          <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
            <BodyText size={type.row}>{line("This season", record.thisSeason)}</BodyText>
            <BodyText size={type.row} color={colors.textSoft}>
              {line("Last season", record.lastSeason)}
            </BodyText>
            <Caption>Career winners: {j.career_wins}</Caption>
          </Pane>
          <SectionHeader title="By course" />
          <Pane paddingHorizontal={14} paddingVertical={10} contentStyle={styles.gap}>
            {record.byCourse.length === 0 ? <Caption>No rides yet.</Caption> : null}
            {record.byCourse.map((t) => (
              <View key={t.key} style={styles.starRow}>
                <BodyText size={type.row} style={styles.flex}>
                  {t.key}
                </BodyText>
                <Caption>
                  {t.wins} from {t.rides}
                </Caption>
              </View>
            ))}
          </Pane>
          <SectionHeader title="By distance" />
          <Pane paddingHorizontal={14} paddingVertical={10} contentStyle={styles.gap}>
            {record.byDistance.length === 0 ? <Caption>No rides yet.</Caption> : null}
            {record.byDistance.map((t) => (
              <View key={t.key} style={styles.starRow}>
                <BodyText size={type.row} style={styles.flex}>
                  {t.key}
                </BodyText>
                <Caption>
                  {t.wins} from {t.rides}
                </Caption>
              </View>
            ))}
          </Pane>
          {record.bigWins.length > 0 ? (
            <>
              <SectionHeader title="Big races won" />
              <Pane paddingHorizontal={14} paddingVertical={10} contentStyle={styles.gap}>
                {record.bigWins.map((b) => (
                  <Caption key={b.id}>
                    {formatShortDate(b.date)} · {b.race} · {b.horse}
                  </Caption>
                ))}
              </Pane>
            </>
          ) : null}
        </>
      ) : null}

      {tab === "withus" ? (
        <Pane paddingHorizontal={14} paddingVertical={10} contentStyle={styles.gap}>
          {withUs.length === 0 ? (
            <Caption>{j.last_name} hasn't ridden for us yet.</Caption>
          ) : (
            withUs.map((r) => (
              <View key={r.id} style={styles.ride}>
                <Label>
                  {formatShortDate(r.date)} · {r.track} · {r.place}
                </Label>
                <BodyText size={type.row} weight={700}>
                  {r.horse}
                </BodyText>
                <Caption>
                  {r.race}
                  {r.phrase ? ` · ${r.phrase}` : ""}
                </Caption>
              </View>
            ))
          )}
        </Pane>
      ) : null}
      <View style={{ height: space[2] }} />
      {retaining ? <RetainSheet jockey={j} visible onClose={() => setRetaining(false)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    alignSelf: "flex-start",
    paddingTop: 4,
  },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  buttons: { flexDirection: "row", gap: 8 },
  gap: { gap: 6 },
  starRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  ride: { gap: 1, paddingVertical: 4 },
});
