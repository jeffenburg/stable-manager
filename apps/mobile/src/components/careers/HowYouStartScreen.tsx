import { Ionicons } from "@expo/vector-icons";
import {
  describeSilks,
  type FirstOwnerOption,
  lotLine,
  originWords,
  ownerDisplayName,
  ownerTraitLine,
  START,
} from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "../../lib/format";
import { feeWords, lotHeadline, ownerHorseLine, sampleLots, yardRecap } from "../../lib/start";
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

/**
 * How you start, 2 of 2 (DESIGN.md §14 "New career flow"): the yard in one
 * line, then two matching cards with an "or" between them and neither
 * pre-selected. Go to the sales opens the catalogue; Pick your first owner
 * confirms in a sheet and lands on Day one.
 */
export function HowYouStartScreen({
  onBack,
  onCatalogue,
}: {
  onBack: () => void;
  onCatalogue: () => void;
}) {
  const insets = useSafeAreaInsets();
  const start = useWorldStore((s) => s.start);
  const takeFirstOwner = useWorldStore((s) => s.takeFirstOwner);
  const [confirming, setConfirming] = useState<FirstOwnerOption | null>(null);
  if (!start?.world.player) return null;
  const player = start.world.player;
  const { world, sale, owners } = start;
  const date = world.current_date;

  return (
    <Screen>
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
        <View>
          <DisplayText
            size={13}
            weight={700}
            uppercase
            tracking={0.12}
            color={colors.accent}
            style={shadow.text}
          >
            New career · 2 of 2
          </DisplayText>
          <DisplayText
            size={type.screenTitleLong}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            How you start
          </DisplayText>
        </View>
      </View>
      <BodyText size={13} color={colors.textSoft} style={shadow.text}>
        {yardRecap(world, player)}
      </BodyText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go to the sales"
        onPress={onCatalogue}
      >
        <Pane padding={14} contentStyle={styles.card}>
          <View style={styles.cardHead}>
            <DisplayText size={24} weight={800} uppercase tracking={0.01}>
              Go to the sales
            </DisplayText>
            <Tag label="Harder" primary />
          </View>
          <BodyText size={13} color={colors.textSoft}>
            Spend up to {formatMoney(sale.budget)} on two or three horses of your own. You pay their
            keep; you keep everything they win. The catalogue has {sale.lots.length} lots, mostly
            unraced.
          </BodyText>
          <View style={styles.lotStrip}>
            {sampleLots(sale).map((lot) => (
              <View key={lot.number} style={styles.lotCell}>
                <Label>Lot {lot.number}</Label>
                <DisplayText size={15} weight={700} numberOfLines={1}>
                  {lotHeadline(lot)}
                </DisplayText>
                <Caption numberOfLines={1}>{lotLine(lot, world)}</Caption>
              </View>
            ))}
          </View>
          <View style={styles.cardFoot}>
            <Caption>Your silks on everything you buy</Caption>
            <DisplayText size={16} weight={700} color={colors.accent}>
              Open the catalogue ›
            </DisplayText>
          </View>
        </Pane>
      </Pressable>

      <View style={styles.or}>
        <View style={styles.orLine} />
        <DisplayText size={13} weight={700} uppercase tracking={0.14} color={colors.label}>
          or
        </DisplayText>
        <View style={styles.orLine} />
      </View>

      <Pane padding={14} contentStyle={styles.card}>
        <View style={styles.cardHead}>
          <DisplayText size={24} weight={800} uppercase tracking={0.01}>
            Pick your first owner
          </DisplayText>
          <Tag label="Gentler" />
        </View>
        <BodyText size={13} color={colors.textSoft}>
          An owner sends you two horses and pays the fees. You keep 10% of what they win, and them
          happy. Pick one of three.
        </BodyText>
        <View style={styles.ownerList}>
          {owners.map((option) => (
            <Pressable
              key={option.owner.id}
              accessibilityRole="button"
              accessibilityLabel={`${ownerDisplayName(option.owner)}, ${ownerTraitLine(option)}`}
              onPress={() => setConfirming(option)}
              style={({ pressed }) => [styles.ownerRow, pressed && styles.pressed]}
            >
              <Silks spec={option.owner.silks} size={32} label="Owner's silks" />
              <View style={styles.ownerText}>
                <DisplayText size={16} weight={700} numberOfLines={1}>
                  {ownerDisplayName(option.owner)}
                </DisplayText>
                <Caption numberOfLines={2}>{ownerTraitLine(option)}</Caption>
                <BodyText size={12} color={colors.textSoft} numberOfLines={2}>
                  {ownerHorseLine(option, date)}
                </BodyText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Pressable>
          ))}
        </View>
        <View style={styles.cardFoot}>
          <Caption>Their silks on their horses</Caption>
          <DisplayText size={16} weight={700} color={colors.accent}>
            Choose an owner ›
          </DisplayText>
        </View>
      </Pane>

      <Caption align="center" color={colors.faint} style={{ paddingBottom: insets.bottom + 8 }}>
        Either way you register your own silks today.
      </Caption>

      <ConfirmOwnerSheet
        option={confirming}
        date={date}
        onClose={() => setConfirming(null)}
        onConfirm={(option) => {
          setConfirming(null);
          void takeFirstOwner(option);
        }}
      />
    </Screen>
  );
}

function Tag({ label, primary = false }: { label: string; primary?: boolean }) {
  const g = primary ? gradients.accent : gradients.glass;
  return (
    <View style={styles.tag}>
      <LinearGradient colors={g.colors} locations={g.locations} style={StyleSheet.absoluteFill} />
      <DisplayText
        size={12}
        weight={700}
        tracking={0.06}
        color={primary ? colors.onAccent : colors.text}
      >
        {label}
      </DisplayText>
    </View>
  );
}

/** The confirmation: who they are, what they send, what they pay, where the horses come from. */
function ConfirmOwnerSheet({
  option,
  date,
  onClose,
  onConfirm,
}: {
  option: FirstOwnerOption | null;
  date: string;
  onClose: () => void;
  onConfirm: (option: FirstOwnerOption) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={option !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      {option ? (
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pane variant="sheet" padding={14} contentStyle={styles.sheetContent}>
            <View style={styles.previewRow}>
              <Silks spec={option.owner.silks} size={48} label="Owner's silks" />
              <View style={styles.ownerText}>
                <Label>Your first owner</Label>
                <DisplayText size={type.headline} weight={800} numberOfLines={1}>
                  {ownerDisplayName(option.owner)}
                </DisplayText>
                <Caption numberOfLines={2}>{ownerTraitLine(option)}</Caption>
              </View>
            </View>
            <View style={styles.rows}>
              <Row label="Horses" value={ownerHorseLine(option, date)} />
              <Row label="Fees" value={feeWords(option)} />
              <Row label="Silks" value={describeSilks(option.owner.silks)} />
              <Row label="From" value={originWords(option.origin)} />
              <Row
                label="Your share"
                value={`10% of prize money; the owner pays entries and transport. Keep per own horse would be ${formatMoney(START.keepPerMonth)} a month; theirs cost you nothing.`}
              />
            </View>
            <View style={styles.buttons}>
              <Button label="Back" variant="secondary" flex height={44} onPress={onClose} />
              <Button label="Take them on" flex height={44} onPress={() => onConfirm(option)} />
            </View>
          </Pane>
        </View>
      ) : null}
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Label>{label}</Label>
      <BodyText size={13} style={styles.rowValue}>
        {value}
      </BodyText>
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
  card: { gap: 8 },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardFoot: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, overflow: "hidden" },
  lotStrip: { flexDirection: "row", gap: 8, marginTop: 2 },
  lotCell: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.35)",
    gap: 1,
  },
  or: { flexDirection: "row", alignItems: "center", gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: lines.highlight },
  ownerList: { gap: 6, marginTop: 2 },
  ownerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  ownerText: { flex: 1, minWidth: 0, gap: 3 },
  pressed: { backgroundColor: "rgba(0,0,0,0.5)" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  sheetContent: { gap: space[3] },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  rows: { gap: 8 },
  row: { gap: 2, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: lines.row },
  rowValue: { lineHeight: 19 },
  buttons: { flexDirection: "row", gap: 8 },
});
