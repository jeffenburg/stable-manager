import {
  claimRisk,
  eligibilityContext,
  type Horse,
  isEligible,
  type SilksSpec,
  silksFor,
} from "@stable/sim";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatDayMonth, formatMoney, formatShortDate } from "../../lib/format";
import { ageSex, flatMark, typeCode } from "../../lib/horse";
import type { RaceContext } from "../../lib/racecard";
import { distanceLabel, raceTitle, shortTrackName } from "../../lib/races";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  NumberText,
  Pane,
  Pill,
  space,
  type,
  typeColors,
} from "../../ui";
import { Silks } from "../Silks";

interface EntrySheetProps {
  ctx: RaceContext;
  fee: number;
  /** Horse ids already entered in this race. */
  entered: ReadonlySet<string>;
  visible: boolean;
  onClose: () => void;
  /**
   * Opened from a horse's Find a race (7 Dec 2026, the user: "in a big stable it can be confusing
   * which one you were wanting to enter"): that horse only, eligible or not, with a link to the rest.
   */
  onlyHorseId?: string;
}

/**
 * The entry sheet: the player's horses against this race, eligible ones
 * tappable, with the fee and the balance after it. The sim does the checks;
 * this only shows its answer.
 */
export function EntrySheet({ ctx, fee, entered, visible, onClose, onlyHorseId }: EntrySheetProps) {
  const [showAll, setShowAll] = useState(false);
  const insets = useSafeAreaInsets();
  const horses = usePlayerHorses();
  const stable = usePlayerStable();
  const currentDate = useWorldStore((s) => s.world?.current_date ?? "");
  const world = useWorldStore((s) => s.world);
  const enterHorse = useWorldStore((s) => s.enterHorse);
  const [message, setMessage] = useState<string | null>(null);
  /** The horse awaiting confirmation. */
  const [pending, setPending] = useState<Horse | null>(null);
  const supplementary = ctx.race.pattern_level !== null && currentDate > ctx.race.entries_close_at;

  // Only horses that can run, plus any already in: the sheet is for choosing, not auditing.
  const all = horses.map((horse) => ({
    horse,
    entered: entered.has(horse.id),
    result: isEligible(
      horse,
      ctx.race,
      world ? eligibilityContext(world, ctx.fixture.date) : { raceDate: ctx.fixture.date },
    ),
  }));
  const rows = all.filter((r) => r.result.eligible || r.entered);
  // From a horse's page: that horse, with why if it cannot run.
  const shown = onlyHorseId && !showAll ? all.filter((r) => r.horse.id === onlyHorseId) : rows;

  // From a horse's page: straight to its confirmation when it can run (7 Dec 2026, the user:
  // "may as well just have the button straight up say Enter X"); otherwise the sheet shows why.
  const direct = onlyHorseId
    ? all.find((r) => r.horse.id === onlyHorseId && r.result.eligible && !r.entered)?.horse
    : undefined;
  useEffect(() => {
    if (visible && direct) setPending(direct);
    if (!visible) setShowAll(false);
  }, [visible, direct]);

  const onPick = (horse: Horse) => {
    setMessage(null);
    setPending(horse);
  };

  const onConfirm = () => {
    if (!pending) return;
    const result = enterHorse(pending.id, ctx.race.id);
    setPending(null);
    if (result.ok) {
      setMessage(null);
      showToast(
        `Entered · ${pending.name}`,
        `${raceTitle(ctx.race)} · ${shortTrackName(ctx.track.name)} ${formatShortDate(ctx.fixture.date)} ${ctx.race.off_time} · fee ${formatMoney(fee)}`,
      );
      onClose();
    } else {
      setMessage(`${pending.name}: ${result.reason}.`);
    }
  };

  const close = () => {
    setPending(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={close} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pane variant="sheet" padding={14} contentStyle={styles.content}>
          {pending ? (
            <>
              <View>
                <Label>Confirm entry</Label>
                <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
                  {pending.name}
                </DisplayText>
                <Caption>
                  {ageSex(pending, currentDate)} · {typeCode(pending)} · OR{" "}
                  {flatMark(pending) ?? "—"}
                </Caption>
              </View>
              <View style={styles.confirmRows}>
                <ConfirmRow label="Race" value={raceTitle(ctx.race)} />
                <ConfirmRow
                  label="When"
                  value={`${formatShortDate(ctx.fixture.date)} · ${ctx.race.off_time} · ${shortTrackName(ctx.track.name)}`}
                />
                <ConfirmRow
                  label="Trip"
                  value={`${distanceLabel(ctx.race)} · ${ctx.course.name}`}
                />
                <ConfirmRow
                  label={supplementary ? "Supplementary fee" : "Entry fee"}
                  value={formatMoney(fee)}
                  tone={colors.accent}
                />
                <ConfirmRow
                  label="Balance after"
                  value={formatMoney((stable?.balance ?? 0) - fee)}
                  tone={(stable?.balance ?? 0) - fee < 0 ? colors.warn : undefined}
                />
                <ConfirmRow
                  label="Declarations"
                  value={`${formatDayMonth(ctx.race.decs_close_at)} · fee refunded only if balloted out`}
                />
              </View>
              {/* Claimers and sellers (6 Dec 2026): what running here can cost you. */}
              {ctx.race.race_type === "claimer" && ctx.race.conditions.claiming_price ? (
                <BodyText
                  size={type.row}
                  color={claimRisk(pending, ctx.race) ? colors.warn : colors.textSoft}
                >
                  {`Any yard can claim ${pending.name} for ${formatMoney(ctx.race.conditions.claiming_price)} after the race. `}
                  {claimRisk(pending, ctx.race) === "worth_more"
                    ? `Worth ${formatMoney(pending.value)}: expect a claim.`
                    : claimRisk(pending, ctx.race) === "about"
                      ? `Worth about that (${formatMoney(pending.value)}): a claim is possible.`
                      : `Worth ${formatMoney(pending.value)}: a claim is unlikely.`}
                </BodyText>
              ) : ctx.race.race_type === "seller" ? (
                <BodyText size={type.row} color={colors.textSoft}>
                  {pending.owner_id === stable?.trainer_person
                    ? `If ${pending.name} wins, the horse goes to auction. You buy back up to its market value (${formatMoney(pending.value)}) unless you choose to let it go on the race card.`
                    : `If ${pending.name} wins, the horse goes to auction and the owner buys it back.`}
                </BodyText>
              ) : null}
              <View style={styles.buttons}>
                <Button
                  label="Back"
                  variant="secondary"
                  flex
                  height={44}
                  onPress={() => setPending(null)}
                />
                <Button label="Confirm entry" flex height={44} onPress={onConfirm} />
              </View>
            </>
          ) : null}
          <View style={pending ? styles.hidden : undefined}>
            <Label>Enter a horse</Label>
            <DisplayText size={type.headline} weight={800} uppercase numberOfLines={1}>
              {raceTitle(ctx.race)}
            </DisplayText>
            <Caption>
              Fee {formatMoney(fee)}
              {ctx.race.pattern_level !== null && currentDate > ctx.race.entries_close_at
                ? " (supplementary)"
                : ""}{" "}
              · balance after {formatMoney((stable?.balance ?? 0) - fee)}
            </Caption>
          </View>
          <ScrollView style={[styles.list, pending ? styles.hidden : undefined]} bounces={false}>
            {shown.length === 0 ? (
              <BodyText color={colors.muted} style={styles.empty}>
                None of your horses can run in this race.
              </BodyText>
            ) : null}
            {shown.map(({ horse, entered: already, result }, i) => {
              const can = result.eligible && !already;
              return (
                <Pressable
                  key={horse.id}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !can }}
                  disabled={!can}
                  onPress={() => onPick(horse)}
                  android_ripple={{ color: "rgba(255,255,255,0.08)" }}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.pressed,
                    i === shown.length - 1 && styles.last,
                  ]}
                >
                  {/* The silks and the type chip (4 Dec 2026): the horse at a glance, as on the Yard. */}
                  <View style={[styles.silks, !can && styles.faded]}>
                    {world && silksFor(world, horse) ? (
                      <Silks spec={silksFor(world, horse) as SilksSpec} size={26} framed={false} />
                    ) : null}
                  </View>
                  <View style={styles.text}>
                    <View style={styles.nameRow}>
                      <DisplayText
                        size={type.numberMd}
                        weight={700}
                        color={can ? colors.text : colors.muted}
                        numberOfLines={1}
                        style={styles.name}
                      >
                        {horse.name}
                      </DisplayText>
                      <Pill label={typeCode(horse)} color={typeColors[typeCode(horse)]} />
                    </View>
                    <Caption numberOfLines={2}>
                      {ageSex(horse, currentDate)}
                      {result.eligible ? "" : ` · ${result.reasons.join(", ")}`}
                    </Caption>
                  </View>
                  <NumberText value={flatMark(horse)} size={type.numberMd} style={styles.mark} />
                  <DisplayText
                    size={type.numberSm}
                    weight={700}
                    color={already ? colors.accent : can ? colors.good : colors.faint}
                    align="right"
                    style={styles.status}
                  >
                    {already ? "Entered" : can ? "Enter" : "No"}
                  </DisplayText>
                </Pressable>
              );
            })}
          </ScrollView>
          {onlyHorseId && !showAll && rows.length > shown.length ? (
            <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} hitSlop={6}>
              <Caption style={styles.showAll}>Show every horse</Caption>
            </Pressable>
          ) : null}
          {message ? (
            <BodyText size={type.row} color={colors.warn}>
              {message}
            </BodyText>
          ) : null}
          {pending ? null : (
            <Button label="Close" variant="secondary" height={44} onPress={close} />
          )}
        </Pane>
      </View>
    </Modal>
  );
}

function ConfirmRow({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={styles.confirmRow}>
      <Label>{label}</Label>
      <BodyText size={type.row} weight={600} color={tone} style={styles.confirmValue}>
        {value}
      </BodyText>
    </View>
  );
}

const styles = StyleSheet.create({
  showAll: { textAlign: "center", textDecorationLine: "underline" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  content: { gap: space[3] },
  list: { maxHeight: 360 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  text: { flex: 1, minWidth: 0 },
  silks: { width: 28, alignItems: "center" },
  faded: { opacity: 0.45 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flexShrink: 1 },
  mark: { width: 30 },
  status: { width: 56 },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  last: { borderBottomWidth: 0 },
  empty: { paddingVertical: 12 },
  hidden: { display: "none" },
  confirmRows: { gap: 6 },
  confirmRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  confirmValue: { flex: 1, textAlign: "right" },
  buttons: { flexDirection: "row", gap: 8 },
});
