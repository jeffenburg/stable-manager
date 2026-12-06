import { type Likelihood, type RiderOption, riderOptions } from "@stable/sim";
import { useMemo } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  Pane,
  Pill,
  StarRating,
  space,
  type,
} from "../../ui";

/** Likely in green, Maybe in amber, Unlikely quiet. */
const TONE: Record<Likelihood, string | undefined> = {
  Likely: "#2f7d55",
  Maybe: "#9a6a1c",
  Unlikely: undefined,
};

/**
 * The booking sheet (DESIGN.md §7 "Booking a jockey"; brief 6.8 §3, 5 Dec 2026): the riders who
 * can do the weight and are free that day, the assistant's pick first with a reason, each with
 * stars, records and how likely their agent is to say yes. Ask one; the answer comes overnight.
 */
export function BookingSheet({
  entryId,
  horseName,
  visible,
  onAsk,
  onClose,
}: {
  entryId: string;
  horseName: string;
  visible: boolean;
  onAsk: (option: RiderOption) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const options = useMemo(
    () => (world && visible ? riderOptions(world, entryId).slice(0, 30) : []),
    [world, entryId, visible],
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>Book a jockey</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {horseName}
            </DisplayText>
            <Caption>Ask one at a time; the agent answers overnight.</Caption>
          </View>
          <ScrollView style={styles.list}>
            {options.map((o, i) => (
              <View key={o.jockey.id} style={[styles.row, i === options.length - 1 && styles.last]}>
                <View style={styles.flex}>
                  <View style={styles.nameRow}>
                    <BodyText weight={700} numberOfLines={1} style={styles.flexShrink}>
                      {o.jockey.first_name} {o.jockey.last_name}
                      {o.jockey.attributes.claim > 0 ? ` (${o.jockey.attributes.claim})` : ""}
                    </BodyText>
                    <StarRating value={o.stars} size={12} label={o.jockey.last_name} />
                  </View>
                  <Caption numberOfLines={1}>
                    {o.season.wins} from {o.season.rides} this season
                    {o.onHorse.rides > 0
                      ? ` · on this one ${o.onHorse.wins} from ${o.onHorse.rides}`
                      : ""}
                    {o.atCourse.rides > 0
                      ? ` · here ${o.atCourse.wins} from ${o.atCourse.rides}`
                      : ""}
                  </Caption>
                  {o.reason ? (
                    <Caption color={colors.accent} numberOfLines={1}>
                      {o.reason}
                    </Caption>
                  ) : null}
                </View>
                <View style={styles.right}>
                  {o.declined ? (
                    <Caption color={colors.muted}>Declined</Caption>
                  ) : (
                    <>
                      <Pill label={o.likelihood} variant="glass" color={TONE[o.likelihood]} />
                      <Button
                        label="Ask"
                        variant="secondary"
                        height={32}
                        onPress={() => onAsk(o)}
                      />
                    </>
                  )}
                </View>
              </View>
            ))}
          </ScrollView>
          <Button label="Close" variant="secondary" height={40} onPress={onClose} />
        </Pane>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: 10 },
  list: { maxHeight: 460 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  last: { borderBottomWidth: 0 },
  flex: { flex: 1, minWidth: 0, gap: 1 },
  flexShrink: { flexShrink: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  right: { alignItems: "flex-end", gap: 4 },
});
