import { Ionicons } from "@expo/vector-icons";
import { reviewOf, type SeasonReview, type YearNumbers } from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatShortDate } from "../../lib/format";
import {
  deltaWords,
  nextTierWords,
  ordinal,
  pounds,
  reputationWords,
  standingWords,
  TIER_WORDS,
  tierChangeWords,
} from "../../lib/review";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  ListRow,
  Pane,
  Screen,
  shadow,
  space,
  tapTarget,
  type,
} from "../../ui";

/**
 * The turf season's review (DESIGN.md §14 "Brief 6.4 screens"; built 5 Dec 2026): the year
 * large, then the panels one after another: the numbers against last year, the best day and
 * the best horse, the table and the reputation, the owners, the storylines, next season.
 */
export default function SeasonReviewScreen() {
  const { year } = useLocalSearchParams<{ year: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const reduced = useReducedMotion();
  const review = world ? reviewOf(world, Number(year)) : null;
  if (!world || !review) return null;
  const name = (id: string) => world.horses.find((h) => h.id === id)?.name ?? "—";
  const fixtures = new Map(world.fixtures.map((f) => [f.id, f.date]));
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)"));

  // Each panel rises in after the one before: a little ceremony, never a wait.
  let step = 0;
  const rise = (children: ReactNode) => (
    <Animated.View
      key={step}
      entering={reduced ? undefined : FadeInDown.delay(150 + step++ * 140).duration(320)}
    >
      {children}
    </Animated.View>
  );

  return (
    <Screen
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Button label="On to the winter" flex height={48} onPress={close} />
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
        <View>
          <DisplayText
            size={13}
            weight={700}
            uppercase
            tracking={0.12}
            color={colors.accent}
            style={shadow.text}
          >
            The turf season · {formatShortDate(review.date)}
          </DisplayText>
          <DisplayText size={52} weight={800} tracking={0.01} style={shadow.text}>
            {review.year}
          </DisplayText>
        </View>
      </View>

      {rise(<Numbers review={review} />)}

      {review.best_day || review.best_horse
        ? rise(
            <Pane paddingVertical={2}>
              {review.best_day ? (
                <ListRow
                  title={TIER_WORDS[review.best_day.tier]}
                  subtitle={review.best_day.words}
                  chevron
                  last={!review.best_horse}
                  onPress={() =>
                    router.push({
                      pathname: "/race/live/[id]",
                      params: { id: review.best_day?.race_id ?? "", mode: "result" },
                    })
                  }
                />
              ) : null}
              {review.best_horse ? (
                <ListRow
                  title={`Horse of the year: ${review.best_horse.name}`}
                  subtitle={review.best_horse.line}
                  chevron
                  last
                  onPress={() => router.push(`/horse/${review.best_horse?.horse_id}`)}
                />
              ) : null}
            </Pane>,
          )
        : null}

      {rise(
        <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
          <Label>The trainers' table</Label>
          <DisplayText size={type.headline} weight={800}>
            {ordinal(review.table.position)} of {review.table.of}
          </DisplayText>
          <Caption>
            {review.table.position === 1
              ? "Champion trainer on the turf."
              : `${review.table.leader} lead the way with ${pounds(review.table.leader_prize)}.`}
          </Caption>
          {review.tier ? (
            <View style={styles.tier}>
              <Label>Licence</Label>
              <DisplayText size={type.headline} weight={800} color={colors.accent}>
                {tierChangeWords(review.tier)}
              </DisplayText>
              <Caption>{standingWords(review.tier)}</Caption>
              <Caption color={colors.muted}>
                {nextTierWords(review.tier.tier, review.tier.of)}
              </Caption>
            </View>
          ) : null}
          <BodyText size={type.row} color={colors.textSoft}>
            {reputationWords(review)}.
          </BodyText>
        </Pane>,
      )}

      {review.owners.length > 0
        ? rise(
            <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
              <Label>The owners</Label>
              {review.owners.map((o) => (
                <BodyText key={o.owner_id} size={13} italic>
                  "{o.line}"{" "}
                  <BodyText size={13} color={colors.muted}>
                    — {o.name}
                  </BodyText>
                </BodyText>
              ))}
            </Pane>,
          )
        : null}

      {review.stories.length > 0
        ? rise(
            <Pane
              paddingHorizontal={14}
              paddingVertical={12}
              leftBorder={colors.accent}
              contentStyle={styles.gap}
            >
              <Label>The season's stories</Label>
              {review.stories.map((s) => (
                <BodyText key={s} size={type.row}>
                  {s}
                </BodyText>
              ))}
            </Pane>,
          )
        : null}

      {rise(
        <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
          <Label>Next season</Label>
          {review.next.turning_three.length > 0 ? (
            <BodyText size={type.row}>
              Turning three: {review.next.turning_three.map(name).join(", ")}.
              {review.next.classic_hopes.length > 0
                ? ` ${review.next.classic_hopes.map(name).join(" and ")} could be ${review.next.classic_hopes.length === 1 ? "a Classic horse" : "Classic horses"}.`
                : ""}
            </BodyText>
          ) : (
            <BodyText size={type.row} color={colors.textSoft}>
              No two-year-olds of ours turning three.
            </BodyText>
          )}
          {review.next.yearlings > 0 ? (
            <BodyText size={type.row} color={colors.textSoft}>
              {review.next.yearlings === 1
                ? "The yearling is broken in over the winter and runs as a two-year-old."
                : `The ${review.next.yearlings} yearlings are broken in over the winter and run as two-year-olds.`}
            </BodyText>
          ) : null}
          {review.next.targets.length > 0 ? (
            <View style={styles.targets}>
              <Caption>The three-year-olds' Group 1s, worth planning for early</Caption>
              {review.next.targets.map((id) => {
                const race = world.races.find((r) => r.id === id);
                if (!race) return null;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: "/race/[id]", params: { id } })}
                    style={styles.target}
                  >
                    <BodyText size={type.row} weight={700} style={styles.flex}>
                      {race.name}
                    </BodyText>
                    <Caption>{formatShortDate(fixtures.get(race.fixture_id) ?? "")}</Caption>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <Caption>The October Yearling Sale: {formatShortDate(review.next.sale_date)}.</Caption>
        </Pane>,
      )}
    </Screen>
  );
}

/** The year's four numbers, each against last year. */
function Numbers({ review }: { review: SeasonReview }) {
  const n = review.numbers;
  const cells: Array<[keyof YearNumbers, string, string]> = [
    ["wins", "Winners", String(n.wins)],
    ["places", "Placed", String(n.places)],
    ["strike_rate", "Strike rate", `${n.strike_rate}%`],
    ["prize", "Prize money", pounds(n.prize)],
  ];
  return (
    <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
      <Label>
        {n.runs} {n.runs === 1 ? "run" : "runs"} this year
      </Label>
      <View style={styles.grid}>
        {cells.map(([key, label, value]) => (
          <View key={key} style={styles.cell}>
            <Caption>{label}</Caption>
            <DisplayText size={28} weight={800} color={colors.accent} tracking={0}>
              {value}
            </DisplayText>
            <Caption color={colors.muted}>{deltaWords(key, n, review.last)}</Caption>
          </View>
        ))}
      </View>
    </Pane>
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
  gap: { gap: 6 },
  tier: { gap: 2, marginTop: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
  cell: { width: "50%", gap: 1 },
  targets: { gap: 4, marginTop: 4 },
  target: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  flex: { flex: 1 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
