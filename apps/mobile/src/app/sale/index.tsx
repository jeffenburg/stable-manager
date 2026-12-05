import { Ionicons } from "@expo/vector-icons";
import {
  briefFit,
  catalogue,
  inspectionsAllowed,
  inspectionsUsed,
  lotFacts,
  lotsInRing,
  OCTOBER,
  type OctoberLot,
  pedigreeName,
  saleDays,
  saleName,
  silksHex,
} from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  EstimateText,
  LotBand,
  LotColumns,
  LotLine,
  SaleTitle,
  StatusTag,
  TAG,
} from "../../components/sale/SaleParts";
import { BriefPane, BriefSheet, Tag } from "../../components/sale/Shopping";
import { formatMoney, formatShortDate } from "../../lib/format";
import {
  adviserName,
  boxesFreeForYearlings,
  estimateWords,
  filterLots,
  fitCountWords,
  lotHeadlineOf,
  octoberReport,
  PRICE_BANDS,
  pedigreeLine,
  type SaleFilters,
  saleMoney,
  siresIn,
} from "../../lib/sale";
import { usePlayerStable } from "../../state/selectors";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  OptionPill,
  Pane,
  Screen,
  space,
  TabStrip,
} from "../../ui";

const NO_STARS: readonly string[] = [];

/**
 * The October sale's catalogue (DESIGN.md §11 "The yearling sale"), in the career-start
 * catalogue's look (5 Dec 2026): the sale and the title, the yard's money and boxes where the
 * budget bar was, a day at a time (a book a day) with filters for sex, price, sire and the
 * stars, the lots as one-liners with a star each, and Lot n · bid now when ours are in the ring.
 */
export default function SaleCatalogueScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const stable = usePlayerStable();
  const shortlist = useWorldStore((s) => s.world?.player?.sale_shortlist ?? NO_STARS);
  const toggle = useWorldStore((s) => s.toggleShortlist);
  const setBrief = useWorldStore((s) => s.setSaleBrief);
  const [briefOpen, setBriefOpen] = useState(false);
  const [fitsOnly, setFitsOnly] = useState(false);
  const year = world ? Number(world.current_date.slice(0, 4)) : 0;
  const lots = useMemo(() => (world ? catalogue(world, year) : []), [world, year]);
  const ring = useMemo(() => (world ? lotsInRing(world) : []), [world]);
  const ringIds = useMemo(() => new Set(ring.map((l) => l.horse.id)), [ring]);
  const sires = useMemo(() => siresIn(lots), [lots]);
  const days = useMemo(() => saleDays(year), [year]);
  // The day to open on: today's book on a sale day, else the first.
  const today = world ? days.indexOf(world.current_date) : -1;
  const [filters, setFilters] = useState<SaleFilters>(() => ({
    pedigree: "all",
    book: today >= 0 ? today + 1 : 1,
    sex: "all",
    band: "all",
    sire: null,
    starred: false,
  }));
  const [sirePicker, setSirePicker] = useState(false);
  const shown = useMemo(
    () => filterLots(lots, filters.starred ? { ...filters, book: null } : filters, shortlist),
    [lots, filters, shortlist],
  );
  const starred = useMemo(() => new Set(shortlist), [shortlist]);
  // The brief and the visits (DESIGN.md §11, parts 2 and 3).
  const brief = world?.player?.sale_brief ?? null;
  const inspected = world?.player?.sale_inspected ?? NO_STARS;
  const fitIds = useMemo(
    () =>
      new Set(
        world
          ? lots
              .filter((l) => !l.horse.sale)
              .filter((l) => briefFit(brief, lotFacts(world, l.horse, l.estimate_low)).fits)
              .map((l) => l.horse.id)
          : [],
      ),
    [world, lots, brief],
  );
  const seen = useMemo(() => new Set(inspected), [inspected]);
  const under = useMemo(
    () =>
      new Set(
        world
          ? lots
              .filter((l) => seen.has(l.horse.id) && octoberReport(world, l).underpriced)
              .map((l) => l.horse.id)
          : [],
      ),
    [world, lots, seen],
  );
  const listed = useMemo(
    () => (fitsOnly ? shown.filter((l) => fitIds.has(l.horse.id)) : shown),
    [fitsOnly, shown, fitIds],
  );
  if (!world) return null;
  const set = (patch: Partial<SaleFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const open = (l: OctoberLot) =>
    router.push({ pathname: "/sale/[id]", params: { id: l.horse.id } });
  const boxes = boxesFreeForYearlings(world);
  const first = ring[0];

  return (
    <Screen
      footer={
        first ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <Button
              label={`Lot ${first.number} · bid now`}
              flex
              height={48}
              onPress={() => open(first)}
            />
          </View>
        ) : undefined
      }
    >
      <SaleTitle
        kicker={`${saleName()} · Newmarket`}
        title="Catalogue"
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
      />

      <Pane paddingHorizontal={14} paddingVertical={10} contentStyle={styles.money}>
        <View style={styles.moneyHead}>
          <Label>Balance</Label>
          <DisplayText size={20} weight={800} tracking={0}>
            <DisplayText size={20} weight={800} color={colors.accent} tracking={0}>
              {formatMoney(stable?.balance ?? 0)}
            </DisplayText>
            <DisplayText size={20} weight={800} color={colors.faint} tracking={0}>
              {" + overdraft "}
            </DisplayText>
            {formatMoney(stable?.overdraft_limit ?? 0)}
          </DisplayText>
        </View>
        <View style={styles.moneyFoot}>
          <Caption>
            {lots.length} lots · {formatShortDate(days[0] ?? "")} to{" "}
            {formatShortDate(days[2] ?? "")}
          </Caption>
          <Caption>{boxes > 0 ? `Boxes for ${boxes}` : "No box free"}</Caption>
        </View>
      </Pane>

      <BriefPane
        brief={brief}
        count={fitCountWords(
          adviserName(world),
          brief,
          fitIds.size,
          lots.length,
          lots.filter((l) => l.book === 1 && fitIds.has(l.horse.id)).length,
        )}
        visits={`Visits: ${
          inspectionsAllowed(world, "october") -
          inspectionsUsed(
            world,
            lots.map((l) => l.horse.id),
          )
        } of ${inspectionsAllowed(world, "october")} left`}
        onEdit={() => setBriefOpen(true)}
      />
      <BriefSheet
        brief={brief}
        visible={briefOpen}
        adviser={adviserName(world)}
        onSave={setBrief}
        onClose={() => setBriefOpen(false)}
      />

      <TabStrip
        items={[
          ...days.map((_, i) => ({ key: String(i + 1), label: `Day ${i + 1}` })),
          { key: "starred", label: `Starred · ${shortlist.length}` },
        ]}
        value={filters.starred ? "starred" : String(filters.book ?? 1)}
        onChange={(k) =>
          k === "starred" ? set({ starred: true }) : set({ starred: false, book: Number(k) })
        }
        align="left"
      />
      <View style={styles.pills}>
        {(["all", "sprint", "mile", "middle", "staying"] as const).map((t) => (
          <OptionPill
            key={t}
            label={
              t === "all"
                ? "Any pedigree"
                : t === "middle"
                  ? "Middle distance"
                  : t.charAt(0).toUpperCase() + t.slice(1)
            }
            selected={filters.pedigree === t}
            onPress={() => set({ pedigree: t })}
          />
        ))}
      </View>
      <View style={styles.pills}>
        {(["all", "colt", "filly"] as const).map((s) => (
          <OptionPill
            key={s}
            label={s === "all" ? "Colts & fillies" : s === "colt" ? "Colts" : "Fillies"}
            selected={filters.sex === s}
            onPress={() => set({ sex: s })}
          />
        ))}
        {brief ? (
          <OptionPill
            label={`Fits our brief · ${fitIds.size}`}
            selected={fitsOnly}
            onPress={() => setFitsOnly((v) => !v)}
          />
        ) : null}
        <OptionPill
          label={filters.sire ? `By ${pedigreeName(filters.sire)} ✕` : "Any sire ›"}
          selected={filters.sire !== null}
          onPress={() => (filters.sire ? set({ sire: null }) : setSirePicker(true))}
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
      </View>

      {listed.length === 0 ? (
        <Pane padding={14}>
          <BodyText color={colors.muted}>
            {lots.length === 0
              ? "No catalogue yet: it comes out on 15 September."
              : filters.starred
                ? "Nothing starred yet. Star a lot and it comes into the ring for you on its day."
                : "No lots match."}
          </BodyText>
        </Pane>
      ) : (
        <Pane>
          <LotColumns star />
          {listed.map((lot, i) => {
            const isStarred = starred.has(lot.horse.id);
            return (
              <View key={lot.horse.id}>
                {filters.starred && (i === 0 || listed[i - 1]?.book !== lot.book) ? (
                  <LotBand label={`Day ${lot.book} · ${formatShortDate(lot.day)}`} />
                ) : null}
                <LotLine
                  number={lot.number}
                  dot={silksHex(lot.vendor_colour)}
                  headline={lotHeadlineOf(lot)}
                  caption={
                    lot.pedigree
                      ? pedigreeLine(lot.pedigree)
                      : `out of ${pedigreeName(lot.horse.dam_text)} · ${lot.vendor}`
                  }
                  status={
                    <OctoberStatus
                      lot={lot}
                      ours={stable?.name ?? null}
                      inRing={ringIds.has(lot.horse.id)}
                    />
                  }
                  highlighted={ringIds.has(lot.horse.id)}
                  tags={
                    <>
                      {fitIds.has(lot.horse.id) ? <Tag label="Fits" /> : null}
                      {under.has(lot.horse.id) ? (
                        <Tag label="Under-priced?" tone="good" />
                      ) : seen.has(lot.horse.id) ? (
                        <Tag label="Seen" tone="quiet" />
                      ) : null}
                    </>
                  }
                  last={i === listed.length - 1}
                  onPress={() => open(lot)}
                  accessory={
                    lot.horse.sale ? (
                      <View style={styles.starSpace} />
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={isStarred ? "Take the star off" : "Star this lot"}
                        onPress={() => toggle(lot.horse.id)}
                        hitSlop={8}
                        style={styles.star}
                      >
                        <Ionicons
                          name={isStarred ? "star" : "star-outline"}
                          size={18}
                          color={isStarred ? colors.accent : colors.faint}
                        />
                      </Pressable>
                    )
                  }
                />
              </View>
            );
          })}
        </Pane>
      )}
      <Caption align="center" color={colors.faint} style={{ paddingBottom: insets.bottom + 8 }}>
        {OCTOBER.house} · star a lot and it comes into the ring for you on its day; the rest sell to
        the room.
      </Caption>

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
                  <View style={styles.sireText}>
                    <BodyText>{pedigreeName(item.sire)}</BodyText>
                    <Caption>{item.profile}</Caption>
                  </View>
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

/** Where a lot stands, in the career-start catalogue's tags. */
function OctoberStatus({
  lot,
  ours,
  inRing,
}: {
  lot: OctoberLot;
  ours: string | null;
  inRing: boolean;
}) {
  const s = lot.horse.sale;
  if (!s) {
    return inRing ? (
      <StatusTag label="In the ring" {...TAG.ring} />
    ) : (
      <EstimateText text={estimateWords(lot)} />
    );
  }
  if (s.price === null) return <StatusTag label="Not sold" {...TAG.quiet} />;
  if (ours && s.buyer === ours) return <StatusTag label={`Bought ${saleMoney(s.price)}`} primary />;
  if (s.player_bid !== undefined) return <StatusTag label="Outbid" {...TAG.lost} />;
  return <StatusTag label={`Sold ${saleMoney(s.price)}`} {...TAG.quiet} />;
}

const styles = StyleSheet.create({
  money: { gap: 6 },
  moneyHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  moneyFoot: { flexDirection: "row", justifyContent: "space-between" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  star: { width: 34, alignItems: "center", paddingVertical: 14 },
  starSpace: { width: 34 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  // The strip beside and below the sheet is dimmed like the backdrop above it.
  sheet: { paddingHorizontal: space[3], backgroundColor: "rgba(0,0,0,0.55)" },
  sireList: { maxHeight: 420, marginTop: 6 },
  sireText: { flex: 1, gap: 1 },
  sireRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
});
