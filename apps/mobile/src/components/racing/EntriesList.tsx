import { useMemo } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { entriesAhead } from "../../lib/season";
import { useWorldStore } from "../../state/world-store";
import { BodyText, colors, Pane, space } from "../../ui";
import { EntryAheadRow } from "./EntryAheadRow";

/**
 * My entries (DESIGN.md §14; a list since 4 Dec 2026, replacing the month calendar): every
 * entry and target of ours from today, soonest first, with the days to go in large type, the
 * horse, the race and where it stands. A row opens the race card.
 */
export function EntriesList({ header }: { header: React.ReactNode }) {
  const world = useWorldStore((s) => s.world);
  const rows = useMemo(() => (world ? entriesAhead(world) : []), [world]);
  if (!world) return null;
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {header}
      <Pane paddingVertical={2}>
        {rows.length === 0 ? (
          <BodyText color={colors.muted} style={styles.empty}>
            Nothing entered or aimed at. Find a race from a horse, or in Races.
          </BodyText>
        ) : null}
        {rows.map((row, i) => (
          <EntryAheadRow key={row.key} row={row} world={world} last={i === rows.length - 1} />
        ))}
      </Pane>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: space[3], paddingBottom: space[4] },
  empty: { padding: 12 },
});
