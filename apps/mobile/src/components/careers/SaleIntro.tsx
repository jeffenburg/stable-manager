import { inspectionsAllowed, START } from "@stable/sim";
import { Image, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { adviserIntro } from "../../lib/sale";
import type { StartState } from "../../state/world-store";
import { BodyText, Button, colors, Pane, Screen, space, type } from "../../ui";
import { SaleTitle } from "../sale/SaleParts";

const ART = require("../../../assets/images/sales-intro.png");

/**
 * The sale's first screen (DESIGN.md §14 "New career flow", 5 Dec 2026): where we are and
 * what is about to happen, before the brief and the catalogue. A player arriving cold
 * learns it is sale day, what there is to spend, and how the ring works.
 */
export function SaleIntro({ start, onContinue }: { start: StartState; onContinue: () => void }) {
  const insets = useSafeAreaInsets();
  const { world, sale } = start;
  const adviser = adviserIntro(world);
  const visits = inspectionsAllowed(world, "start");
  return (
    <Screen
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Button label="To the catalogue" flex height={48} onPress={onContinue} />
        </View>
      }
    >
      <SaleTitle kicker={sale.title} title="Sale day" />
      <Pane padding={0} contentStyle={styles.art}>
        {/* A box the art's shape, the art filling it from the centre: the whole ring in view. */}
        <View style={styles.frame}>
          <Image
            source={ART}
            style={styles.image}
            resizeMode="cover"
            accessibilityLabel="A yearling walks the sale ring under the auctioneer's board"
          />
        </View>
      </Pane>
      <Pane paddingHorizontal={16} paddingVertical={14} contentStyle={styles.text}>
        <BodyText>
          Every yard starts somewhere, and yours starts here. {sale.lots.length} lots go through the
          ring today, one after another in catalogue order: unraced youngsters, and a few with a run
          or two behind them.
        </BodyText>
        <BodyText size={type.row} color={colors.textSoft}>
          You have {formatMoney(sale.budget)} to spend and boxes for up to {START.maxBought}, but
          you don't have to fill them: one good horse is a fine start.
          {adviser === "You"
            ? " Look through the catalogue first and set a brief: the lots that fit get marked."
            : ` Look through the catalogue first and tell ${adviser}, what you're after: the lots that fit get marked.`}{" "}
          You can see {visits} {visits === 1 ? "horse" : "horses"} in the flesh before they sell.
        </BodyText>
        <BodyText size={type.row} color={colors.textSoft}>
          When a lot comes into the ring, bid or pass. Whatever you don't spend stays in the bank.
        </BodyText>
      </Pane>
    </Screen>
  );
}

const styles = StyleSheet.create({
  art: { overflow: "hidden", borderRadius: 12 },
  // The art is 688 × 384.
  frame: { width: "100%", aspectRatio: 688 / 384 },
  image: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  text: { gap: 10 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
