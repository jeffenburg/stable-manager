import { formatDistance, horseTypeCode, makeUpLine, pressEstimate, racingAge } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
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
  SectionHeader,
  type,
  typeColors,
} from "../../ui";

/**
 * The private sales (DESIGN.md §12, §14): what the AI yards have up for sale this week,
 * each row opening the horse as the public sees it, where it can be bought. Lives inside
 * Racing since 4 Dec 2026, when News took the footer slot (brief 6.3b §7).
 */
export function PrivateSales() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const rows = useMemo(() => {
    if (!world) return [];
    const stables = new Map(world.stables.map((s) => [s.id, s.name]));
    const forSale = world.horses.filter(
      (h) => h.status === "for_sale" && h.stable_id !== world.player_stable_id,
    );
    const wanted = new Set(forSale.map((h) => h.id));
    const runs = world.runs.filter((r) => wanted.has(r.horse_id));
    return forSale
      .map((h) => {
        const press = pressEstimate(h, runs);
        return {
          horse: h,
          yard: stables.get(h.stable_id ?? "") ?? "",
          age: racingAge(h.dob, world.current_date),
          or: flatMark(h),
          code: horseTypeCode(press),
          // The paper's read of its make-up in a line (7 Dec 2026).
          line: makeUpLine(press),
        };
      })
      .sort((a, b) => a.horse.value - b.horse.value || a.horse.name.localeCompare(b.horse.name));
  }, [world]);
  if (!world) return null;
  return (
    <View style={styles.wrap}>
      <SectionHeader title="Private sales" right={<Caption>{rows.length} for sale</Caption>} />
      <Pane paddingVertical={4} paddingHorizontal={12}>
        {rows.length === 0 ? (
          <BodyText color={colors.textSoft} style={styles.empty}>
            Nothing is up for sale this week.
          </BodyText>
        ) : null}
        {rows.map(({ horse, yard, age, or, code, line }, i) => (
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
              <BodyText size={type.label + 1} color={colors.textSoft} numberOfLines={2}>
                {line}
              </BodyText>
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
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
