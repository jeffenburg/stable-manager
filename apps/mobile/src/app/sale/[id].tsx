import {
  catalogue,
  coatColour,
  inspectionsAllowed,
  inspectionsUsed,
  isInspected,
  type LotResult,
  lotGoing,
  lotsInRing,
  lotTrip,
  type OctoberLot,
  pedigreeName,
  postSaleUntil,
  pressEstimate,
  roomFor,
  type SilksSpec,
  START,
  saleBidProblem,
  toStep,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BiddingPanel, HammerPane, PressCard, SaleTitle } from "../../components/sale/SaleParts";
import { InspectionPane } from "../../components/sale/Shopping";
import { formatShortDate } from "../../lib/format";
import { makeUpOf } from "../../lib/perceived";
import {
  adviserName,
  estimateWords,
  octoberReport,
  pedigreeReading,
  pedigreeTripWords,
  saleMoney,
} from "../../lib/sale";
import { usePlayerStable } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import { BodyText, Button, Caption, colors, Pane, Screen } from "../../ui";

const NO_STARS: readonly string[] = [];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The auctioneer's step at this price. */
function stepAt(x: number): number {
  return x < 20_000 ? 500 : x < 100_000 ? 1_000 : 5_000;
}

/**
 * One lot of the October sale (DESIGN.md §11), in the career-start lot's look (5 Dec 2026):
 * the yearling as a press card at its widest with the catalogue's note, the yard's view with a
 * ceiling, then on its day, if starred, the bidding panel and the hammer; before its day the
 * star; after, the result.
 */
export default function SaleLotScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const player = useWorldStore((s) => s.world?.player ?? null);
  const shortlist = useWorldStore((s) => s.world?.player?.sale_shortlist ?? NO_STARS);
  const toggle = useWorldStore((s) => s.toggleShortlist);
  const bidInRing = useWorldStore((s) => s.bidInRing);
  const inspect = useWorldStore((s) => s.inspectLot);
  const year = world ? Number(world.current_date.slice(0, 4)) : 0;
  const lots = useMemo(() => (world ? catalogue(world, year) : []), [world, year]);
  const lot = lots.find((l) => l.horse.id === id);
  const inRing = useMemo(
    () => (world ? lotsInRing(world).some((l) => l.horse.id === id) : false),
    [world, id],
  );
  const press = useMemo(() => (lot ? pressEstimate(lot.horse, []) : null), [lot]);
  const room = useMemo(() => (world && lot ? roomFor(world, lot) : []), [world, lot]);
  const adviser = useMemo(() => (world ? adviserName(world) : "your eye"), [world]);
  const [bid, setBid] = useState<number | null>(null);
  const [result, setResult] = useState<LotResult | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/sale"));

  if (!world || !lot || !press) {
    return (
      <Screen>
        <Pane padding={14}>
          <BodyText>Lot not found.</BodyText>
        </Pane>
      </Screen>
    );
  }
  const filly = lot.horse.sex === "filly";
  const him = filly ? "her" : "him";
  const lotIds = lots.map((l) => l.horse.id);
  const allowed = inspectionsAllowed(world, "october");
  const used = inspectionsUsed(world, lotIds);
  const starred = shortlist.includes(lot.horse.id);
  const sold = lot.horse.sale;
  const balance = stable?.balance ?? 0;
  const limit = balance + (stable?.overdraft_limit ?? 0);
  const amount = bid ?? Math.max(lot.reserve, toStep(lot.estimate_low));
  const problem = inRing && !result ? saleBidProblem(world, lot.horse.id, amount) : null;
  const agent = room.find((b) => b.kind === "agent");
  const roomLine = `${room.length} ${room.length === 1 ? "other" : "others"} in${agent ? ` · ${agent.name.replace(/ \(agent\)$/, "")}` : ""}`;
  const nextInRing = lotsInRing(world).find((l) => l.horse.id !== lot.horse.id);
  const state = result
    ? result.winner === "player"
      ? "yours"
      : "sold"
    : sold
      ? sold.price === null
        ? "not sold"
        : sold.buyer === stable?.name
          ? "yours"
          : "sold"
      : inRing
        ? "in the ring"
        : `day ${lot.book} · ${formatShortDate(lot.day)}`;

  const settle = (b: number | null) => {
    const r = bidInRing(lot.horse.id, b);
    if (r.ok) setResult(r.result);
  };

  return (
    <Screen>
      <SaleTitle
        kicker={`Lot ${lot.number} · ${state}`}
        title={`${capital(coatColour(lot.horse.id))} ${filly ? "filly" : "colt"} by ${pedigreeName(lot.horse.sire_text)}`}
        subtitle={`out of ${pedigreeName(lot.horse.dam_text)} · foaled ${foaled(lot)} · ${lot.vendor}`}
        tags={[
          "Yearling",
          ...(lot.pedigree ? [capital(lot.pedigree.typeWords)] : []),
          `Est ${estimateWords(lot)}`,
        ]}
      />

      <PressCard
        caption="Press view · a yearling, no form"
        speed={makeUpOf(press, "speed")}
        stamina={makeUpOf(press, "stamina")}
        trip={lot.pedigree ? pedigreeTripWords(lot.pedigree) : lotTrip(press)}
        going={lotGoing(press)}
        reading={`${lot.pedigree ? `${pedigreeReading(lot.pedigree, lot.horse.sire_text)} Fee ${saleMoney(lot.sire_fee)}. ` : ""}The catalogue: ${lot.note}`}
      />

      <InspectionPane
        report={isInspected(world, lot.horse.id) ? octoberReport(world, lot) : null}
        adviser={adviser}
        left={allowed - used}
        allowed={allowed}
        onInspect={() => {
          const r = inspect(lot.horse.id, lotIds, "october");
          if (!r.ok) showToast("Couldn't go and see it", r.reason);
        }}
      />

      {result ? (
        <Hammer
          result={result}
          lot={lot}
          silks={result.winner === "player" ? (player?.silks ?? null) : null}
          next={
            nextInRing
              ? {
                  label: `Next in the ring · Lot ${nextInRing.number} ›`,
                  onPress: () =>
                    router.replace({ pathname: "/sale/[id]", params: { id: nextInRing.horse.id } }),
                }
              : { label: "Back to the catalogue", onPress: back }
          }
          bottom={Math.max(insets.bottom, 8)}
        />
      ) : sold ? (
        <HammerPane
          label="The hammer"
          headline={
            sold.price === null
              ? "Not sold · bought back"
              : sold.buyer === stable?.name
                ? `Yours at ${saleMoney(sold.price)}`
                : `Sold · ${sold.buyer.replace(/ \((agent|trainer|owner)\)$/, "")} went to ${saleMoney(sold.price)}`
          }
          caption={
            sold.player_bid !== undefined && sold.buyer !== stable?.name
              ? `We bid ${saleMoney(sold.player_bid)}.`
              : sold.price === null
                ? "Nobody reached the reserve; the breeder keeps it."
                : `Sold on day ${lot.book}.`
          }
          // Bought by the room: the buyer can be asked for three weeks (7 Dec 2026).
          button={
            sold.price !== null &&
            sold.buyer !== stable?.name &&
            lot.horse.stable_id !== stable?.id &&
            (postSaleUntil(lot.horse) ?? "") >= world.current_date
              ? {
                  label: "Make the buyer an offer",
                  onPress: () =>
                    router.push({ pathname: "/horse/[id]", params: { id: lot.horse.id } }),
                }
              : null
          }
        />
      ) : inRing ? (
        <BiddingPanel
          roomLine={roomLine}
          reserve={saleMoney(lot.reserve)}
          bid={saleMoney(amount)}
          warn={amount > limit}
          canLower={amount - stepAt(amount - 1) >= lot.reserve}
          canRaise={amount + stepAt(amount) <= limit}
          onLower={() => setBid(Math.max(lot.reserve, toStep(amount - stepAt(amount - 1))))}
          onRaise={() => setBid(toStep(amount + stepAt(amount)))}
          footLeft={`Balance ${saleMoney(balance)}`}
          footRight={`Keep: about ${saleMoney(START.keepPerMonth)} a month`}
          canBid={problem === null && amount >= lot.reserve}
          onBid={() => settle(amount)}
          onLetGo={() => settle(null)}
          letGoLabel={`Let ${him} go`}
          problem={problem}
        />
      ) : (
        <>
          <Button
            label={starred ? "Starred · take it off" : "Star for the ring"}
            variant={starred ? "secondary" : "primary"}
            height={48}
            onPress={() => toggle(lot.horse.id)}
          />
          <Caption align="center" color={colors.faint}>
            {starred
              ? `${filly ? "She" : "He"} comes into the ring for you on day ${lot.book}. Miss the day and ${filly ? "she goes" : "he goes"} to the room.`
              : `Star ${him} and ${filly ? "she comes" : "he comes"} into the ring for you on day ${lot.book}; otherwise ${filly ? "she sells" : "he sells"} to the room.`}
          </Caption>
        </>
      )}

      {inRing && !result ? (
        <Caption align="center" color={colors.faint} style={{ paddingBottom: insets.bottom + 8 }}>
          If you win, {filly ? "she" : "he"} comes to the yard on 1 November to be broken in.
        </Caption>
      ) : null}
    </Screen>
  );
}

/** After our bid: who got it and for how much, with the room's bids. */
function Hammer({
  result,
  lot,
  silks,
  next,
  bottom,
}: {
  result: LotResult;
  lot: OctoberLot;
  silks: SilksSpec | null;
  next: { label: string; onPress: () => void };
  bottom: number;
}) {
  const won = result.winner === "player";
  const winner = result.bids.find((b) => b.bidder.id === result.winner)?.bidder.name ?? null;
  const headline = won
    ? `Yours at ${saleMoney(result.price ?? 0)}`
    : result.winner && result.price !== null
      ? `${result.playerBid !== null ? "Outbid" : "Sold"} · ${(winner ?? "the room").replace(/ \((agent|trainer|owner)\)$/, "")} went to ${saleMoney(result.price)}`
      : "Not sold · nobody met the reserve";
  const roomLine = result.bids
    .map(
      (b) =>
        `${b.bidder.name.replace(/ \((agent|trainer|owner)\)$/, "")} ${b.bid === null ? "sat out" : saleMoney(b.bid)}`,
    )
    .join(" · ");
  const filly = lot.horse.sex === "filly";
  return (
    <HammerPane
      label={won ? "Sold to you" : "The hammer"}
      headline={headline}
      caption={
        won
          ? `${filly ? "She" : "He"} comes to the yard on 1 November to be broken in.`
          : result.playerBid !== null
            ? `We bid ${saleMoney(result.playerBid)}.`
            : "We let it go."
      }
      silks={silks}
      won={
        won
          ? {
              horse: `${filly ? "Filly" : "Colt"} by ${pedigreeName(lot.horse.sire_text)}`,
              price: saleMoney(result.price ?? 0),
            }
          : null
      }
      roomLine={roomLine.length > 0 ? roomLine : "nobody bid"}
      button={next}
      bottom={bottom}
    />
  );
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function foaled(lot: OctoberLot): string {
  return `${Number(lot.horse.dob.slice(8, 10))} ${MONTHS[Number(lot.horse.dob.slice(5, 7)) - 1] ?? ""}`;
}
