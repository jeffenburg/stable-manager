import { type Horse, orderBlocked, orderOn, type Race, SELLER } from "@stable/sim";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { ageSex, flatMark } from "../../lib/horse";
import type { RacecardRow } from "../../lib/racecard";
import { usePlayerStable } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  ListRow,
  Pane,
  SectionHeader,
  space,
  type,
} from "../../ui";

/**
 * Claimers and sellers on the race card (DESIGN.md §12 "Claimers and sellers"; 6 Dec 2026):
 * every other yard's runner with what the player has lodged on it, and for a seller the
 * player's own runners with whether they would be bought back. Tapping a row opens the sheet.
 */
export function RaceOrders({ race, rows }: { race: Race; rows: readonly RacecardRow[] }) {
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const [open, setOpen] = useState<Horse | null>(null);
  if (!world || !stable) return null;
  if (race.race_type !== "claimer" && race.race_type !== "seller") return null;
  if (race.status === "run" || race.status === "abandoned") return null;
  const claimer = race.race_type === "claimer";
  const price = race.conditions.claiming_price ?? 0;
  // Ours in a seller only when owned outright: an owner's horse is theirs to keep.
  const listed = rows.filter((r) =>
    r.ours ? !claimer && r.horse.owner_id === stable.trainer_person : true,
  );
  if (listed.length === 0) return null;

  const status = (row: RacecardRow): { text: string; color: string } => {
    const order = orderOn(world, race.id, row.horse.id);
    if (row.ours) {
      return order?.kind === "let_go"
        ? { text: "Let go", color: colors.warn }
        : { text: "Buy back", color: colors.good };
    }
    if (order?.kind === "claim") return { text: "Claimed", color: colors.accent };
    if (order?.kind === "bid" && order.limit !== null) {
      return { text: `Bid ${formatMoney(order.limit)}`, color: colors.accent };
    }
    return { text: claimer ? "Claim ›" : "Bid ›", color: colors.muted };
  };

  return (
    <>
      <SectionHeader
        title={claimer ? `Claims · ${formatMoney(price)}` : "If it wins: the auction"}
        right={<Caption>{claimer ? "settled after the race" : "the winner only"}</Caption>}
      />
      <Pane>
        {listed.map((row, i) => {
          const s = status(row);
          return (
            <ListRow
              key={row.horse.id}
              title={row.horse.name}
              subtitle={`${ageSex(row.horse, world.current_date)} · OR ${flatMark(row.horse) ?? "—"}${row.ours ? " · ours" : ""}`}
              right={<Caption color={s.color}>{s.text}</Caption>}
              highlighted={row.ours}
              onPress={() => setOpen(row.horse)}
              last={i === listed.length - 1}
            />
          );
        })}
      </Pane>
      {open ? <OrderSheet race={race} horse={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** One runner's order: claim it, bid for it if it wins, or (ours) buy back or let go. */
function OrderSheet({ race, horse, onClose }: { race: Race; horse: Horse; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const lodge = useWorldStore((s) => s.lodgeOrder);
  const withdraw = useWorldStore((s) => s.withdrawOrder);
  const order = world ? orderOn(world, race.id, horse.id) : null;
  const ours = horse.stable_id === stable?.id;
  const claimer = race.race_type === "claimer";
  const price = race.conditions.claiming_price ?? 0;
  const [limit, setLimit] = useState(order?.limit ?? SELLER.openingBid * 2);
  const [message, setMessage] = useState<string | null>(null);
  if (!world || !stable) return null;

  const balance = stable.balance;
  const kind = ours ? "let_go" : claimer ? "claim" : "bid";
  const blocked = orderBlocked(world, race.id, horse.id, kind, kind === "bid" ? limit : null);
  const step = limit < 20_000 ? SELLER.step : 1_000;
  const submit = () => {
    const r = lodge(race.id, horse.id, kind, kind === "bid" ? limit : null);
    if (!r.ok) {
      setMessage(`${r.reason}.`);
      return;
    }
    showToast(
      kind === "claim"
        ? `Claim lodged · ${horse.name}`
        : kind === "bid"
          ? `Bid lodged · ${horse.name}`
          : `${horse.name} · let go if it wins`,
      kind === "claim"
        ? `${formatMoney(price)} if the claim stands; settled after the race`
        : kind === "bid"
          ? `Up to ${formatMoney(limit)} if it wins`
          : "Sold at the auction to the best bid",
    );
    onClose();
  };
  const takeBack = () => {
    withdraw(race.id, horse.id);
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>
              {ours ? "If it wins the seller" : claimer ? "Claim a runner" : "Bid if it wins"}
            </Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {horse.name}
            </DisplayText>
            <Caption>
              {ageSex(horse, world.current_date)} · OR {flatMark(horse) ?? "—"}
            </Caption>
          </View>

          {ours ? (
            <BodyText size={type.row} color={colors.textSoft}>
              A seller's winner goes to auction straight after the race. Unless you let {horse.name}{" "}
              go, the yard buys the horse back whenever the bidding stays under its market value (
              {formatMoney(horse.value)}), which costs nothing. Let it go and it sells to the best
              bid.
            </BodyText>
          ) : claimer ? (
            <BodyText size={type.row} color={colors.textSoft}>
              Claim {horse.name} for {formatMoney(price)}, the race's price. The claim is settled
              once the race is run, wherever it finishes; if another yard claims it too, a draw
              decides. The horse comes to you owned outright. Balance after:{" "}
              {formatMoney(balance - price)}.
            </BodyText>
          ) : (
            <>
              <BodyText size={type.row} color={colors.textSoft}>
                If {horse.name} wins, it goes to auction. You bid up to your limit and pay one step
                over the next best bid, never more than the limit; the winner's yard may buy it
                back. Nothing happens if it loses.
              </BodyText>
              <View style={styles.amountRow}>
                <Button
                  label="−"
                  variant="secondary"
                  height={44}
                  onPress={() => setLimit((a) => Math.max(SELLER.openingBid, a - step))}
                />
                <View style={styles.amount}>
                  <DisplayText
                    size={type.headline}
                    weight={800}
                    align="center"
                    color={colors.accent}
                  >
                    {formatMoney(limit)}
                  </DisplayText>
                  <Caption align="center">
                    Your limit · balance after at most {formatMoney(balance - limit)}
                  </Caption>
                </View>
                <Button
                  label="+"
                  variant="secondary"
                  height={44}
                  onPress={() => setLimit((a) => a + step)}
                />
              </View>
            </>
          )}

          {message || blocked ? (
            <BodyText size={type.row} color={colors.warn}>
              {message ?? `${blocked}.`}
            </BodyText>
          ) : null}

          <View style={styles.buttons}>
            {order ? (
              <Button
                label={ours ? "Buy it back" : claimer ? "Withdraw claim" : "Withdraw bid"}
                variant="secondary"
                flex
                height={44}
                onPress={takeBack}
              />
            ) : (
              <Button label="Not now" variant="secondary" flex height={44} onPress={onClose} />
            )}
            {ours && order?.kind === "let_go" ? null : (
              <Button
                label={
                  ours
                    ? "Let it go"
                    : claimer
                      ? `Claim · ${formatMoney(price)}`
                      : order
                        ? "Change bid"
                        : "Lodge bid"
                }
                flex
                height={44}
                disabled={blocked !== null || (kind === "claim" && order !== null)}
                onPress={submit}
              />
            )}
          </View>
        </Pane>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: 12 },
  amountRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  amount: { flex: 1 },
  buttons: { flexDirection: "row", gap: 8 },
});
