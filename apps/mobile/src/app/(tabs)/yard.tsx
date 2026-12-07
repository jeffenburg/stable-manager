import { Ionicons } from "@expo/vector-icons";
import { earningsByHorse, gallopLots, regimeIndex } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { YardList } from "../../components/yard/YardList";
import { ownerName } from "../../lib/horse";
import {
  DEFAULT_SORT,
  type SortState,
  sortYard,
  splitTurnedOut,
  YARD_VIEWS,
  type YardContext,
  type YardView,
} from "../../lib/yard-views";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  Button,
  Caption,
  colors,
  DisplayText,
  NumberText,
  Screen,
  SectionHeader,
  shadow,
  TabStrip,
  type,
} from "../../ui";

/** Yard: every horse in one dense table. The tab strip picks the view; headers sort. */
export default function YardScreen() {
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  const router = useRouter();
  const [view, setView] = useState<YardView>("general");
  const [sorts, setSorts] = useState<Record<YardView, SortState>>(DEFAULT_SORT);

  const ctx = useMemo<YardContext | null>(
    () =>
      world && stable
        ? {
            world,
            ownerName: (h) => ownerName(world, h),
            feePerDay: stable.fee_per_day,
            trainerPerson: stable.trainer_person,
            earnings: earningsByHorse(world),
            regimes: regimeIndex(world, world.current_date),
          }
        : null,
    [world, stable],
  );
  const sorted = useMemo(
    () => (ctx ? sortYard(horses, view, sorts[view], ctx) : []),
    [horses, view, sorts, ctx],
  );
  // Fitness: who is away for the winter goes in its own section below (7 Dec 2026).
  const split = useMemo(
    () => (ctx && view === "fitness" ? splitTurnedOut(sorted, ctx) : null),
    [sorted, ctx, view],
  );
  const toWatch = useMemo(
    () => (world ? gallopLots(world).some((lot) => !lot.watched) : false),
    [world],
  );

  if (!world || !stable || !ctx) return null;

  return (
    <Screen header={<PlayerHeader />} topInset={false} background="stables">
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

      {/* Only when this morning has a lot not yet watched (6 Dec 2026), above the horses. */}
      {toWatch ? (
        <Button
          label="View gallops"
          variant="secondary"
          height={40}
          icon={<Ionicons name="eye-outline" size={17} color={colors.text} />}
          onPress={() => router.push("/gallops")}
        />
      ) : null}

      <TabStrip items={YARD_VIEWS} value={view} onChange={setView} />

      <YardList
        horses={split ? split.here : sorted}
        view={view}
        sort={sorts[view]}
        onSort={(next) => setSorts((s) => ({ ...s, [view]: next }))}
        ctx={ctx}
      />

      {split && split.away.length > 0 ? (
        <>
          <SectionHeader
            title="Turned out"
            right={<Caption style={shadow.text}>{split.away.length} away for the winter</Caption>}
          />
          <YardList
            horses={split.away}
            view={view}
            sort={sorts[view]}
            onSort={(next) => setSorts((s) => ({ ...s, [view]: next }))}
            ctx={ctx}
          />
        </>
      ) : null}

      <Caption style={[styles.legend, shadow.text]}>
        {view === "general"
          ? "SP sprinter · SM sprinter-miler · M miler · MD middle · ST stayer · AW all-weather · ? unknown"
          : view === "attributes"
            ? "Perceived means, banded by colour · ? where the yard's band is still wide · tap a header to sort"
            : view === "fitness"
              ? "Arrows show the change since this morning · BR box rest · EA easy · RC routine · WK work · SW strong · SM swimming · AD away day · TO turned out"
              : "Tap a column header to sort, again to reverse"}
      </Caption>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  boxes: { flexDirection: "row", alignItems: "baseline" },
  legend: { fontSize: 10, lineHeight: 14, paddingHorizontal: 2 },
});
