import { Ionicons } from "@expo/vector-icons";
import {
  boughtAtSale,
  lotInRing,
  type SaleLot,
  START,
  saleOver,
  silksHex,
  spentAtSale,
} from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { estimateWords, lotCaption, lotHeadline, saleCountWords } from "../../lib/start";
import { useWorldStore } from "../../state/world-store";
import {
  Button,
  Caption,
  colors,
  DisplayText,
  gradients,
  Label,
  lines,
  Pane,
  Screen,
  shadow,
  tapTarget,
  type,
} from "../../ui";

/**
 * The catalogue (DESIGN.md §14 "New career flow"): the sale's title, the
 * budget as a bar, the ten lots as one-liners with where each stands, and
 * Lot n · bid now / Leave with n. Leaving with no horses asks once.
 */
export function CatalogueScreen({
  onBack,
  onOpenLot,
}: {
  onBack: () => void;
  onOpenLot: (lot: SaleLot) => void;
}) {
  const insets = useSafeAreaInsets();
  const start = useWorldStore((s) => s.start);
  const leaveSale = useWorldStore((s) => s.leaveSale);
  if (!start) return null;
  const { world, sale } = start;
  const spent = spentAtSale(sale);
  const bought = boughtAtSale(sale).length;
  const ring = lotInRing(sale);
  const over = saleOver(sale);

  const leave = () => {
    if (bought > 0) {
      void leaveSale();
      return;
    }
    Alert.alert(
      "Leave with no horses?",
      "The yard starts empty, and the first-owner offer is gone once you have been to the sales. You keep the £30,000.",
      [
        { text: "Stay", style: "cancel" },
        { text: "Leave anyway", style: "destructive", onPress: () => void leaveSale() },
      ],
    );
  };

  return (
    <Screen scroll={false}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          hitSlop={8}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleBlock}>
          <DisplayText
            size={13}
            weight={700}
            uppercase
            tracking={0.12}
            color={colors.accent}
            style={shadow.text}
          >
            {sale.title}
          </DisplayText>
          <DisplayText
            size={type.screenTitleLong}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            Catalogue
          </DisplayText>
        </View>
      </View>

      <Pane paddingHorizontal={14} paddingVertical={10} contentStyle={styles.budget}>
        <View style={styles.budgetHead}>
          <Label>Budget</Label>
          <DisplayText size={20} weight={800} tracking={0}>
            <DisplayText size={20} weight={800} color={colors.accent} tracking={0}>
              {formatMoney(spent)}
            </DisplayText>
            <DisplayText size={20} weight={800} color={colors.faint} tracking={0}>
              {" spent of "}
            </DisplayText>
            {formatMoney(sale.budget)}
          </DisplayText>
        </View>
        <View style={styles.bar}>
          <View
            style={[styles.barFill, { width: `${Math.min(100, (spent / sale.budget) * 100)}%` }]}
          >
            <LinearGradient
              colors={gradients.accent.colors}
              locations={gradients.accent.locations}
              style={StyleSheet.absoluteFill}
            />
          </View>
        </View>
        <View style={styles.budgetFoot}>
          <Caption>{saleCountWords(sale)}</Caption>
          <Caption>Box for {START.maxBought} at most</Caption>
        </View>
      </Pane>

      <Pane style={styles.list} contentStyle={styles.listContent}>
        <View style={styles.columns}>
          <Label style={styles.colLot}>Lot</Label>
          <View style={styles.dotSpace} />
          <Label style={styles.colHorse}>Horse · vendor</Label>
          <Label>Estimate</Label>
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          {sale.lots.map((lot, i) => (
            <LotRow
              key={lot.number}
              lot={lot}
              caption={lotCaption(lot, world)}
              last={i === sale.lots.length - 1}
              onPress={lot.status === "in_the_ring" ? () => onOpenLot(lot) : undefined}
            />
          ))}
        </ScrollView>
      </Pane>

      <View style={[styles.buttons, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {ring && !over ? (
          <Button
            label={`Lot ${ring.number} · bid now`}
            flex
            height={48}
            onPress={() => onOpenLot(ring)}
          />
        ) : null}
        <Button
          label={`Leave with ${bought}`}
          variant={ring && !over ? "secondary" : "primary"}
          flex
          height={48}
          onPress={leave}
        />
      </View>
    </Screen>
  );
}

function LotRow({
  lot,
  caption,
  last,
  onPress,
}: {
  lot: SaleLot;
  caption: string;
  last: boolean;
  onPress?: () => void;
}) {
  const inRing = lot.status === "in_the_ring";
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`Lot ${lot.number}, ${lotHeadline(lot)}, ${caption}`}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.row, inRing && styles.rowRing, last && styles.rowLast]}
    >
      <DisplayText size={15} weight={700} color={colors.muted} style={styles.colLot} tracking={0}>
        {String(lot.number)}
      </DisplayText>
      <View style={[styles.dot, { backgroundColor: silksHex(lot.vendor.colour) }]} />
      <View style={styles.rowText}>
        <DisplayText size={16} weight={700} numberOfLines={1}>
          {lotHeadline(lot)}
        </DisplayText>
        <Caption numberOfLines={1}>{caption}</Caption>
      </View>
      <LotStatus lot={lot} />
    </Pressable>
  );
}

function LotStatus({ lot }: { lot: SaleLot }) {
  switch (lot.status) {
    case "to_come":
      return (
        <DisplayText size={14} weight={700} color={colors.label} tracking={0}>
          {estimateWords(lot)}
        </DisplayText>
      );
    case "in_the_ring":
      return <StatusTag label="In the ring" background="rgba(79,201,138,0.2)" colour="#9fe3c0" />;
    case "bought":
      return <StatusTag label={`Bought ${formatMoney(lot.price ?? 0)}`} primary />;
    case "outbid":
      return <StatusTag label="Outbid" background="rgba(224,90,79,0.25)" colour="#ffb3ab" />;
    case "passed":
      return (
        <StatusTag
          label={lot.price !== null ? `Sold ${formatMoney(lot.price)}` : "Passed"}
          background="rgba(255,255,255,0.08)"
          colour={colors.muted}
        />
      );
    case "unsold":
      return (
        <StatusTag label="Not sold" background="rgba(255,255,255,0.08)" colour={colors.muted} />
      );
  }
}

function StatusTag({
  label,
  primary = false,
  background,
  colour,
}: {
  label: string;
  primary?: boolean;
  background?: string;
  colour?: string;
}) {
  return (
    <View style={[styles.tag, background ? { backgroundColor: background } : null]}>
      {primary ? (
        <LinearGradient
          colors={gradients.accent.colors}
          locations={gradients.accent.locations}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <DisplayText
        size={12}
        weight={700}
        tracking={0.06}
        color={primary ? colors.onAccent : (colour ?? colors.text)}
      >
        {label}
      </DisplayText>
    </View>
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
  titleBlock: { flex: 1 },
  budget: { gap: 6 },
  budgetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  bar: { height: 10, borderRadius: 5, backgroundColor: "rgba(0,0,0,0.45)", overflow: "hidden" },
  barFill: { height: 10, borderRadius: 5, overflow: "hidden" },
  budgetFoot: { flexDirection: "row", justifyContent: "space-between" },
  list: { flex: 1 },
  listContent: { flex: 1 },
  columns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 26,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.strip,
  },
  colLot: { width: 26 },
  dotSpace: { width: 10 },
  colHorse: { flex: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 52,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  rowRing: { backgroundColor: "rgba(240,138,36,0.08)" },
  rowLast: { borderBottomWidth: 0 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, overflow: "hidden" },
  buttons: { flexDirection: "row", gap: 8 },
});
