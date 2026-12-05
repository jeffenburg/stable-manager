import {
  type BidRound,
  inspectionsAllowed,
  inspectionsUsed,
  isInspected,
  isUnracedLot,
  lotGoing,
  lotInRing,
  lotReading,
  lotSubtitle,
  lotTags,
  lotTitle,
  lotTrip,
  maxBid,
  pressCaption,
  pressEstimate,
  roundToStep,
  type SaleLot,
  START,
  saleOver,
} from "@stable/sim";
import { useMemo, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { adviserIntro, pedigreeReading, pedigreeTripWords, startReport } from "../../lib/sale";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import { Caption, colors, Screen } from "../../ui";
import { BiddingPanel, HammerPane, PressCard, pressNumber, SaleTitle } from "../sale/SaleParts";
import { InspectionPane } from "../sale/Shopping";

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
  const inspect = useWorldStore((s) => s.inspectLot);
  const [round, setRound] = useState<BidRound | null>(null);
  const [bid, setBid] = useState(() => Math.max(lot.reserve, roundToStep(lot.estimate_low)));

  const world = start?.world ?? null;
  const press = useMemo(() => pressEstimate(lot.horse, []), [lot.horse]);
  const adviser = useMemo(() => (world ? adviserIntro(world) : "your eye"), [world]);

  if (!start || !world) return null;
  const { sale } = start;
  // The lot as it stands now (the catalogue handed over a snapshot).
  const current = sale.lots.find((l) => l.number === lot.number) ?? lot;
  const inRing = current.status === "in_the_ring";
  const before = sale.lots.find((l) => l.number === lot.number - 1);
  const date = world.current_date;
  const lotIds = sale.lots.map((l) => l.horse.id);
  const allowed = inspectionsAllowed(world, "start");
  const used = inspectionsUsed(world, lotIds);
  const inspected = isInspected(world, lot.horse.id);
  const budgetLeft =
    sale.budget - sale.lots.reduce((n, l) => n + (l.status === "bought" ? (l.price ?? 0) : 0), 0);
  const ceiling = maxBid(sale);
  const canBid = bid >= lot.reserve && bid <= ceiling && round === null;
  const unraced = isUnracedLot(lot);
  const filly = lot.horse.sex === "filly" || lot.horse.sex === "mare";
  const agentIn = lot.bidders.find((b) => b.kind === "agent");
  const roomLine = `${lot.bidders.length} ${lot.bidders.length === 1 ? "other" : "others"} in${agentIn ? ` · ${agentIn.name}` : ""}`;

  const place = (value: number | null) => {
    const r = resolveLot(value);
    if (r) setRound(r);
  };

  return (
    <Screen>
      <SaleTitle
        kicker={`Lot ${lot.number} · ${round ? roundWord(round) : statusWord(current)}`}
        title={lotTitle(lot)}
        subtitle={lotSubtitle(lot, date)}
        tags={[
          ...lotTags(lot, date).filter(Boolean),
          ...(unraced && lot.pedigree ? [capital(lot.pedigree.typeWords)] : []),
        ]}
        onBack={onBack}
        backLabel="Back to the catalogue"
      />

      <PressCard
        caption={pressCaption(lot)}
        speed={pressNumber(press.speed)}
        stamina={pressNumber(press.stamina)}
        trip={unraced && lot.pedigree ? pedigreeTripWords(lot.pedigree) : lotTrip(press)}
        going={lotGoing(press)}
        reading={
          lot.pedigree
            ? `${pedigreeReading(lot.pedigree, lot.horse.sire_text)} ${lotReading(lot, press)}`
            : lotReading(lot, press)
        }
      />

      <InspectionPane
        report={inspected ? startReport(world, lot) : null}
        adviser={adviser}
        left={allowed - used}
        allowed={allowed}
        onInspect={() => {
          const r = inspect(lot.horse.id, lotIds, "start");
          if (!r.ok) showToast("Couldn't go and see it", r.reason);
        }}
      />

      {!round && !inRing ? (
        current.status === "to_come" ? (
          <HammerPane
            label="To come"
            headline={before ? `In the ring after lot ${before.number}` : "In the ring next"}
            caption="Pass or bid on the lots before it from the catalogue; it comes up in turn."
            button={{ label: "Back to the catalogue", onPress: onBack }}
            bottom={Math.max(insets.bottom, 8)}
          />
        ) : (
          <SettledResult lot={current} onDone={onBack} bottom={Math.max(insets.bottom, 8)} />
        )
      ) : round ? (
        <RoundResult
          round={round}
          lot={lot}
          unraced={unraced}
          onDone={onBack}
          bottom={Math.max(insets.bottom, 8)}
        />
      ) : (
        <BiddingPanel
          roomLine={roomLine}
          reserve={formatMoney(lot.reserve)}
          bid={formatMoney(bid)}
          warn={bid > ceiling}
          canLower={bid - START.bidStep >= lot.reserve}
          canRaise={bid + START.bidStep <= ceiling}
          onLower={() => setBid((b) => Math.max(lot.reserve, b - START.bidStep))}
          onRaise={() => setBid((b) => Math.min(ceiling, b + START.bidStep))}
          footLeft={`Budget left ${formatMoney(budgetLeft)}`}
          footRight={`Keep: about ${formatMoney(START.keepPerMonth)} a month`}
          canBid={canBid}
          onBid={() => place(bid)}
          onLetGo={() => place(null)}
          letGoLabel={`Let ${filly ? "her" : "him"} go`}
        />
      )}

      {!round && inRing ? (
        <Caption align="center" color={colors.faint} style={{ paddingBottom: insets.bottom + 8 }}>
          If you win, {filly ? "she carries" : "he carries"} your silks from today.
        </Caption>
      ) : null}
    </Screen>
  );
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function statusWord(lot: SaleLot): string {
  switch (lot.status) {
    case "in_the_ring":
      return "in the ring";
    case "to_come":
      return "to come";
    case "bought":
      return "yours";
    case "outbid":
      return "outbid";
    case "passed":
      return lot.price !== null ? "sold" : "passed";
    case "unsold":
      return "not sold";
  }
}

/** A lot already settled, opened from the catalogue: who got it and for how much. */
function SettledResult({
  lot,
  onDone,
  bottom,
}: {
  lot: SaleLot;
  onDone: () => void;
  bottom: number;
}) {
  const winner = lot.bidders.find((b) => b.id === lot.buyer)?.name ?? null;
  const headline =
    lot.status === "bought"
      ? `Yours at ${formatMoney(lot.price ?? 0)}`
      : lot.price !== null
        ? `Sold · ${winner ?? "the room"} went to ${formatMoney(lot.price)}`
        : "Not sold · nobody met the reserve";
  return (
    <HammerPane
      label="The hammer"
      headline={headline}
      caption={
        lot.status === "outbid"
          ? "We were outbid."
          : lot.status === "bought"
            ? "In the yard when you leave the sale."
            : "Gone to the room."
      }
      button={{ label: "Back to the catalogue", onPress: onDone }}
      bottom={bottom}
    />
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
  const sale = useWorldStore((s) => s.start?.sale ?? null);
  // After the last lot, or with the boxes full, there is no next lot (5 Dec 2026).
  const more = sale !== null && lotInRing(sale) !== null && !saleOver(sale);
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
    <HammerPane
      label={won ? "Sold to you" : "The hammer"}
      headline={headline}
      caption={
        won
          ? `${unraced ? (lot.horse.sex === "filly" || lot.horse.sex === "mare" ? "She" : "He") : lot.horse.name} carries your silks from today.`
          : more
            ? "On to the next lot."
            : "That was the last lot."
      }
      silks={won ? (player?.silks ?? null) : null}
      won={won ? { horse: lotTitle(lot), price: formatMoney(price ?? 0) } : null}
      roomLine={bidsLine}
      button={{ label: more ? "Next lot ›" : "Back to the catalogue", onPress: onDone }}
      bottom={bottom}
    />
  );
}
