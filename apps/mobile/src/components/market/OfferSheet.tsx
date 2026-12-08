import { type Horse, offerBlocked, offerGuide, postSaleUntil } from "@stable/sim";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney, formatShortDate } from "../../lib/format";
import { ageSex, flatMark, typeCode } from "../../lib/horse";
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
  OptionPill,
  Pane,
  space,
  type,
} from "../../ui";

/**
 * Make an offer for a horse in another yard (DESIGN.md §12 "Offers"; built 4 Dec 2026). The
 * guide is what horses of about its rating are worth; the owner answers in the morning.
 */
export function OfferSheet({
  horse,
  yardName,
  visible,
  onClose,
}: {
  horse: Horse;
  yardName: string;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const makeOffer = useWorldStore((s) => s.makeOffer);
  const guide = world ? offerGuide(world, horse) : 0;
  // A yearling the room bought at the sale (7 Dec 2026): the guide is its hammer price.
  const postSale = postSaleUntil(horse);
  const [amount, setAmount] = useState(guide);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setAmount(guide);
      setMessage(null);
    }
  }, [visible, guide]);
  if (!world) return null;
  const step = amount < 10_000 ? 500 : amount < 50_000 ? 1_000 : 5_000;
  const blocked = offerBlocked(world, horse.id, amount);
  const balance = stable?.balance ?? 0;
  const presets = [
    { label: "Guide", value: guide },
    { label: "+25%", value: Math.round((guide * 1.25) / 500) * 500 },
    { label: "+50%", value: Math.round((guide * 1.5) / 500) * 500 },
    { label: "Double", value: guide * 2 },
  ];
  const submit = () => {
    const r = makeOffer(horse.id, amount);
    if (r.ok) {
      showToast(
        `Offer made · ${horse.name}`,
        `${formatMoney(amount)} to ${yardName}; they'll answer in the morning`,
      );
      onClose();
    } else setMessage(`${r.reason}.`);
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>Make an offer</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {horse.name}
            </DisplayText>
            <Caption>
              {ageSex(horse, world.current_date)} · {typeCode(horse)} · OR {flatMark(horse) ?? "—"}{" "}
              · {yardName}
            </Caption>
          </View>
          <View style={styles.amountRow}>
            <Button
              label="−"
              variant="secondary"
              height={44}
              onPress={() => setAmount((a) => Math.max(500, a - step))}
            />
            <View style={styles.amount}>
              <DisplayText size={type.headline} weight={800} align="center" color={colors.accent}>
                {formatMoney(amount)}
              </DisplayText>
              <Caption align="center">
                {postSale && horse.sale
                  ? `Bought for ${formatMoney(guide)} at the sale, lot ${horse.sale.lot}`
                  : `Guide ${formatMoney(guide)} for a horse of this rating`}
              </Caption>
            </View>
            <Button
              label="+"
              variant="secondary"
              height={44}
              onPress={() => setAmount((a) => a + step)}
            />
          </View>
          <View style={styles.presets}>
            {presets.map((p) => (
              <OptionPill
                key={p.label}
                label={p.label}
                selected={amount === p.value}
                onPress={() => setAmount(p.value)}
              />
            ))}
          </View>
          <BodyText size={12} color={colors.textSoft}>
            {postSale
              ? `Just bought at the sale: the buyer will want the hammer price and a premium, and some won't sell at all. Until ${formatShortDate(postSale)}.`
              : "Owners rarely sell a horse they like: one with a target, a big entry, a high rating or a pattern win costs well over its worth."}{" "}
            Balance after, if they accept: {formatMoney(balance - amount)}.
          </BodyText>
          {message || blocked ? (
            <BodyText size={type.row} color={colors.warn}>
              {message ?? `${blocked}.`}
            </BodyText>
          ) : null}
          <View style={styles.buttons}>
            <Button label="Not now" variant="secondary" flex height={44} onPress={onClose} />
            <Button
              label={`Offer ${formatMoney(amount)}`}
              flex
              height={44}
              disabled={blocked !== null}
              onPress={submit}
            />
          </View>
        </Pane>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: 12 },
  amountRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  amount: { flex: 1 },
  presets: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  buttons: { flexDirection: "row", gap: 8 },
});
