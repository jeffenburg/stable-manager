import { Ionicons } from "@expo/vector-icons";
import {
  type BidRound,
  createRng,
  isUnracedLot,
  lotGoing,
  lotReading,
  lotSubtitle,
  lotTags,
  lotTitle,
  lotTrip,
  maxBid,
  playerView,
  pressCaption,
  pressEstimate,
  roundToStep,
  type SaleLot,
  START,
} from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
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
  space,
  tapTarget,
  type,
} from "../../ui";
import { Silks } from "../Silks";

/** The wide band at which a press number shows "?" (as in the Yard). */
const UNKNOWN_SD = 10;

/**
 * The lot (DESIGN.md §14 "New career flow"): the horse as a press card at
 * near-maximum uncertainty, the yard's view with a price ceiling, then the
 * bidding panel. One sealed round: Bid £x or Let him go, then the result
 * and back to the catalogue at the next lot.
 */
export function LotScreen({ lot, onBack }: { lot: SaleLot; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const start = useWorldStore((s) => s.start);
  const resolveLot = useWorldStore((s) => s.resolveLot);
  const [round, setRound] = useState<BidRound | null>(null);
  const [bid, setBid] = useState(() => Math.max(lot.reserve, roundToStep(lot.estimate_low)));

  const world = start?.world ?? null;
  const press = useMemo(() => pressEstimate(lot.horse, []), [lot.horse]);
  const view = useMemo(
    () =>
      world
        ? playerView(lot, world, createRng(`${world.seed}/view:${lot.number}`), formatMoney)
        : null,
    [lot, world],
  );
  const adviser = useMemo(() => {
    if (!world) return "your eye";
    const staff = world.people.filter(
      (p) => p.role === "staff" && p.stable_id === world.player_stable_id,
    );
    const pick =
      staff.find((p) => p.role === "staff" && p.attributes.staff_role === "assistant_trainer") ??
      staff.find((p) => p.role === "staff" && p.attributes.staff_role === "head_lad");
    return pick ? pick.first_name : "your eye";
  }, [world]);

  if (!start || !world) return null;
  const { sale } = start;
  const date = world.current_date;
  const budgetLeft =
    sale.budget - sale.lots.reduce((n, l) => n + (l.status === "bought" ? (l.price ?? 0) : 0), 0);
  const ceiling = maxBid(sale);
  const canBid = bid >= lot.reserve && bid <= ceiling && round === null;
  const unraced = isUnracedLot(lot);
  const agentIn = lot.bidders.find((b) => b.kind === "agent");
  const roomLine = `${lot.bidders.length} ${lot.bidders.length === 1 ? "other" : "others"} in${agentIn ? ` · ${agentIn.name}` : ""}`;
  const [tag1, tag2] = lotTags(lot, date);

  const place = (value: number | null) => {
    const r = resolveLot(value);
    if (r) setRound(r);
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to the catalogue"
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
            Lot {lot.number} · {round ? roundWord(round) : "in the ring"}
          </DisplayText>
          <DisplayText
            size={type.screenTitleLong}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            {lotTitle(lot)}
          </DisplayText>
          <BodyText size={13} color={colors.textSoft} style={shadow.text}>
            {lotSubtitle(lot, date)}
          </BodyText>
          <View style={styles.tags}>
            {[tag1, tag2].map((t) =>
              t ? (
                <View key={t} style={styles.tag}>
                  <LinearGradient
                    colors={gradients.glass.colors}
                    locations={gradients.glass.locations}
                    style={StyleSheet.absoluteFill}
                  />
                  <DisplayText size={12} weight={700} uppercase tracking={0.06}>
                    {t}
                  </DisplayText>
                </View>
              ) : null,
            )}
          </View>
        </View>
      </View>

      <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.press}>
        <Label>{pressCaption(lot)}</Label>
        <View style={styles.pressGrid}>
          <View style={styles.pressColumn}>
            <PressRow label="Speed" value={pressNumber(press.speed)} divider />
            <PressRow label="Trip" value={lotTrip(press)} />
          </View>
          <View style={styles.pressColumn}>
            <PressRow label="Stamina" value={pressNumber(press.stamina)} divider />
            <PressRow label="Going" value={lotGoing(press)} />
          </View>
        </View>
        <Caption>{lotReading(lot, press)}</Caption>
      </Pane>

      {view ? (
        <Pane paddingVertical={10} paddingHorizontal={14} leftBorder={colors.accent}>
          <BodyText size={13} italic>
            "{view.words}"{" "}
            <BodyText size={13} color={colors.muted}>
              — {adviser}
            </BodyText>
          </BodyText>
        </Pane>
      ) : null}

      {round ? (
        <RoundResult
          round={round}
          lot={lot}
          unraced={unraced}
          onDone={onBack}
          bottom={Math.max(insets.bottom, 8)}
        />
      ) : (
        <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.bidding}>
          <View style={styles.biddingHead}>
            <Label>Bidding</Label>
            <Caption>{roomLine}</Caption>
          </View>
          <View style={styles.current}>
            <DisplayText size={40} weight={800} tracking={0}>
              {formatMoney(lot.reserve)}
            </DisplayText>
            <Caption>reserve · one sealed round</Caption>
          </View>
          <View style={styles.stepper}>
            <View style={styles.stepButton}>
              <Button
                label="−"
                variant="secondary"
                height={48}
                accessibilityLabel="Lower your bid"
                disabled={bid - START.bidStep < lot.reserve}
                onPress={() => setBid((b) => Math.max(lot.reserve, b - START.bidStep))}
              />
            </View>
            <View style={styles.yourBid}>
              <Label>Your bid</Label>
              <DisplayText
                size={26}
                weight={800}
                tracking={0}
                color={bid > ceiling ? colors.warn : colors.text}
              >
                {formatMoney(bid)}
              </DisplayText>
            </View>
            <View style={styles.stepButton}>
              <Button
                label="+"
                variant="secondary"
                height={48}
                accessibilityLabel="Raise your bid"
                disabled={bid + START.bidStep > ceiling}
                onPress={() => setBid((b) => Math.min(ceiling, b + START.bidStep))}
              />
            </View>
          </View>
          <View style={styles.biddingFoot}>
            <Caption>Budget left {formatMoney(budgetLeft)}</Caption>
            <Caption>
              Keep for {unraced ? "him" : "him"}: about {formatMoney(START.keepPerMonth)} a month
            </Caption>
          </View>
          <Button
            label={`Bid ${formatMoney(bid)}`}
            height={50}
            disabled={!canBid}
            onPress={() => place(bid)}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => place(null)}
            hitSlop={8}
            style={styles.letGo}
          >
            <Caption>Let him go</Caption>
          </Pressable>
        </Pane>
      )}

      {!round ? (
        <Caption align="center" color={colors.faint} style={{ paddingBottom: insets.bottom + 8 }}>
          If you win, he carries your silks from today.
        </Caption>
      ) : null}
    </Screen>
  );
}

function pressNumber(e: { mean: number; sd: number }): string {
  return e.sd >= UNKNOWN_SD ? "?" : String(Math.round(e.mean));
}

function PressRow({ label, value, divider }: { label: string; value: string; divider?: boolean }) {
  const unknown = value === "?";
  return (
    <View style={[styles.pressRow, divider && styles.pressDivider]}>
      <BodyText size={type.row} color={colors.label}>
        {label}
      </BodyText>
      <DisplayText
        size={18}
        weight={unknown ? 800 : 700}
        color={unknown ? colors.faint : colors.text}
        tracking={0}
      >
        {value}
      </DisplayText>
    </View>
  );
}

function roundWord(round: BidRound): string {
  switch (round.lot.status) {
    case "bought":
      return "yours";
    case "outbid":
      return "outbid";
    case "passed":
      return "let go";
    case "unsold":
      return "not sold";
    default:
      return "in the ring";
  }
}

/** After the hammer: who got him and for how much, with the next step. */
function RoundResult({
  round,
  lot,
  unraced,
  onDone,
  bottom,
}: {
  round: BidRound;
  lot: SaleLot;
  unraced: boolean;
  onDone: () => void;
  bottom: number;
}) {
  const player = useWorldStore((s) => s.start?.world.player ?? null);
  const winner = round.lot.buyer;
  const winnerName = lot.bidders.find((b) => b.id === winner)?.name ?? null;
  const price = round.price;
  const won = winner === "player";
  const headline = won
    ? `Yours at ${formatMoney(price ?? 0)}`
    : winner && price !== null
      ? `${round.lot.status === "outbid" ? "Outbid" : "Sold"} · ${winnerName ?? "the room"} went to ${formatMoney(price)}`
      : "Not sold · nobody met the reserve";
  const bidsLine = round.bids
    .map((b) => `${b.bidder.short} ${b.bid === null ? "sat out" : formatMoney(b.bid)}`)
    .join(" · ");
  return (
    <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.result}>
      <View style={styles.resultHead}>
        {won && player ? <Silks spec={player.silks} size={40} label="Your silks" /> : null}
        <View style={styles.resultText}>
          <Label>{won ? "Sold to you" : "The hammer"}</Label>
          <DisplayText size={type.headline} weight={800}>
            {headline}
          </DisplayText>
          <Caption>
            {won
              ? `${unraced ? "He" : lot.horse.name} carries your silks from today.`
              : "On to the next lot."}
          </Caption>
        </View>
      </View>
      <Caption>The room: {bidsLine}</Caption>
      <View style={{ paddingBottom: bottom }}>
        <Button label="Next lot ›" height={48} onPress={onDone} />
      </View>
    </Pane>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingTop: 4 },
  back: {
    width: tapTarget,
    height: tapTarget,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -12,
  },
  titleBlock: { flex: 1, minWidth: 0, gap: 4 },
  tags: { flexDirection: "row", gap: 6, marginTop: 4 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, overflow: "hidden" },
  press: { gap: 6 },
  pressGrid: { flexDirection: "row", columnGap: 22 },
  pressColumn: { flex: 1 },
  pressRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 5,
  },
  pressDivider: { borderBottomWidth: 1, borderBottomColor: lines.row },
  bidding: { gap: 10 },
  biddingHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  current: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepButton: { width: 52 },
  yourBid: { flex: 1, alignItems: "center" },
  biddingFoot: { flexDirection: "row", justifyContent: "space-between" },
  letGo: { alignItems: "center", paddingVertical: 4 },
  result: { gap: space[3] },
  resultHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  resultText: { flex: 1, minWidth: 0, gap: 2 },
});
