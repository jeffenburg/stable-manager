import { formatDistance, horseTypeCode, pressEstimate, racingAge } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoney } from "../../lib/format";
import { flatMark } from "../../lib/horse";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  Pane,
  Pill,
  Screen,
  SectionHeader,
  shadow,
  type,
  typeColors,
} from "../../ui";

/**
 * Market (DESIGN.md §12, §14; 3 Dec 2026): what the AI yards have up for private sale this
 * week, so the player can see the traffic. A row opens the horse as the public sees it.
 * Buying, the player's own listings, the sales ring and claiming from here come with the
 * Market phase.
 */
export default function MarketScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const rows = useMemo(() => {
    if (!world) return [];
    const stables = new Map(world.stables.map((s) => [s.id, s.name]));
    return world.horses
      .filter((h) => h.status === "for_sale" && h.stable_id !== world.player_stable_id)
      .map((h) => ({
        horse: h,
        yard: stables.get(h.stable_id ?? "") ?? "",
        age: racingAge(h.dob, world.current_date),
        or: flatMark(h),
        code: horseTypeCode(pressEstimate(h, world.runs)),
      }))
      .sort((a, b) => a.horse.value - b.horse.value || a.horse.name.localeCompare(b.horse.name));
  }, [world]);
  if (!world) return null;
  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <DisplayText
        size={type.screenTitle}
        weight={800}
        uppercase
        tracking={0.01}
        style={shadow.text}
      >
        Market
      </DisplayText>
      <SectionHeader title="Private sales" right={<Caption>{rows.length} for sale</Caption>} />
      <Pane paddingVertical={4} paddingHorizontal={12}>
        {rows.length === 0 ? (
          <BodyText color={colors.textSoft} style={styles.empty}>
            Nothing is up for sale this week.
          </BodyText>
        ) : null}
        {rows.map(({ horse, yard, age, or, code }, i) => (
          <Pressable
            key={horse.id}
            accessibilityRole="button"
            accessibilityLabel={`${horse.name}, ${yard}, asking ${formatMoney(horse.value)}`}
            onPress={() => router.push({ pathname: "/horse/[id]", params: { id: horse.id } })}
            android_ripple={{ color: "rgba(255,255,255,0.08)" }}
            style={({ pressed }) => [
              styles.row,
              pressed && styles.pressed,
              i < rows.length - 1 && styles.divider,
            ]}
          >
            <View style={styles.flex}>
              <View style={styles.nameRow}>
                <DisplayText
                  size={type.numberMd}
                  weight={700}
                  numberOfLines={1}
                  style={styles.flex}
                >
                  {horse.name}
                </DisplayText>
                <Pill label={code} color={typeColors[code]} />
              </View>
              <Caption numberOfLines={1}>
                {age}yo {horse.sex} · {or === null ? "no OR" : `OR ${or}`} ·{" "}
                {formatDistance(horse.perceived_attributes.optimal_trip.mean)}
              </Caption>
              <Caption numberOfLines={1} color={colors.faint}>
                {yard}
              </Caption>
            </View>
            <View style={styles.price}>
              <Label>Asking</Label>
              <DisplayText size={type.numberMd} weight={800} align="right">
                {formatMoney(horse.value)}
              </DisplayText>
            </View>
          </Pressable>
        ))}
      </Pane>
      <Caption style={styles.note}>
        Tap a horse to see it as the paper does and to buy it at the asking price. The yards trade
        among themselves on Mondays and claim out of claiming races; selling your own comes with the
        Market phase.
      </Caption>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    marginHorizontal: -12,
    paddingHorizontal: 12,
  },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  divider: { borderBottomWidth: 1, borderBottomColor: lines.row },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  price: { alignItems: "flex-end" },
  note: { paddingHorizontal: 4 },
});
