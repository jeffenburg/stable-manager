import { Ionicons } from "@expo/vector-icons";
import type { SilksSpec } from "@stable/sim";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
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
  shadow,
  space,
  tapTarget,
  type,
} from "../../ui";
import { Silks } from "../Silks";

/**
 * The sale's pieces (DESIGN.md §14 "New career flow", §11 "The yearling sale"): one look for
 * the career-start sale and the October sale (5 Dec 2026, when the October screens had been
 * built apart and looked like another game). Presentational only: each screen brings its data.
 */

/** The wide band at which a press number shows "?" (as in the Yard). */
export const UNKNOWN_SD = 10;

/** Back chevron, the gold kicker, the big title, and on a lot its subtitle and glass tags. */
export function SaleTitle({
  kicker,
  title,
  subtitle,
  tags,
  onBack,
  backLabel = "Back",
  right,
}: {
  kicker: string;
  title: string;
  subtitle?: string;
  tags?: readonly string[];
  onBack: () => void;
  backLabel?: string;
  /** Beside the title (the career-start catalogue's Leave). */
  right?: ReactNode;
}) {
  // A title alone sits level with the chevron; a lot's title block hangs from the top.
  const full = !!subtitle || (tags?.length ?? 0) > 0;
  return (
    <View style={[styles.header, full ? styles.headerTop : styles.headerCentre]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        onPress={onBack}
        hitSlop={8}
        style={styles.back}
      >
        <Ionicons name="chevron-back" size={24} color={colors.label} />
      </Pressable>
      <View style={[styles.titleBlock, full && styles.titleGap]}>
        <DisplayText
          size={13}
          weight={700}
          uppercase
          tracking={0.12}
          color={colors.accent}
          style={shadow.text}
        >
          {kicker}
        </DisplayText>
        <DisplayText
          size={type.screenTitleLong}
          weight={800}
          uppercase
          tracking={0.01}
          style={shadow.text}
        >
          {title}
        </DisplayText>
        {subtitle ? (
          <BodyText size={13} color={colors.textSoft} style={shadow.text}>
            {subtitle}
          </BodyText>
        ) : null}
        {tags && tags.length > 0 ? (
          <View style={styles.tags}>
            {tags.map((t) => (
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
            ))}
          </View>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

/** The catalogue's column heads: Lot · Horse · vendor · Estimate (and the star, in October). */
export function LotColumns({ star = false }: { star?: boolean }) {
  return (
    <View style={styles.columns}>
      <Label style={styles.colLot}>Lot</Label>
      <View style={styles.dotSpace} />
      <Label style={styles.colHorse}>Horse · vendor</Label>
      <Label>Estimate</Label>
      {star ? <View style={styles.starSpace} /> : null}
    </View>
  );
}

/** A band across the lot table: "Day 1 · Book 1 · Tue 13 Oct". */
export function LotBand({ label }: { label: string }) {
  return (
    <View style={styles.band}>
      <Label color={colors.accent}>{label}</Label>
    </View>
  );
}

/** One lot as a catalogue line: number, the vendor's colour, the headline and caption, the status. */
export function LotLine({
  number,
  dot,
  headline,
  caption,
  status,
  highlighted = false,
  last = false,
  onPress,
  accessory,
  tags,
}: {
  number: number;
  dot: string;
  headline: string;
  caption: string;
  status: ReactNode;
  highlighted?: boolean;
  last?: boolean;
  onPress?: () => void;
  /** Something after the status, outside the row's press (the October star). */
  accessory?: ReactNode;
  /** Small marks beside the headline: Fits, Seen, Under-priced? (DESIGN.md §11). */
  tags?: ReactNode;
}) {
  return (
    <View style={[styles.lineWrap, last && styles.rowLast]}>
      <Pressable
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={`Lot ${number}, ${headline}, ${caption}`}
        disabled={!onPress}
        onPress={onPress}
        style={[styles.row, highlighted && styles.rowRing]}
      >
        <DisplayText size={15} weight={700} color={colors.muted} style={styles.colLot} tracking={0}>
          {String(number)}
        </DisplayText>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <View style={styles.rowText}>
          <View style={styles.headRow}>
            <DisplayText size={16} weight={700} numberOfLines={1} style={styles.headText}>
              {headline}
            </DisplayText>
            {tags}
          </View>
          <Caption numberOfLines={1}>{caption}</Caption>
        </View>
        {status}
      </Pressable>
      {accessory}
    </View>
  );
}

/** The estimate in the status column, before a lot has sold. */
export function EstimateText({ text }: { text: string }) {
  return (
    <DisplayText size={14} weight={700} color={colors.label} tracking={0}>
      {text}
    </DisplayText>
  );
}

/** A lot's state in the status column: In the ring, Bought £x, Sold £x, Not sold. */
export function StatusTag({
  label,
  primary = false,
  background,
  colour,
}: {
  label: string;
  primary?: boolean;
  background?: string;
  colour?: string;
}) {
  return (
    <View style={[styles.statusTag, background ? { backgroundColor: background } : null]}>
      {primary ? (
        <LinearGradient
          colors={gradients.accent.colors}
          locations={gradients.accent.locations}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <DisplayText
        size={12}
        weight={700}
        tracking={0.06}
        color={primary ? colors.onAccent : (colour ?? colors.text)}
      >
        {label}
      </DisplayText>
    </View>
  );
}

export const TAG = {
  ring: { background: "rgba(79,201,138,0.2)", colour: "#9fe3c0" },
  lost: { background: "rgba(224,90,79,0.25)", colour: "#ffb3ab" },
  quiet: { background: "rgba(255,255,255,0.08)", colour: colors.muted },
} as const;

/** The press card: four numbers or "?" and a line of reading. */
export function PressCard({
  caption,
  speed,
  stamina,
  trip,
  going,
  reading,
}: {
  caption: string;
  speed: string;
  stamina: string;
  trip: string;
  going: string;
  reading: string;
}) {
  return (
    <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.press}>
      <Label>{caption}</Label>
      <View style={styles.pressGrid}>
        <View style={styles.pressColumn}>
          <PressRow label="Speed" value={speed} divider />
          <PressRow label="Trip" value={trip} />
        </View>
        <View style={styles.pressColumn}>
          <PressRow label="Stamina" value={stamina} divider />
          <PressRow label="Going" value={going} />
        </View>
      </View>
      <Caption>{reading}</Caption>
    </Pane>
  );
}

/** A press number: "?" while the band is wide. */
export function pressNumber(e: { mean: number; sd: number }): string {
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

/** The yard's view of a lot, in the adviser's words. */
export function AdviserQuote({ words, adviser }: { words: string; adviser: string }) {
  return (
    <Pane paddingVertical={10} paddingHorizontal={14} leftBorder={colors.accent}>
      <BodyText size={13} italic>
        "{words}"{" "}
        <BodyText size={13} color={colors.muted}>
          — {adviser}
        </BodyText>
      </BodyText>
    </Pane>
  );
}

/** The bidding panel: the reserve large, a stepper for your bid, Bid £x and Let him go. */
export function BiddingPanel({
  roomLine,
  reserve,
  bid,
  warn,
  canLower,
  canRaise,
  onLower,
  onRaise,
  footLeft,
  footRight,
  canBid,
  onBid,
  onLetGo,
  letGoLabel,
  problem,
}: {
  roomLine: string;
  reserve: string;
  bid: string;
  warn: boolean;
  canLower: boolean;
  canRaise: boolean;
  onLower: () => void;
  onRaise: () => void;
  footLeft: string;
  footRight: string;
  canBid: boolean;
  onBid: () => void;
  onLetGo: () => void;
  letGoLabel: string;
  /** Why the bid cannot go in, under the stepper. */
  problem?: string | null;
}) {
  return (
    <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.bidding}>
      <View style={styles.biddingHead}>
        <Label>Bidding</Label>
        <Caption>{roomLine}</Caption>
      </View>
      <View style={styles.current}>
        <DisplayText size={40} weight={800} tracking={0}>
          {reserve}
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
            disabled={!canLower}
            onPress={onLower}
          />
        </View>
        <View style={styles.yourBid}>
          <Label>Your bid</Label>
          <DisplayText size={26} weight={800} tracking={0} color={warn ? colors.warn : colors.text}>
            {bid}
          </DisplayText>
        </View>
        <View style={styles.stepButton}>
          <Button
            label="+"
            variant="secondary"
            height={48}
            accessibilityLabel="Raise your bid"
            disabled={!canRaise}
            onPress={onRaise}
          />
        </View>
      </View>
      <View style={styles.biddingFoot}>
        <Caption>{footLeft}</Caption>
        <Caption>{footRight}</Caption>
      </View>
      {problem ? (
        <BodyText size={type.row} color={colors.warn}>
          {problem}
        </BodyText>
      ) : null}
      <Button label={`Bid ${bid}`} height={50} disabled={!canBid} onPress={onBid} />
      <Button label={letGoLabel} variant="secondary" height={44} onPress={onLetGo} />
    </Pane>
  );
}

/** After the hammer: who got it and for how much, the room's bids, and the next step. */
export function HammerPane({
  label,
  headline,
  caption,
  silks,
  roomLine,
  button,
  bottom = 0,
  won,
}: {
  label: string;
  headline: string;
  caption: string;
  silks?: SilksSpec | null;
  roomLine?: string | null;
  button?: { label: string; onPress: () => void } | null;
  bottom?: number;
  /** Ours (5 Dec 2026, "almost easy to miss"): the horse and the price under a banner. */
  won?: { horse: string; price: string } | null;
}) {
  const reduced = useReducedMotion();
  if (won) {
    return (
      // A quiet rise into place: the banner and the words are the ceremony, not the motion.
      <Animated.View entering={reduced ? undefined : FadeInDown.duration(280)}>
        <Pane paddingVertical={0} paddingHorizontal={0} contentStyle={styles.won}>
          <View style={styles.wonBand}>
            <LinearGradient
              colors={gradients.accent.colors}
              locations={gradients.accent.locations}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="hammer" size={18} color={colors.onAccent} />
            <DisplayText size={13} weight={800} uppercase tracking={0.12} color={colors.onAccent}>
              The hammer falls · sold to you
            </DisplayText>
          </View>
          <View style={styles.wonBody}>
            {silks ? <Silks spec={silks} size={64} label="Your silks" /> : null}
            <View style={styles.resultText}>
              <DisplayText size={34} weight={800} uppercase tracking={0.01} color={colors.accent}>
                Yours!
              </DisplayText>
              <DisplayText size={type.headline} weight={800}>
                {won.horse}
              </DisplayText>
              <BodyText size={type.row} color={colors.textSoft}>
                Bought for {won.price}. {caption}
              </BodyText>
            </View>
          </View>
          {roomLine ? <Caption style={styles.wonRoom}>The room: {roomLine}</Caption> : null}
          {button ? (
            <View style={[styles.wonButton, { paddingBottom: Math.max(14, bottom) }]}>
              <Button label={button.label} height={48} onPress={button.onPress} />
            </View>
          ) : null}
        </Pane>
      </Animated.View>
    );
  }
  return (
    <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.result}>
      <View style={styles.resultHead}>
        {silks ? <Silks spec={silks} size={40} label="Your silks" /> : null}
        <View style={styles.resultText}>
          <Label>{label}</Label>
          <DisplayText size={type.headline} weight={800}>
            {headline}
          </DisplayText>
          <Caption>{caption}</Caption>
        </View>
      </View>
      {roomLine ? <Caption>The room: {roomLine}</Caption> : null}
      {button ? (
        <View style={{ paddingBottom: bottom }}>
          <Button label={button.label} height={48} onPress={button.onPress} />
        </View>
      ) : null}
    </Pane>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", gap: 6, paddingTop: 4 },
  headerTop: { alignItems: "flex-start" },
  headerCentre: { alignItems: "center" },
  back: {
    width: tapTarget,
    height: tapTarget,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -12,
  },
  titleBlock: { flex: 1, minWidth: 0 },
  titleGap: { gap: 4 },
  right: { alignSelf: "center" },
  tags: { flexDirection: "row", gap: 6, marginTop: 4 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, overflow: "hidden" },
  columns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 26,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: lines.strip,
  },
  colLot: { width: 26 },
  dotSpace: { width: 10 },
  colHorse: { flex: 1 },
  starSpace: { width: 34 },
  band: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.strip,
  },
  lineWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 52,
    paddingHorizontal: 10,
  },
  rowRing: { backgroundColor: "rgba(240,138,36,0.08)" },
  rowLast: { borderBottomWidth: 0 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  headText: { flexShrink: 1 },
  statusTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, overflow: "hidden" },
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
  result: { gap: space[3] },
  won: { gap: space[3] },
  wonBand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    overflow: "hidden",
  },
  wonBody: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14 },
  wonRoom: { paddingHorizontal: 14 },
  wonButton: { paddingHorizontal: 14 },
  resultHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  resultText: { flex: 1, minWidth: 0, gap: 2 },
});
