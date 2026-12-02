import { Ionicons } from "@expo/vector-icons";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { formatMoney, formatShortDate } from "../../lib/format";
import { type CareerRow, careerCaption, lastPlayedWords } from "../../lib/saves";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  lines,
  Pane,
  Screen,
  shadow,
  tapTarget,
  type,
} from "../../ui";

/**
 * The Careers list (DESIGN.md §14 "Careers screen"), reached from Welcome's
 * Continue: saved careers as rows with Continue, delete with one
 * confirmation, and a career from another version offered a new career
 * instead of a crash.
 */
export function CareersScreen({
  now,
  onBack,
  onNew,
}: {
  now: string;
  onBack: () => void;
  onNew: () => void;
}) {
  const careers = useWorldStore((s) => s.careers);
  const careersError = useWorldStore((s) => s.careersError);
  const openError = useWorldStore((s) => s.openError);
  const openCareer = useWorldStore((s) => s.openCareer);
  const deleteCareer = useWorldStore((s) => s.deleteCareer);
  const clearOpenError = useWorldStore((s) => s.clearOpenError);

  const confirmDelete = (row: CareerRow) => {
    Alert.alert(
      `Delete ${row.name}?`,
      "The career and every race it has run are removed from this phone. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => void deleteCareer(row.id) },
      ],
    );
  };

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
          <DisplayText size={13} weight={700} uppercase tracking={0.12} color={colors.accent}>
            Stable Manager
          </DisplayText>
          <DisplayText
            size={type.screenTitleLong}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            Careers
          </DisplayText>
        </View>
      </View>

      {openError ? (
        <Pane padding={14} leftBorder={colors.warn} contentStyle={styles.errorBody}>
          <BodyText weight={600}>{openErrorTitle(openError.reason)}</BodyText>
          <Caption>{openErrorBody(openError.reason, openError.detail)}</Caption>
          <View style={styles.errorButtons}>
            <Button label="Dismiss" variant="secondary" height={40} flex onPress={clearOpenError} />
            <Button label="New career" height={40} flex onPress={onNew} />
          </View>
        </Pane>
      ) : null}

      <Pane>
        {careers === null ? (
          <View style={styles.empty}>
            <Caption>{careersError ?? "Reading saves…"}</Caption>
          </View>
        ) : careers.length === 0 ? (
          <View style={styles.empty}>
            <BodyText color={colors.muted}>No careers yet. Start one below.</BodyText>
          </View>
        ) : (
          careers.map((row, i) => (
            <CareerRowView
              key={row.id}
              row={row}
              now={now}
              last={i === careers.length - 1}
              onOpen={() => void openCareer(row.id)}
              onDelete={() => confirmDelete(row)}
            />
          ))
        )}
      </Pane>

      <Button label="New career" height={52} onPress={onNew} />
    </Screen>
  );
}

function openErrorTitle(reason: "version" | "parse" | "missing"): string {
  if (reason === "version") return "Saved by another version of the game";
  if (reason === "missing") return "That career is no longer on this phone";
  return "This career could not be opened";
}

function openErrorBody(reason: "version" | "parse" | "missing", detail: string): string {
  if (reason === "version")
    return `The save stays on the phone untouched, but this build cannot read it (${detail}). Start a new career to keep playing.`;
  if (reason === "missing") return "It may have been deleted.";
  return `The save stays on the phone untouched. ${detail}`;
}

/** One career: stable name, where it stands, last played, Continue on tap, a bin on the right. */
function CareerRowView({
  row,
  now,
  last,
  onOpen,
  onDelete,
}: {
  row: CareerRow;
  now: string;
  last: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Continue ${row.name}`}
        onPress={onOpen}
        android_ripple={{ color: "rgba(255,255,255,0.08)" }}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
      >
        <View style={styles.rowText}>
          <DisplayText size={type.numberMd} weight={700} uppercase numberOfLines={1}>
            {row.name}
          </DisplayText>
          <Caption numberOfLines={1}>{careerCaption(row, formatShortDate, formatMoney)}</Caption>
          <Caption numberOfLines={1} color={colors.faint}>
            Seed {row.seed} · last played {lastPlayedWords(row.updated_at, now)}
          </Caption>
        </View>
        <DisplayText size={type.numberSm} weight={700} color={colors.accent} uppercase>
          Continue
        </DisplayText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Delete ${row.name}`}
        onPress={onDelete}
        hitSlop={6}
        style={({ pressed }) => [styles.bin, pressed && styles.pressed]}
      >
        <Ionicons name="trash-outline" size={18} color={colors.faint} />
      </Pressable>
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
  errorBody: { gap: 8 },
  errorButtons: { flexDirection: "row", gap: 8, marginTop: 4 },
  empty: { padding: 14 },
  row: {
    flexDirection: "row",
    alignItems: "stretch",
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  rowLast: { borderBottomWidth: 0 },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 60,
    paddingLeft: 12,
    paddingVertical: 8,
  },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  bin: { width: tapTarget, alignItems: "center", justifyContent: "center" },
  pressed: { backgroundColor: "rgba(255,255,255,0.04)" },
});
