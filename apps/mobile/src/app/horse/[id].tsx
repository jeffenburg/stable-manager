import { Ionicons } from "@expo/vector-icons";
import {
  coatColour,
  daysBetween,
  formFor,
  horseTypeCode,
  pressEstimate,
  racingAge,
  readyDay,
  silksFor,
  TYPE_CODE_LABEL,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  FinanceTab,
  FormTab,
  PressTab,
  ProfileTab,
  StaffTab,
  TrainingTab,
} from "../../components/horse/HorseTabs";
import { NameSheet } from "../../components/horse/NameSheet";
import { UsualSheet } from "../../components/horse/UsualSheet";
import { BuySheet } from "../../components/market/BuySheet";
import { OfferSheet } from "../../components/market/OfferSheet";
import { FollowSheet } from "../../components/news/FollowSheet";
import { PlayerHeader } from "../../components/PlayerHeader";
import { AimRow } from "../../components/racing/AimRow";
import { RunnerRow } from "../../components/racing/RunnerRow";
import { Silks } from "../../components/Silks";
import { formatMoney, formatShortDate } from "../../lib/format";
import { flatMark, ownerName } from "../../lib/horse";
import { markArrow, recentMarkChange } from "../../lib/marks";
import { usualWords } from "../../lib/orders";
import { STATUS_LABEL } from "../../lib/perceived";
import { upcomingRunners } from "../../lib/runners";
import { aimedRaces } from "../../lib/targets";
import { usePlayerStable } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  ListRow,
  Pane,
  Pill,
  Screen,
  SectionHeader,
  shadow,
  space,
  TabStrip,
  type,
  typeColors,
} from "../../ui";

const OUR_TABS = [
  { key: "profile", label: "Profile" },
  { key: "form", label: "Form" },
  { key: "training", label: "Training" },
  { key: "staff", label: "Staff" },
  { key: "finance", label: "Finance" },
] as const;
const PUBLIC_TABS = [
  { key: "profile", label: "Profile" },
  { key: "form", label: "Form" },
  { key: "press", label: "Press" },
] as const;
type Tab = (typeof OUR_TABS)[number]["key"] | (typeof PUBLIC_TABS)[number]["key"];

/**
 * The horse profile: the most-used screen in the game (DESIGN.md §14). Every
 * horse in the world opens here. Ours shows the yard's view; anyone else's
 * shows the press estimate from the public record (§5 "Public estimates").
 */
export default function HorseScreen() {
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  const stable = usePlayerStable();
  const horse = useMemo(() => world?.horses.find((h) => h.id === id) ?? null, [world, id]);
  const ours = horse !== null && horse.stable_id === playerStableId;
  const attributes = useMemo(
    () =>
      horse === null || !world
        ? null
        : ours
          ? horse.perceived_attributes
          : pressEstimate(horse, world.runs),
    [horse, world, ours],
  );
  const setTarget = useWorldStore((s) => s.setTarget);
  const aim = useMemo(
    () => (world && id ? (aimedRaces(world).find((a) => a.horse.id === id) ?? null) : null),
    [world, id],
  );
  const entries = useMemo(
    () => (world && id ? upcomingRunners(world).filter((r) => r.horse.id === id) : []),
    [world, id],
  );
  const [buyOpen, setBuyOpen] = useState(false);
  const [followOpen, setFollowOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [usualOpen, setUsualOpen] = useState(false);
  const setUsualOrders = useWorldStore((s) => s.setUsualOrders);
  const retireOurs = useWorldStore((s) => s.retireOurs);
  const pendingOffer = useWorldStore((s) =>
    s.world?.player?.offers.find((o) => o.horse_id === id && o.outcome === "pending"),
  );
  const followed = useWorldStore(
    (s) => s.world?.player?.following.some((f) => f.horse_id === id) ?? false,
  );
  const forSale = horse !== null && !ours && horse.status === "for_sale";
  const sellerName = world?.stables.find((s) => s.id === horse?.stable_id)?.name ?? "the yard";
  const [tab, setTab] = useState<Tab>(() =>
    OUR_TABS.some((t) => t.key === tabParam) ? (tabParam as Tab) : "profile",
  );

  if (!world || !stable || !horse || !attributes) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Horse not found.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const age = racingAge(horse.dob, world.current_date);
  const code = horseTypeCode(attributes);
  const mark = flatMark(horse);
  const silks = silksFor(world, horse);
  const trainerStable = world.stables.find((s) => s.id === horse.stable_id);
  const lastRun = formFor(world, horse.id)[0];
  const recentChange =
    lastRun && daysBetween(lastRun.date, world.current_date) <= 2 ? lastRun.fitness_change : null;
  const fitnessChange = recentChange === null ? 0 : Math.round(recentChange);
  const activeTab: Tab = ours || tab === "profile" || tab === "form" ? tab : "press";

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {ours && horse.unnamed ? (
            <Button
              label={`Name the ${horse.sex === "filly" ? "filly" : "colt"}`}
              flex
              onPress={() => setNameOpen(true)}
            />
          ) : ours && horse.status === "yearling" ? null : ours ? (
            <Button
              label="Find a race"
              flex
              onPress={() => router.push({ pathname: "/races", params: { horse: horse.id } })}
            />
          ) : forSale ? (
            <Button
              label={`Buy · ${formatMoney(horse.value)} · from ${sellerName}`}
              flex
              onPress={() => setBuyOpen(true)}
            />
          ) : horse.stable_id && horse.status !== "retired" ? (
            <Button
              label={
                pendingOffer ? `Offer made · ${formatMoney(pendingOffer.amount)}` : "Make an offer"
              }
              flex
              disabled={pendingOffer !== undefined}
              onPress={() => setOfferOpen(true)}
            />
          ) : null}
          {ours || horse.status === "retired" ? null : (
            <Button
              label={followed ? "Following ✓" : "Follow"}
              variant="secondary"
              flex={false}
              onPress={() => setFollowOpen(true)}
            />
          )}
        </View>
      }
    >
      <FollowSheet horse={horse} visible={followOpen} onClose={() => setFollowOpen(false)} />
      {ours && horse.unnamed ? (
        <NameSheet horse={horse} visible={nameOpen} onClose={() => setNameOpen(false)} />
      ) : null}
      {!ours && !forSale ? (
        <OfferSheet
          horse={horse}
          yardName={trainerStable?.name ?? "the yard"}
          visible={offerOpen}
          onClose={() => setOfferOpen(false)}
        />
      ) : null}
      {forSale ? (
        <BuySheet
          horse={horse}
          yardName={sellerName}
          visible={buyOpen}
          onClose={() => setBuyOpen(false)}
        />
      ) : null}
      <View style={styles.titleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View style={styles.titleText}>
          <DisplayText
            size={type.horseName}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            {horse.name}
          </DisplayText>
          <BodyText size={type.row} color={colors.textSoft} style={[shadow.text, styles.subtitle]}>
            {age}yo {coatColour(horse.id)} {horse.sex} · {horse.sire_text} × {horse.dam_text} ·{" "}
            {ownerName(world, horse)}
            {!ours && trainerStable ? ` · ${trainerStable.name}` : ""}
          </BodyText>
          {horse.retirement ? (
            <Caption color={colors.textSoft} style={shadow.text}>
              Retired {formatShortDate(horse.retirement.date)} · {horse.retirement.note}
            </Caption>
          ) : null}
          {horse.status === "yearling" ? (
            <Caption color={colors.textSoft} style={shadow.text}>
              {horse.stable_id
                ? `Being broken in · cantering about ${formatShortDate(readyDay(horse))}`
                : "With the breeder"}
              {horse.unnamed ? " · not yet named" : ""}
            </Caption>
          ) : horse.unnamed ? (
            <Caption color={colors.warn} style={shadow.text}>
              Not yet named: it cannot run until it is
            </Caption>
          ) : null}
          <View style={styles.pills}>
            <Pill label={TYPE_CODE_LABEL[code]} color={typeColors[code]} />
            <Pill label={ours ? STATUS_LABEL[horse.status] : "Press view"} variant="glass" />
            {ours && horse.state.freshness < 30 ? (
              <Pill label="Jaded" color={colors.bad} />
            ) : ours && horse.state.freshness < 45 ? (
              <Pill label="Tired" color={colors.warn} />
            ) : null}
            {horse.headgear.length > 0 ? (
              <Pill label={horse.headgear.join(" · ")} variant="dark" />
            ) : null}
          </View>
        </View>
        {silks ? <Silks spec={silks} label="Owner's silks" /> : null}
      </View>

      <HeadlineStrip
        items={[
          {
            value: mark === null ? "—" : String(mark),
            label: "OR",
            color: colors.accent,
            ...(markArrow(recentMarkChange(horse, world.current_date))
              ? {
                  note: markArrow(recentMarkChange(horse, world.current_date)),
                  noteColor:
                    (recentMarkChange(horse, world.current_date)?.to ?? 0) >
                    (recentMarkChange(horse, world.current_date)?.from ?? 0)
                      ? colors.warn
                      : colors.good,
                }
              : {}),
          },
          ours
            ? {
                value: String(Math.round(horse.state.fitness)),
                label: "Fitness",
                ...(fitnessChange !== 0
                  ? {
                      note: `${fitnessChange > 0 ? "▲" : "▼"}${Math.abs(fitnessChange)}`,
                      noteColor: fitnessChange > 0 ? colors.good : colors.warn,
                    }
                  : {}),
              }
            : { value: String(age), label: "Age" },
          { value: formFigures(formFor(world, horse.id)), label: "Form" },
        ]}
      />

      <TabStrip items={ours ? OUR_TABS : PUBLIC_TABS} value={activeTab} onChange={setTab} />

      {/* Coming up: under the navigation, on the landing tab only (3 Dec 2026). */}
      {ours && entries.length > 0 && activeTab === "profile" ? (
        <>
          <SectionHeader
            title={entries.length === 1 ? "Entry" : "Entries"}
            right={
              <Caption>{entries.length === 1 ? "next run" : `${entries.length} coming up`}</Caption>
            }
          />
          <Pane>
            {entries.map((r, i) => (
              <RunnerRow
                key={r.entry.id}
                runner={r}
                last={i === entries.length - 1}
                showHorse={false}
              />
            ))}
          </Pane>
        </>
      ) : null}

      {ours && aim && activeTab === "profile" ? (
        <>
          <SectionHeader
            title="Aimed at"
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Drop the target"
                onPress={() => setTarget(horse.id, null)}
                hitSlop={8}
              >
                <Caption color={colors.accent}>Drop</Caption>
              </Pressable>
            }
          />
          <Pane>
            <AimRow aim={aim} last showHorse={false} />
          </Pane>
        </>
      ) : null}

      {activeTab === "profile" ? (
        <ProfileTab attributes={attributes} style={horse.running_style} press={!ours} />
      ) : null}
      {/* Usual instructions (DESIGN.md §7, 5 Dec 2026): applied at declaration. */}
      {activeTab === "profile" && ours && horse.status !== "yearling" ? (
        <Pane paddingVertical={2}>
          <ListRow
            title="Usual instructions"
            subtitle={usualWords(horse)}
            chevron
            last
            onPress={() => setUsualOpen(true)}
          />
        </Pane>
      ) : null}
      {ours ? (
        <UsualSheet
          horse={horse}
          visible={usualOpen}
          onSave={(o) => {
            setUsualOrders(horse.id, o);
            showToast(o ? "Usual instructions set" : "Usual instructions cleared", horse.name);
          }}
          onClose={() => setUsualOpen(false)}
        />
      ) : null}
      {activeTab === "form" ? <FormTab horse={horse} world={world} ours={ours} /> : null}
      {activeTab === "training" ? <TrainingTab horse={horse} world={world} /> : null}
      {activeTab === "staff" ? <StaffTab horse={horse} world={world} stable={stable} /> : null}
      {activeTab === "finance" ? <FinanceTab horse={horse} stable={stable} world={world} /> : null}
      {activeTab === "press" ? <PressTab horse={horse} world={world} press={attributes} /> : null}
      {ours && horse.status !== "yearling" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Retire ${horse.name}`}
          onPress={() =>
            Alert.alert(
              `Retire ${horse.name}?`,
              "It leaves the yard for good: its entries withdrawn, its record kept under Office, History.",
              [
                { text: "Not yet", style: "cancel" },
                {
                  text: "Retire",
                  style: "destructive",
                  onPress: () => {
                    retireOurs(horse.id);
                    showToast("Retired", horse.name);
                  },
                },
              ],
            )
          }
          style={styles.retire}
        >
          <Caption color={colors.muted}>Retire {horse.name}…</Caption>
        </Pressable>
      ) : null}
      <View style={{ height: space[2] }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  retire: { alignSelf: "center", paddingVertical: 12, paddingHorizontal: 16 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  back: {
    width: 44,
    height: 44,
    marginLeft: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  titleText: { flex: 1, minWidth: 0 },
  subtitle: { marginTop: 5 },
  pills: { flexDirection: "row", gap: 6, marginTop: 8, flexWrap: "wrap" },
  footer: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: space[4],
    paddingTop: space[2],
  },
});

/** The form figures: the last six placings, oldest first, "0" for tenth or worse; "—" before a run. */
function formFigures(runs: readonly { position: number }[]): string {
  if (runs.length === 0) return "—";
  return runs
    .slice(0, 6)
    .reverse()
    .map((r) => (r.position >= 10 ? "0" : String(r.position)))
    .join("");
}
