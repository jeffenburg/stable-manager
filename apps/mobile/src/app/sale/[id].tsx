import { Ionicons } from "@expo/vector-icons";
import {
  catalogue,
  type LotResult,
  lotsInRing,
  lotView,
  OCTOBER,
  pedigreeName,
  saleBidProblem,
  toStep,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatShortDate } from "../../lib/format";
import { estimateWords, lotOutcome, saleMoney } from "../../lib/sale";
import { usePlayerStable } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  Label,
  Pane,
  Screen,
  SectionHeader,
  shadow,
  space,
  type,
} from "../../ui";

const NO_STARS: readonly string[] = [];

/**
 * One lot of the October sale (DESIGN.md §11): the yearling as the catalogue has it, the
 * assistant's view with a ceiling, the star; and on its day, if starred, the ring: the
 * reserve, a sealed bid in the auctioneer's steps, and the result with the room's bids.
 */
export default function SaleLotScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const shortlist = useWorldStore((s) => s.world?.player?.sale_shortlist ?? NO_STARS);
  const toggle = useWorldStore((s) => s.toggleShortlist);
  const bidInRing = useWorldStore((s) => s.bidInRing);
  const year = world ? Number(world.current_date.slice(0, 4)) : 0;
  const lots = useMemo(() => (world ? catalogue(world, year) : []), [world, year]);
  const lot = lots.find((l) => l.horse.id === id);
  const inRing = useMemo(
    () => (world ? lotsInRing(world).some((l) => l.horse.id === id) : false),
    [world, id],
  );
  const view = useMemo(() => (world && lot ? lotView(world, lot) : null), [world, lot]);
  const [bid, setBid] = useState<number | null>(null);
  const [result, setResult] = useState<LotResult | null>(null);
  if (!world || !lot) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Lot not found.</BodyText>
        </Pane>
      </Screen>
    );
  }
  const starred = shortlist.includes(lot.horse.id);
  const amount = bid ?? lot.reserve;
  const problem = inRing ? saleBidProblem(world, lot.horse.id, amount) : null;
  const filly = lot.horse.sex === "filly";
  const outcome = lotOutcome(lot, stable?.name ?? null);
  const nextInRing = lotsInRing(world).find((l) => l.horse.id !== lot.horse.id);
  const stepOf = (x: number) => (x < 20_000 ? 500 : x < 100_000 ? 1_000 : 5_000);

  const settle = (b: number | null) => {
    const r = bidInRing(lot.horse.id, b);
    if (!r.ok) {
      showToast("Couldn't bid", r.reason);
      return;
    }
    setResult(r.result);
    if (r.result.winner === "player") {
      showToast(
        `Bought · Lot ${lot.number}`,
        `${saleMoney(r.result.price ?? 0)}; home on 1 November`,
      );
    }
  };

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/sale"))}
        style={styles.back}
      >
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Caption color={colors.accent}>The catalogue</Caption>
      </Pressable>
      <View style={styles.title}>
        <Label>
          Lot {lot.number} · Day {lot.book} · {formatShortDate(lot.day)}
        </Label>
        <DisplayText size={type.headline} weight={800} uppercase style={shadow.text}>
          {lot.horse.name}
        </DisplayText>
        <Caption style={shadow.text}>
          A {filly ? "filly" : "colt"} by {pedigreeName(lot.horse.sire_text)} out of{" "}
          {pedigreeName(lot.horse.dam_text)} · from {lot.vendor}
        </Caption>
      </View>
      <HeadlineStrip
        items={[
          { value: estimateWords(lot), label: "Estimate" },
          { value: saleMoney(lot.reserve), label: "Reserve" },
          { value: saleMoney(lot.sire_fee), label: "Sire's fee" },
        ]}
      />
      <Pane padding={14} contentStyle={styles.gap}>
        <Label>The catalogue</Label>
        <BodyText>{lot.note}</BodyText>
      </Pane>
      {view ? (
        <Pane padding={14} contentStyle={styles.gap}>
          <Label>Our view</Label>
          <BodyText>{view.words}</BodyText>
          <Caption>Ceiling {saleMoney(view.ceiling)}, by your own eye: it can be wrong.</Caption>
        </Pane>
      ) : null}

      {result ? (
        <ResultPane result={result} stableName={stable?.name ?? null} />
      ) : outcome ? (
        <Pane padding={14}>
          <BodyText weight={700}>{outcome}</BodyText>
        </Pane>
      ) : inRing ? (
        <>
          <SectionHeader title="In the ring" />
          <Pane padding={14} contentStyle={styles.gap}>
            <View style={styles.amountRow}>
              <Button
                label="−"
                variant="secondary"
                height={44}
                onPress={() => setBid(Math.max(lot.reserve, toStep(amount - stepOf(amount - 1))))}
              />
              <View style={styles.amount}>
                <DisplayText size={type.headline} weight={800} align="center" color={colors.accent}>
                  {saleMoney(amount)}
                </DisplayText>
                <Caption align="center">
                  One sealed bid · the reserve is {saleMoney(lot.reserve)}
                </Caption>
              </View>
              <Button
                label="+"
                variant="secondary"
                height={44}
                onPress={() => setBid(toStep(amount + stepOf(amount)))}
              />
            </View>
            <Caption>
              Balance {saleMoney(stable?.balance ?? 0)} · after{" "}
              {saleMoney((stable?.balance ?? 0) - amount)}
            </Caption>
            {problem ? <BodyText color={colors.warn}>{problem}</BodyText> : null}
            <View style={styles.buttons}>
              <Button
                label={`Let ${filly ? "her" : "him"} go`}
                variant="secondary"
                flex
                height={44}
                onPress={() => settle(null)}
              />
              <Button
                label={`Bid ${saleMoney(amount)}`}
                flex
                height={44}
                disabled={problem !== null}
                onPress={() => settle(amount)}
              />
            </View>
          </Pane>
        </>
      ) : null}

      {result && nextInRing ? (
        <Button
          label={`Next in the ring · Lot ${nextInRing.number}`}
          onPress={() =>
            router.replace({ pathname: "/sale/[id]", params: { id: nextInRing.horse.id } })
          }
        />
      ) : null}
      {!result && !outcome ? (
        <Button
          label={starred ? "★ Starred · take it off" : "☆ Star it for the ring"}
          variant={starred ? "secondary" : "primary"}
          onPress={() => toggle(lot.horse.id)}
        />
      ) : null}
      {!result && !outcome && !inRing ? (
        <Caption style={shadow.text}>
          {starred
            ? `It comes into the ring for you on day ${lot.book}. Miss the day and it goes to the room.`
            : `Star it and it comes into the ring for you on day ${lot.book}; otherwise it sells to the room.`}
        </Caption>
      ) : null}
      <Caption style={[shadow.text, styles.foot]}>
        {OCTOBER.house} · the press can only guess: no yearling has a form line.
      </Caption>
    </Screen>
  );
}

function ResultPane({ result, stableName }: { result: LotResult; stableName: string | null }) {
  const ours = result.winner === "player";
  const buyer =
    result.winner === null
      ? "Bought back: nobody reached the reserve"
      : ours
        ? `Ours at ${saleMoney(result.price ?? 0)}`
        : `Sold to ${result.bids.find((b) => b.bidder.id === result.winner)?.bidder.name ?? "the room"} for ${saleMoney(result.price ?? 0)}`;
  return (
    <Pane padding={14} contentStyle={styles.gap}>
      <Label color={ours ? colors.good : colors.muted}>The hammer</Label>
      <BodyText weight={700}>{buyer}</BodyText>
      {result.playerBid !== null ? (
        <Caption>We bid {saleMoney(result.playerBid)}.</Caption>
      ) : (
        <Caption>We let it go.</Caption>
      )}
      {result.bids.map((b) => (
        <Caption key={b.bidder.id}>
          {b.bidder.name}: {b.bid === null ? "sat on their hands" : saleMoney(b.bid)}
        </Caption>
      ))}
      {ours && stableName ? <Caption>Home on 1 November to be broken in.</Caption> : null}
    </Pane>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start" },
  title: { gap: 2 },
  gap: { gap: 6 },
  amountRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  amount: { flex: 1 },
  buttons: { flexDirection: "row", gap: 8 },
  foot: { marginTop: space[2] },
});
