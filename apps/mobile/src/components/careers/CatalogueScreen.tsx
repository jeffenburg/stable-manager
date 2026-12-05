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
import { Alert, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { estimateWords, lotCaption, lotHeadline, saleCountWords } from "../../lib/start";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  Button,
  Caption,
  colors,
  DisplayText,
  gradients,
  Label,
  Pane,
  Screen,
  space,
} from "../../ui";
import { EstimateText, LotColumns, LotLine, SaleTitle, StatusTag, TAG } from "../sale/SaleParts";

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
  const resolveLot = useWorldStore((s) => s.resolveLot);
  if (!start) return null;
  const { world, sale } = start;
  const spent = spentAtSale(sale);
  const bought = boughtAtSale(sale).length;
  const ring = lotInRing(sale);
  const over = saleOver(sale);

  // Pass: the lot in the ring goes to the room unopened; the room bids as it would have.
  const pass = (lot: SaleLot) => {
    const r = resolveLot(null);
    if (!r) return;
    const winner = lot.bidders.find((b) => b.id === r.lot.buyer)?.name ?? null;
    showToast(
      `Lot ${lot.number} · passed`,
      winner && r.price !== null
        ? `${winner} bought ${lotHeadline(lot)} for ${formatMoney(r.price)}`
        : "Nobody met the reserve",
    );
  };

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
    <Screen
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {ring && !over ? (
            <>
              <Button label="Pass" variant="secondary" height={48} onPress={() => pass(ring)} />
              <Button
                label={`Lot ${ring.number} · bid now`}
                flex
                height={48}
                onPress={() => onOpenLot(ring)}
              />
            </>
          ) : (
            <Button label={`Leave with ${bought}`} flex height={48} onPress={leave} />
          )}
        </View>
      }
    >
      <SaleTitle
        kicker={sale.title}
        title="Catalogue"
        onBack={onBack}
        right={
          ring && !over ? (
            <Button
              label={`Leave with ${bought}`}
              variant="secondary"
              height={36}
              onPress={leave}
            />
          ) : undefined
        }
      />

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

      <Pane>
        <LotColumns />
        {sale.lots.map((lot, i) => (
          <LotLine
            key={lot.number}
            number={lot.number}
            dot={silksHex(lot.vendor.colour)}
            headline={lotHeadline(lot)}
            caption={lotCaption(lot, world)}
            status={<LotStatus lot={lot} />}
            highlighted={lot.status === "in_the_ring"}
            last={i === sale.lots.length - 1}
            onPress={() => onOpenLot(lot)}
          />
        ))}
      </Pane>
    </Screen>
  );
}

function LotStatus({ lot }: { lot: SaleLot }) {
  switch (lot.status) {
    case "to_come":
      return <EstimateText text={estimateWords(lot)} />;
    case "in_the_ring":
      return <StatusTag label="In the ring" {...TAG.ring} />;
    case "bought":
      return <StatusTag label={`Bought ${formatMoney(lot.price ?? 0)}`} primary />;
    case "outbid":
      return <StatusTag label="Outbid" {...TAG.lost} />;
    case "passed":
      return (
        <StatusTag
          label={lot.price !== null ? `Sold ${formatMoney(lot.price)}` : "Passed"}
          {...TAG.quiet}
        />
      );
    case "unsold":
      return <StatusTag label="Not sold" {...TAG.quiet} />;
  }
}

const styles = StyleSheet.create({
  budget: { gap: 6 },
  budgetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  bar: { height: 10, borderRadius: 5, backgroundColor: "rgba(0,0,0,0.45)", overflow: "hidden" },
  barFill: { height: 10, borderRadius: 5, overflow: "hidden" },
  budgetFoot: { flexDirection: "row", justifyContent: "space-between" },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
