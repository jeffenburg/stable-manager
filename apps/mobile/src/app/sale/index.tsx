import { Ionicons } from "@expo/vector-icons";
import {
  catalogue,
  lotsInRing,
  OCTOBER,
  type OctoberLot,
  pedigreeName,
  saleDays,
  saleName,
} from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatShortDate } from "../../lib/format";
import {
  DEFAULT_SALE_FILTERS,
  estimateWords,
  filterLots,
  lotOutcome,
  PRICE_BANDS,
  type SaleFilters,
  saleMoney,
  siresIn,
} from "../../lib/sale";
import { usePlayerStable } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Caption,
  colors,
  DisplayText,
  Label,
  OptionPill,
  Pane,
  Screen,
  shadow,
  space,
  TabStrip,
  type,
} from "../../ui";

const NO_STARS: readonly string[] = [];

/**
 * The October sale's catalogue (DESIGN.md §11 "The yearling sale"; brief 6.4 step 4): the
 * lots by day and book, filters for sex, price, sire and the stars, the star on each row, and
 * on a sale day the starred lots in the ring first.
 */
export default function SaleCatalogueScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const shortlist = useWorldStore((s) => s.world?.player?.sale_shortlist ?? NO_STARS);
  const toggle = useWorldStore((s) => s.toggleShortlist);
  const year = world ? Number(world.current_date.slice(0, 4)) : 0;
  const lots = useMemo(() => (world ? catalogue(world, year) : []), [world, year]);
  const ring = useMemo(() => (world ? lotsInRing(world) : []), [world]);
  const sires = useMemo(() => siresIn(lots), [lots]);
  const [filters, setFilters] = useState<SaleFilters>(DEFAULT_SALE_FILTERS);
  const [sirePicker, setSirePicker] = useState(false);
  const shown = useMemo(() => filterLots(lots, filters, shortlist), [lots, filters, shortlist]);
  const starred = useMemo(() => new Set(shortlist), [shortlist]);
  if (!world) return null;
  const days = saleDays(year);
  const set = (patch: Partial<SaleFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const header = (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
        style={styles.back}
      >
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Caption color={colors.accent}>Back</Caption>
      </Pressable>
      <DisplayText size={type.screenTitleLong} weight={800} uppercase style={shadow.text}>
        {OCTOBER.sale}
      </DisplayText>
      <Caption style={shadow.text}>
        {saleName()} · Newmarket · {formatShortDate(days[0] ?? "")} to{" "}
        {formatShortDate(days[2] ?? "")} · {lots.length} lots
      </Caption>
      {ring.length > 0 ? (
        <Pane padding={12} contentStyle={styles.ring}>
          <Label color={colors.accent}>In the ring for you today</Label>
          {ring.map((l) => (
            <Pressable
              key={l.horse.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/sale/[id]", params: { id: l.horse.id } })}
              style={styles.ringRow}
            >
              <BodyText weight={700}>
                Lot {l.number} · {l.horse.name}
              </BodyText>
              <Caption color={colors.accent}>Bid ›</Caption>
            </Pressable>
          ))}
        </Pane>
      ) : null}
      <TabStrip
        items={[
          { key: "all", label: "All days" },
          ...days.map((_, i) => ({ key: String(i + 1), label: `Day ${i + 1}` })),
        ]}
        value={filters.book === null ? "all" : String(filters.book)}
        onChange={(k) => set({ book: k === "all" ? null : Number(k) })}
        align="left"
      />
      <View style={styles.pills}>
        {(["all", "colt", "filly"] as const).map((s) => (
          <OptionPill
            key={s}
            label={s === "all" ? "Colts & fillies" : s === "colt" ? "Colts" : "Fillies"}
            selected={filters.sex === s}
            onPress={() => set({ sex: s })}
          />
        ))}
        <OptionPill
          label={
            filters.starred ? `★ Starred (${shortlist.length})` : `☆ Starred (${shortlist.length})`
          }
          selected={filters.starred}
          onPress={() => set({ starred: !filters.starred })}
        />
      </View>
      <View style={styles.pills}>
        {PRICE_BANDS.map((b) => (
          <OptionPill
            key={b.key}
            label={b.label}
            selected={filters.band === b.key}
            onPress={() => set({ band: b.key })}
          />
        ))}
        <OptionPill
          label={filters.sire ? `By ${pedigreeName(filters.sire)} ✕` : "Any sire ›"}
          selected={filters.sire !== null}
          onPress={() => (filters.sire ? set({ sire: null }) : setSirePicker(true))}
        />
      </View>
      <Caption style={shadow.text}>
        {shown.length} {shown.length === 1 ? "lot" : "lots"}
      </Caption>
    </View>
  );

  return (
    <Screen header={<PlayerHeader />} topInset={false} scroll={false}>
      <FlatList
        data={shown}
        keyExtractor={(l) => l.horse.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: insets.bottom + space[4] }}
        initialNumToRender={12}
        windowSize={9}
        renderItem={({ item, index }) => (
          <LotRow
            lot={item}
            starred={starred.has(item.horse.id)}
            outcome={lotOutcome(item, stable?.name ?? null)}
            bookStarts={index === 0 || shown[index - 1]?.book !== item.book}
            onStar={() => toggle(item.horse.id)}
            onOpen={() => router.push({ pathname: "/sale/[id]", params: { id: item.horse.id } })}
          />
        )}
        ListEmptyComponent={
          <Pane padding={14}>
            <BodyText color={colors.muted}>
              {lots.length === 0
                ? "No catalogue yet: it comes out on 15 September."
                : "No lots match."}
            </BodyText>
          </Pane>
        }
      />
      <Modal
        visible={sirePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setSirePicker(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setSirePicker(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pane variant="sheet" padding={10}>
            <Label>Sires, by stud fee</Label>
            <FlatList
              style={styles.sireList}
              data={sires}
              keyExtractor={(s) => s.sire}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    set({ sire: item.sire });
                    setSirePicker(false);
                  }}
                  style={styles.sireRow}
                >
                  <BodyText>{pedigreeName(item.sire)}</BodyText>
                  <Caption>
                    {saleMoney(item.fee)} · {item.lots} {item.lots === 1 ? "lot" : "lots"}
                  </Caption>
                </Pressable>
              )}
            />
          </Pane>
        </View>
      </Modal>
    </Screen>
  );
}

function LotRow({
  lot,
  starred,
  outcome,
  bookStarts,
  onStar,
  onOpen,
}: {
  lot: OctoberLot;
  starred: boolean;
  outcome: string | null;
  bookStarts: boolean;
  onStar: () => void;
  onOpen: () => void;
}) {
  return (
    <View>
      {bookStarts ? (
        <Label style={styles.book}>
          Day {lot.book} · Book {lot.book} · {formatShortDate(lot.day)}
        </Label>
      ) : null}
      <Pane paddingVertical={0} paddingHorizontal={0} contentStyle={styles.row}>
        <Pressable accessibilityRole="button" onPress={onOpen} style={styles.rowMain}>
          <DisplayText size={type.numberMd} weight={800} color={colors.muted} style={styles.lotNo}>
            {lot.number}
          </DisplayText>
          <View style={styles.rowText}>
            <BodyText weight={700} numberOfLines={1}>
              {lot.horse.name}
            </BodyText>
            <Caption numberOfLines={1}>
              {saleMoney(lot.sire_fee)} sire · {lot.vendor}
            </Caption>
          </View>
          <View style={styles.rowRight}>
            {outcome ? (
              <Caption
                color={outcome.startsWith("Ours") ? colors.good : colors.textSoft}
                numberOfLines={1}
              >
                {outcome}
              </Caption>
            ) : (
              <Caption color={colors.textSoft}>{estimateWords(lot)}</Caption>
            )}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={starred ? "Take the star off" : "Star this lot"}
          onPress={onStar}
          hitSlop={8}
          style={styles.star}
        >
          <Ionicons
            name={starred ? "star" : "star-outline"}
            size={20}
            color={starred ? colors.accent : colors.faint}
          />
        </Pressable>
      </Pane>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: space[2], paddingBottom: space[2] },
  back: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  ring: { gap: 6 },
  ringRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  book: { marginTop: space[3], marginBottom: 4 },
  row: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, padding: 10 },
  lotNo: { width: 34, textAlign: "right" },
  rowText: { flex: 1, gap: 1 },
  rowRight: { maxWidth: 130, alignItems: "flex-end" },
  star: { paddingHorizontal: 12, paddingVertical: 10 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: { paddingHorizontal: space[3] },
  sireList: { maxHeight: 420, marginTop: 6 },
  sireRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
});
