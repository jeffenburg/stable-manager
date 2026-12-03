import { formatDistance, racingAge } from "@stable/sim";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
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
  Screen,
  SectionHeader,
  shadow,
  type,
} from "../../ui";

/**
 * Market (DESIGN.md §12, 3 Dec 2026): what the AI yards have up for private sale this
 * week, so the player can see the traffic. Buying, the player's own listings, the sales
 * ring and claiming from here come with the Market phase.
 */
export default function MarketScreen() {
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
        mark: flatMark(h),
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
        {rows.map(({ horse, yard, age, mark }, i) => (
          <View key={horse.id} style={[styles.row, i < rows.length - 1 && styles.divider]}>
            <View style={styles.flex}>
              <DisplayText size={type.numberMd} weight={700} numberOfLines={1}>
                {horse.name}
              </DisplayText>
              <Caption numberOfLines={1}>
                {age}yo {horse.sex} · {mark === null ? "no mark" : `mark ${mark}`} ·{" "}
                {formatDistance(horse.perceived_attributes.optimal_trip.mean)} · {yard}
              </Caption>
            </View>
            <View style={styles.price}>
              <Label>Asking</Label>
              <DisplayText size={type.numberMd} weight={800} align="right">
                {formatMoney(horse.value)}
              </DisplayText>
            </View>
          </View>
        ))}
      </Pane>
      <Caption style={styles.note}>
        The yards trade among themselves on Mondays and claim out of claiming races. Buying from
        here, and selling your own, come with the Market phase.
      </Caption>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: lines.row },
  flex: { flex: 1, minWidth: 0 },
  price: { alignItems: "flex-end" },
  note: { paddingHorizontal: 4 },
});
