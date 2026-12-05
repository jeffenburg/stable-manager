import type { InspectionReport, SaleBrief } from "@stable/sim";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
 * Shopping with a brief, on screen (DESIGN.md §11, parts 2 to 4; 5 Dec 2026): the brief's
 * sheet and the catalogue's brief line, and a lot's inspection, for both sales.
 */

const TRIPS = [
  ["any", "Any trip"],
  ["sprint", "Sprint"],
  ["mile", "Mile"],
  ["middle", "Middle distance"],
  ["staying", "Staying"],
] as const;
const SEXES = [
  ["any", "Colt or filly"],
  ["colt", "Colt"],
  ["filly", "Filly"],
] as const;
const MATURITY = [
  ["any", "Either"],
  ["early", "Forward"],
  ["late", "One for later"],
] as const;
const PRICES: ReadonlyArray<readonly [number | null, string]> = [
  [null, "No limit"],
  [10_000, "£10k"],
  [20_000, "£20k"],
  [30_000, "£30k"],
  [50_000, "£50k"],
  [100_000, "£100k"],
];

export const EMPTY_BRIEF: SaleBrief = {
  trip: "any",
  sex: "any",
  maturity: "any",
  experience: "any",
  max_price: null,
};

const EXPERIENCE = [
  ["any", "Either"],
  ["unraced", "Unraced"],
  ["raced", "Has run"],
] as const;

/** "A staying colt, one for later, up to £30k"; empty when the brief asks for nothing. */
export function briefWords(b: SaleBrief): string {
  if (
    b.trip === "any" &&
    b.sex === "any" &&
    b.maturity === "any" &&
    b.experience === "any" &&
    b.max_price === null
  )
    return "";
  const trip =
    b.trip === "any"
      ? ""
      : b.trip === "middle"
        ? "middle-distance "
        : `${b.trip === "sprint" ? "sprinting" : b.trip} `;
  const sex = b.sex === "any" ? "horse" : b.sex;
  const parts = [`A ${trip}${sex}`];
  if (b.maturity === "early") parts.push("forward");
  if (b.maturity === "late") parts.push("one for later");
  if (b.experience === "unraced") parts.push("unraced");
  if (b.experience === "raced") parts.push("with a run behind it");
  if (b.max_price !== null) parts.push(`up to £${Math.round(b.max_price / 1000)}k`);
  return parts.join(", ");
}

/** What the player is after: trip, colt or filly, forward or later, a top price. */
export function BriefSheet({
  brief,
  visible,
  onSave,
  onClose,
  adviser,
  experience = false,
  price = true,
}: {
  brief: SaleBrief | null;
  visible: boolean;
  onSave: (b: SaleBrief | null) => void;
  onClose: () => void;
  /** Who marks the lots, introduced: "Megan, your head lad". */
  adviser: string;
  /** Offer unraced or raced (the career-start sale; every October lot is unraced). */
  experience?: boolean;
  /** Offer a top price (October; at the career start the budget is the limit). */
  price?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<SaleBrief>(brief ?? EMPTY_BRIEF);
  useEffect(() => {
    if (visible) setDraft(brief ?? EMPTY_BRIEF);
  }, [visible, brief]);
  const set = (patch: Partial<SaleBrief>) => setDraft((d) => ({ ...d, ...patch }));
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          <View>
            <Label>The brief</Label>
            <DisplayText size={type.headline} weight={800} uppercase>
              What are we after?
            </DisplayText>
            <Caption>
              {adviser === "You" ? "You'll see" : `${adviser}, marks`} the lots that fit. You can
              still look at, and bid on, anything.
            </Caption>
          </View>
          <Row label="Trip">
            {TRIPS.map(([k, l]) => (
              <OptionPill
                key={k}
                label={l}
                selected={draft.trip === k}
                onPress={() => set({ trip: k })}
              />
            ))}
          </Row>
          <Row label="Colt or filly">
            {SEXES.map(([k, l]) => (
              <OptionPill
                key={k}
                label={l}
                selected={draft.sex === k}
                onPress={() => set({ sex: k })}
              />
            ))}
          </Row>
          <Row label="Forward or later">
            {MATURITY.map(([k, l]) => (
              <OptionPill
                key={k}
                label={l}
                selected={draft.maturity === k}
                onPress={() => set({ maturity: k })}
              />
            ))}
          </Row>
          {experience ? (
            <Row label="Unraced or raced">
              {EXPERIENCE.map(([k, l]) => (
                <OptionPill
                  key={k}
                  label={l}
                  selected={draft.experience === k}
                  onPress={() => set({ experience: k })}
                />
              ))}
            </Row>
          ) : null}
          {price ? (
            <Row label="Top price">
              {PRICES.map(([k, l]) => (
                <OptionPill
                  key={l}
                  label={l}
                  selected={draft.max_price === k}
                  onPress={() => set({ max_price: k })}
                />
              ))}
            </Row>
          ) : null}
          {briefWords(draft) ? (
            <BodyText size={type.row} color={colors.textSoft}>
              {briefWords(draft)}.
            </BodyText>
          ) : null}
          <View style={styles.buttons}>
            <Button
              label={brief ? "Clear the brief" : "No brief"}
              variant="secondary"
              flex
              height={44}
              onPress={() => {
                onSave(null);
                onClose();
              }}
            />
            <Button
              label="Set the brief"
              flex
              height={44}
              onPress={() => {
                onSave(draft);
                onClose();
              }}
            />
          </View>
        </Pane>
      </View>
    </Modal>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Label>{label}</Label>
      {/* One line that scrolls sideways, never folding onto a second (5 Dec 2026). */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pills}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** The catalogue's brief line: what we are after, and the stand-in's count. */
export function BriefPane({
  brief,
  count,
  onEdit,
  visits,
}: {
  brief: SaleBrief | null;
  /** "Lucy: 14 fit, 3 of them on day one" */
  count: string;
  onEdit: () => void;
  /** "Visits: 2 of 3 left" */
  visits: string;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Change the brief" onPress={onEdit}>
      <Pane paddingHorizontal={14} paddingVertical={10} contentStyle={styles.briefPane}>
        <View style={styles.briefHead}>
          <Label>The brief</Label>
          <Caption color={colors.accent}>{brief ? "Change ›" : "Set one ›"}</Caption>
        </View>
        <BodyText weight={700}>
          {brief
            ? briefWords(brief) || "Anything that catches the eye"
            : "No brief yet: what are we after?"}
        </BodyText>
        <View style={styles.briefFoot}>
          <Caption>{count}</Caption>
          <Caption>{visits}</Caption>
        </View>
      </Pane>
    </Pressable>
  );
}

/**
 * A lot's inspection: before, the adviser won't price it and Inspect spends a visit; after,
 * the trainer's own look: quality, a ceiling, the trip, how forward, the vet.
 */
export function InspectionPane({
  report,
  adviser,
  left,
  allowed,
  onInspect,
}: {
  report: InspectionReport | null;
  adviser: string;
  left: number;
  allowed: number;
  onInspect: () => void;
}) {
  if (!report) {
    return (
      <Pane
        paddingVertical={12}
        paddingHorizontal={14}
        leftBorder={colors.accent}
        contentStyle={styles.gap}
      >
        <BodyText size={13} italic>
          "I'd want to see this one before I put a number on it."{" "}
          <BodyText size={13} color={colors.muted}>
            — {adviser}
          </BodyText>
        </BodyText>
        <Button
          label={
            left > 0 ? `Inspect · ${left} of ${allowed} visits left` : "No visits left at this sale"
          }
          variant="secondary"
          height={44}
          disabled={left <= 0}
          onPress={onInspect}
        />
        <Caption>You can still bid without seeing it.</Caption>
      </Pane>
    );
  }
  return (
    <Pane
      paddingVertical={12}
      paddingHorizontal={14}
      leftBorder={colors.accent}
      contentStyle={styles.gap}
    >
      <View style={styles.briefHead}>
        <Label color={colors.accent}>Your look</Label>
        {report.underpriced ? <Tag label="Under-priced?" tone="good" /> : null}
      </View>
      <BodyText weight={700}>{report.quality}</BodyText>
      <BodyText size={13} italic>
        "{report.words}"
      </BodyText>
      <Fact label="Trip" value={report.trip} />
      {report.forward ? <Fact label="Forward" value={report.forward} /> : null}
      <Fact label="Vet" value={report.vet ?? "Clean."} warn={report.vet !== null} />
    </Pane>
  );
}

function Fact({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={styles.fact}>
      <Caption style={styles.factLabel}>{label}</Caption>
      <BodyText size={type.row} color={warn ? colors.warn : colors.text} style={styles.factValue}>
        {value}
      </BodyText>
    </View>
  );
}

/** A small mark on a catalogue line: Fits, Seen, Under-priced? */
export function Tag({
  label,
  tone = "accent",
}: {
  label: string;
  tone?: "accent" | "good" | "quiet";
}) {
  const bg =
    tone === "good"
      ? "rgba(79,201,138,0.22)"
      : tone === "quiet"
        ? "rgba(255,255,255,0.08)"
        : "rgba(240,138,36,0.22)";
  const fg = tone === "good" ? "#9fe3c0" : tone === "quiet" ? colors.muted : colors.accent;
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <DisplayText size={10} weight={800} uppercase tracking={0.08} color={fg}>
        {label}
      </DisplayText>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: 12 },
  row: { gap: 6 },
  pills: { flexDirection: "row", gap: 6 },
  buttons: { flexDirection: "row", gap: 8 },
  briefPane: { gap: 4 },
  briefHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  briefFoot: { flexDirection: "row", justifyContent: "space-between" },
  gap: { gap: 8 },
  fact: { flexDirection: "row", gap: 10 },
  factLabel: { width: 58, paddingTop: 2 },
  factValue: { flex: 1 },
  tag: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3 },
});
