import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { YardList } from "../../components/yard/YardList";
import { nextRunSortKey, ownerName } from "../../lib/horse";
import { sortHorses, YARD_SORTS, type YardSort } from "../../lib/yard-sort";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import { Caption, colors, DisplayText, NumberText, Screen, shadow, TabStrip, type } from "../../ui";

/** Yard: every horse in one dense table, sortable from the tab strip. */
export default function YardScreen() {
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  const [sort, setSort] = useState<YardSort>("next");

  const sorted = useMemo(() => {
    if (!world) return [];
    return sortHorses(horses, sort, {
      currentDate: world.current_date,
      ownerName: (h) => ownerName(world, h),
      nextRunKey: (h) => nextRunSortKey(h, world),
    });
  }, [horses, sort, world]);

  if (!world || !stable) return null;

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <View style={styles.titleRow}>
        <DisplayText
          size={type.screenTitle}
          weight={800}
          uppercase
          tracking={0.01}
          style={shadow.text}
        >
          Yard
        </DisplayText>
        <View style={styles.boxes}>
          <NumberText value={horses.length} size={type.headline} style={shadow.text} />
          <DisplayText size={type.sectionTab} color={colors.label} style={shadow.text}>
            {` / ${stable.box_count} boxes`}
          </DisplayText>
        </View>
      </View>

      <TabStrip items={YARD_SORTS} value={sort} onChange={setSort} />

      <YardList horses={sorted} world={world} />

      <Caption style={[styles.legend, shadow.text]}>
        SP sprinter · SM sprinter-miler · M miler · MD middle · ST stayer · AW all-weather · ?
        unknown
      </Caption>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  boxes: { flexDirection: "row", alignItems: "baseline" },
  legend: { fontSize: 10, lineHeight: 14, paddingHorizontal: 2 },
});
