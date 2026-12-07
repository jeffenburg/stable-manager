import {
  careerLine,
  FEE,
  feeBand,
  feeWords,
  type Jockey,
  jockeysTable,
  MOOD_WORDS,
  monthToDate,
  ourRetired,
  overdraftLine,
  type Pnl,
  planOf,
  type Retainer,
  retainersOf,
  seasonToDate,
  standingOf,
  statementsOf,
  TIER_NAME,
  tierStanding,
  trainersTable,
  unavailableOn,
  visibleApplicants,
  yardMood,
} from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { MessageRow } from "../../components/MessageRow";
import { ChampionshipTable, ordinal } from "../../components/office/ChampionshipTable";
import { RetainSheet } from "../../components/office/RetainSheet";
import { TopHorses } from "../../components/office/TopHorses";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoney, formatShortDate } from "../../lib/format";
import { jockeyRows } from "../../lib/jockeys";
import { nextTierWords, standingWords } from "../../lib/review";
import { staffRows, yardHand } from "../../lib/staff";
import { usePlayerStable } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  ListRow,
  lines,
  OptionPill,
  Pane,
  Screen,
  SectionHeader,
  StarRating,
  shadow,
  TabStrip,
  type,
} from "../../ui";

type OfficeTab = "finances" | "staff" | "standings" | "jockeys" | "history";
const TABS = [
  { key: "finances", label: "Finances" },
  { key: "staff", label: "Staff" },
  { key: "standings", label: "Standings" },
  { key: "jockeys", label: "Jockeys" },
  { key: "history", label: "History" },
] as const;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * Office (DESIGN.md §10 "The Office tab", §14): three tabs. Finances is the bank line,
 * this month's profit and loss, the fee within its band and the statements; Staff is the
 * assistant and the rooms not built yet; Standings is our place and the trainers'
 * championship. The careers list and the developer's door sit under all three.
 */
export default function OfficeScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const setFee = useWorldStore((s) => s.setFee);
  const closeCareer = useWorldStore((s) => s.closeCareer);
  const stable = usePlayerStable();
  const [tab, setTab] = useState<OfficeTab>("finances");
  const retired = useMemo(() => (world ? ourRetired(world) : []), [world]);
  const [retaining, setRetaining] = useState<Jockey | null>(null);
  const releaseRetainer = useWorldStore((s) => s.releaseRetainer);
  const ourRiders = useMemo(() => {
    if (!world || tab !== "jockeys") return [];
    const out: { jockey: Jockey; retainer: Retainer }[] = [];
    for (const p of world.people) {
      if (p.role !== "jockey") continue;
      for (const r of retainersOf(p, world.current_date))
        if (r.stable_id === world.player_stable_id) out.push({ jockey: p, retainer: r });
    }
    return out.sort((a, b) => (a.retainer.call < b.retainer.call ? -1 : 1));
  }, [world, tab]);
  const [tier, setTier] = useState<"all" | "elite" | "good" | "journeyman" | "apprentice">("all");
  const [freeToday, setFreeToday] = useState(false);
  const [sortBy, setSortBy] = useState<"wins" | "strike">("wins");
  const champions = useMemo(
    () =>
      world && tab === "jockeys"
        ? jockeysTable(world, Number(world.current_date.slice(0, 4))).slice(0, 10)
        : [],
    [world, tab],
  );
  const jockeys = useMemo(
    () => (world && tab === "jockeys" ? jockeyRows(world) : []),
    [world, tab],
  );
  const shown = useMemo(() => {
    if (!world) return [];
    const list = jockeys.filter(
      (r) =>
        (tier === "all" || standingOf(r.jockey) === tier) &&
        (!freeToday || !unavailableOn(r.jockey, world.current_date)),
    );
    return sortBy === "wins"
      ? list
      : [...list].sort(
          (a, b) =>
            (b.record.rides >= 5 ? b.record.strike_rate : -1) -
            (a.record.rides >= 5 ? a.record.strike_rate : -1),
        );
  }, [world, jockeys, tier, freeToday, sortBy]);
  const standing = useMemo(
    () => (world && tab === "standings" ? tierStanding(world, world.current_date) : null),
    [world, tab],
  );
  const seasons = useMemo(
    () => [...(world?.player?.reviews ?? [])].sort((a, b) => b.year - a.year),
    [world],
  );
  const staffList = useMemo(() => (world && tab === "staff" ? staffRows(world) : []), [world, tab]);
  const pnl = useMemo(() => (world ? monthToDate(world) : null), [world]);
  const season = useMemo(() => (world ? seasonToDate(world) : null), [world]);
  const statements = useMemo(() => (world ? statementsOf(world) : []), [world]);
  const bank = useMemo(() => (world ? overdraftLine(world) : null), [world]);
  const table = useMemo(
    () => (world ? trainersTable(world, world.current_date.slice(0, 4)) : []),
    [world],
  );
  if (!world || !stable || !pnl || !season || !bank) return null;
  const ourRank = table.findIndex((r) => r.is_player);
  const inTraining = world.horses.filter(
    (h) => h.stable_id === stable.id && h.status !== "retired",
  );
  const assisted = inTraining.filter((h) => planOf(h).mode === "assistant").length;
  const hand = yardHand(world);
  const mood = yardMood(world);
  const ours = ourRank >= 0 ? table[ourRank] : undefined;

  const band = feeBand(stable.reputation);
  const fee = stable.fee_per_day;
  const monthName = MONTHS[Number(pnl.month.slice(5, 7)) - 1] ?? pnl.month;
  // The overdraft bar: balance from −limit (empty) to +limit (full), the limit at the left edge.
  const span = bank.limit * 2;
  const fill = Math.min(1, Math.max(0, (bank.balance + bank.limit) / span));
  const past = bank.balance < -bank.limit;
  const changeFee = (next: number) => {
    const before = fee;
    setFee(next);
    const after = Math.min(band.max, Math.max(band.min, Math.round(next / FEE.step) * FEE.step));
    if (after !== before) showToast(`Fee · ${formatMoney(after)} a day`, feeWords(after, band));
  };

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <DisplayText
        size={type.screenTitle}
        weight={800}
        uppercase
        tracking={0.01}
        style={shadow.text}
      >
        Office
      </DisplayText>
      <TabStrip items={TABS} value={tab} onChange={setTab} align="left" />

      {/* Our retired horses with their records (DESIGN.md §11 "Retirement"). */}
      {/* The jockeys (DESIGN.md §9, brief 6.8 §1): the public view, stars and records. */}
      {tab === "jockeys" ? (
        <>
          {/* Our retained riders (DESIGN.md §7 retainers; 5 Dec 2026). */}
          <SectionHeader title="Our riders" />
          <Pane paddingVertical={2}>
            {ourRiders.length === 0 ? (
              <BodyText size={type.row} color={colors.textSoft} style={styles.historyEmpty}>
                Nobody retained. Tap a rider below to offer first or second call to the end of the
                year.
              </BodyText>
            ) : (
              ourRiders.map(({ jockey: j, retainer: r }, i) => (
                <ListRow
                  key={j.id}
                  title={`${j.first_name} ${j.last_name} · ${r.call} call`}
                  subtitle={`${formatMoney(r.fee)} a season, ${formatMoney(Math.round(r.fee / 12 / 100) * 100)} a month · to 31 Dec`}
                  right={
                    <Button
                      label="Release"
                      variant="secondary"
                      height={32}
                      onPress={() =>
                        Alert.alert(
                          `Release ${j.last_name}?`,
                          "The retainer ends today and the fee stops. The rider won't be pleased.",
                          [
                            { text: "Keep", style: "cancel" },
                            {
                              text: "Release",
                              style: "destructive",
                              onPress: () => {
                                releaseRetainer(j.id);
                                showToast("Released", j.last_name);
                              },
                            },
                          ],
                        )
                      }
                    />
                  }
                  last={i === ourRiders.length - 1}
                />
              ))
            )}
          </Pane>
          {/* The jockeys' championship (DESIGN.md §9; 5 Dec 2026): by winners this season. */}
          <SectionHeader title="Jockeys' championship" right={<Caption>by winners</Caption>} />
          <Pane paddingVertical={2}>
            {champions.length === 0 ? (
              <BodyText size={type.row} color={colors.textSoft} style={styles.historyEmpty}>
                No winners yet this season.
              </BodyText>
            ) : (
              champions.map((c, i) => (
                <ListRow
                  key={c.jockey.id}
                  title={`${i + 1}. ${c.jockey.first_name} ${c.jockey.last_name}`}
                  subtitle={`${c.record.wins} wins from ${c.record.rides} · ${formatMoney(c.record.prize)}`}
                  chevron
                  onPress={() => router.push(`/jockey/${c.jockey.id}`)}
                  last={i === champions.length - 1}
                />
              ))
            )}
          </Pane>
          <SectionHeader
            title="Jockeys"
            right={
              <Caption>
                {shown.length} of {jockeys.length}
              </Caption>
            }
          />
          <View style={styles.jFilters}>
            {(["all", "elite", "good", "journeyman", "apprentice"] as const).map((k) => (
              <OptionPill
                key={k}
                label={
                  k === "all"
                    ? "All"
                    : k === "journeyman"
                      ? "Journeymen"
                      : `${k.charAt(0).toUpperCase()}${k.slice(1)}${k === "apprentice" ? "s" : ""}`
                }
                selected={tier === k}
                onPress={() => setTier(k)}
              />
            ))}
            <OptionPill
              label="Free today"
              selected={freeToday}
              onPress={() => setFreeToday((x) => !x)}
            />
            <OptionPill
              label={sortBy === "wins" ? "Sort: winners" : "Sort: strike rate"}
              selected={false}
              onPress={() => setSortBy((s) => (s === "wins" ? "strike" : "wins"))}
            />
          </View>
          <Pane paddingVertical={2}>
            {shown.map((r, i) => (
              <ListRow
                key={r.jockey.id}
                title={`${r.name}${r.claim ? ` ${r.claim}` : ""}`}
                subtitle={`${r.record.wins} ${r.record.wins === 1 ? "win" : "wins"} from ${r.record.rides}${r.record.rides > 0 ? ` · ${r.record.strike_rate}%` : ""} · ${r.weight}`}
                right={<StarRating value={r.stars} label={r.name} />}
                chevron
                onPress={() => router.push(`/jockey/${r.jockey.id}`)}
                last={i === shown.length - 1}
              />
            ))}
          </Pane>
          <Caption style={styles.historyEmpty}>
            Stars are the yard's read of each rider, out of five: close from the start, since
            jockeys are public figures, and closer once they have ridden for us. (7), (5) and (3)
            are apprentices' claims; the weight is the lightest they can ride at.
          </Caption>
        </>
      ) : null}

      {tab === "history" ? (
        <>
          {seasons.length > 0 ? (
            <>
              <SectionHeader title="Seasons" />
              <Pane paddingVertical={2}>
                {seasons.map((r, i) => (
                  <ListRow
                    key={r.year}
                    title={`The ${r.year} season`}
                    subtitle={`${r.numbers.wins} ${r.numbers.wins === 1 ? "winner" : "winners"} · ${ordinal(r.table.position)} of ${r.table.of} in the table`}
                    chevron
                    last={i === seasons.length - 1}
                    onPress={() => router.push(`/review/${r.year}`)}
                  />
                ))}
              </Pane>
            </>
          ) : null}
          <SectionHeader
            title="Retired"
            right={
              <Caption>
                {retired.length} {retired.length === 1 ? "horse" : "horses"}
              </Caption>
            }
          />
          <Pane paddingVertical={2}>
            {retired.length === 0 ? (
              <BodyText size={type.row} color={colors.textSoft} style={styles.historyEmpty}>
                None yet. When one of ours retires, its record is kept here.
              </BodyText>
            ) : null}
            {retired.map((h, i) => (
              <ListRow
                key={h.id}
                title={h.name}
                subtitle={`${careerLine(world, h)} · ${h.retirement?.note ?? ""}`}
                right={<Caption>{h.retirement ? formatShortDate(h.retirement.date) : ""}</Caption>}
                chevron
                last={i === retired.length - 1}
                onPress={() => router.push(`/horse/${h.id}`)}
              />
            ))}
          </Pane>
        </>
      ) : null}

      {tab === "standings" ? (
        <>
          {/* The licence tier (DESIGN.md §9, simplified 5 Dec 2026): set at each turf review. */}
          <SectionHeader title="Licence" right={<Caption>Set at the turf review</Caption>} />
          <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.licence}>
            <DisplayText size={type.headline} weight={800} color={colors.accent}>
              {TIER_NAME[world.player?.tier ?? "licensed"]}
            </DisplayText>
            {standing ? <Caption>Today: {standingWords(standing)}</Caption> : null}
            {standing ? (
              <Caption color={colors.muted}>
                {nextTierWords(world.player?.tier ?? "licensed", standing.of)} · overdraft limit{" "}
                {formatMoney(stable.overdraft_limit)}
              </Caption>
            ) : null}
          </Pane>
          <SectionHeader
            title="Trainers' championship"
            right={<Caption>{world.current_date.slice(0, 4)}</Caption>}
          />
          <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.tableRow}>
            <View style={styles.flex}>
              <DisplayText size={type.numberMd} weight={800} color={colors.accent}>
                {ourRank >= 0 ? `${ordinal(ourRank + 1)} of ${table.length}` : "—"}
              </DisplayText>
              <Caption>
                {ours
                  ? `${formatMoney(ours.prize)} won · ${ours.wins} ${ours.wins === 1 ? "win" : "wins"} from ${ours.runs}`
                  : ""}
              </Caption>
            </View>
            <View style={styles.right}>
              <Label>Reputation · integrity</Label>
              <DisplayText size={type.numberMd} weight={800} align="right">
                {Math.round(stable.reputation)} · {Math.round(stable.integrity)}
              </DisplayText>
            </View>
          </Pane>
          <ChampionshipTable world={world} />
          <TopHorses world={world} />
        </>
      ) : null}

      {tab === "staff" ? (
        <>
          {/* One section for the assistant's job (6 Dec 2026, the user: "says the assistant, then
              again under it, then again… there should be a mention that there is no assistant
              trainer"): who holds it, the rules they train to, and hiring. */}
          <SectionHeader
            title="Assistant trainer"
            right={
              world.player?.vacancy ? (
                <Caption color={colors.accent}>
                  advertised · closes {formatShortDate(world.player.vacancy.closes_on)}
                </Caption>
              ) : undefined
            }
          />
          <Pane>
            <ListRow
              title={!hand || hand.standingIn ? "No assistant trainer" : hand.full}
              subtitle={
                !hand
                  ? "Nobody to stand in: you train every horse yourself"
                  : hand.standingIn
                    ? `${hand.full}, your head lad, is standing in until you hire one`
                    : "Your assistant trainer"
              }
            />
            <ListRow
              title="Training rules"
              subtitle={
                inTraining.length === 0
                  ? "No horses in training yet"
                  : assisted === inTraining.length
                    ? `${hand ? hand.first : "The assistant"} sets every regime to your rules`
                    : `${assisted} of ${inTraining.length} set by ${hand ? hand.first : "the assistant"}, ${inTraining.length - assisted} by you`
              }
              chevron
              onPress={() => router.push("/assistant")}
            />
            <ListRow
              title={
                world.player?.vacancy
                  ? "The vacancy"
                  : !hand || hand.standingIn
                    ? "Hire an assistant"
                    : "Look for a new assistant"
              }
              subtitle={
                world.player?.vacancy
                  ? `${visibleApplicants(world).length} applied so far · advertised at ${formatMoney(world.player.vacancy.wage)} a month`
                  : !hand || hand.standingIn
                    ? "Advertise the job; applicants write in over the week"
                    : "Advertise; hiring someone new lets the current one go on a month's notice"
              }
              chevron
              onPress={() => router.push("/staff/vacancy")}
              last
            />
          </Pane>

          <SectionHeader
            title="The yard"
            right={
              <Caption>
                mood {MOOD_WORDS[mood.mood]} ({mood.morale})
              </Caption>
            }
          />
          <Pane>
            {staffList.map((r, i) => (
              <ListRow
                key={r.id}
                title={r.name}
                subtitle={r.subtitle}
                right={<Caption>{r.morale}</Caption>}
                chevron
                onPress={() => router.push({ pathname: "/staff/[id]", params: { id: r.id } })}
                last={i === staffList.length - 1}
              />
            ))}
          </Pane>
        </>
      ) : null}

      {tab === "finances" ? (
        <>
          <SectionHeader
            title="The bank"
            right={
              <Caption color={past ? colors.bad : undefined}>
                {past
                  ? `past the limit · month ${bank.months_past_limit} of 3`
                  : bank.balance < 0
                    ? `${formatMoney(bank.headroom)} before the limit`
                    : `${formatMoney(bank.limit)} overdraft available`}
              </Caption>
            }
          />
          <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.bank}>
            <View style={styles.bankRow}>
              <View>
                <Label>Balance</Label>
                <DisplayText
                  size={type.numberLg}
                  weight={800}
                  color={bank.balance < 0 ? colors.warn : colors.text}
                >
                  {formatMoney(bank.balance)}
                </DisplayText>
              </View>
              {bank.balance < 0 ? (
                <View style={styles.right}>
                  <Label>Overdraft limit</Label>
                  <DisplayText size={type.numberLg} weight={800} align="right">
                    {formatMoney(bank.limit)}
                  </DisplayText>
                </View>
              ) : null}
            </View>
            {bank.balance < 0 ? (
              <>
                <View style={styles.bar}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${fill * 100}%` },
                      {
                        backgroundColor: past
                          ? colors.bad
                          : bank.balance < 0
                            ? colors.warn
                            : colors.good,
                      },
                    ]}
                  />
                  <View style={[styles.barZero, { left: "50%" }]} />
                </View>
                <View style={styles.bankRow}>
                  <Caption>−{formatMoney(bank.limit)}</Caption>
                  <Caption>0</Caption>
                  <Caption>+{formatMoney(bank.limit)}</Caption>
                </View>
              </>
            ) : null}
          </Pane>

          <PnlSection
            title={`${monthName} so far`}
            pnl={pnl}
            empty="Nothing has moved yet this month."
          />
          <PnlSection
            title="Season so far"
            pnl={season}
            empty="Nothing has moved yet this season."
          />

          <SectionHeader title="Training fee" right={<Caption>per horse per day</Caption>} />
          <Pane paddingVertical={12} paddingHorizontal={14} contentStyle={styles.fee}>
            <View style={styles.feeRow}>
              <Button
                label="−"
                variant="secondary"
                height={44}
                accessibilityLabel="Lower the fee by five pounds"
                disabled={fee - FEE.step < band.min}
                onPress={() => changeFee(fee - FEE.step)}
              />
              <View style={styles.feeValue}>
                <DisplayText size={30} weight={800} tracking={0}>
                  {formatMoney(fee)}
                </DisplayText>
                <Caption>
                  band {formatMoney(band.min)}–{formatMoney(band.max)} · going rate{" "}
                  {formatMoney(band.typical)}
                </Caption>
              </View>
              <Button
                label="+"
                variant="secondary"
                height={44}
                accessibilityLabel="Raise the fee by five pounds"
                disabled={fee + FEE.step > band.max}
                onPress={() => changeFee(fee + FEE.step)}
              />
            </View>
            <View style={styles.bandTrack}>
              <View
                style={[
                  styles.bandMark,
                  {
                    left: `${((band.typical - band.min) / Math.max(1, band.max - band.min)) * 100}%`,
                  },
                ]}
              />
              <View
                style={[
                  styles.bandThumb,
                  { left: `${((fee - band.min) / Math.max(1, band.max - band.min)) * 100}%` },
                ]}
              />
            </View>
            <Caption>{feeWords(fee, band)}</Caption>
            <Caption color={colors.faint}>
              The band follows the yard's reputation ({Math.round(stable.reputation)}). A new fee
              applies from the next invoice.
            </Caption>
          </Pane>

          <SectionHeader
            title="Statements"
            right={
              <Caption>
                {statements.length === 0 ? "first on the 1st" : `${statements.length}`}
              </Caption>
            }
          />
          <Pane>
            {statements.length === 0 ? (
              <BodyText color={colors.muted} style={styles.empty}>
                The secretary writes on the first of each month.
              </BodyText>
            ) : null}
            {statements.slice(0, 6).map((m, i) => (
              <MessageRow
                key={m.id}
                message={m}
                from={
                  m.from_person ? (world.people.find((p) => p.id === m.from_person) ?? null) : null
                }
                last={i === Math.min(statements.length, 6) - 1}
                onPress={() => router.push({ pathname: "/message/[id]", params: { id: m.id } })}
              />
            ))}
          </Pane>
        </>
      ) : null}

      <SectionHeader title="The office" />
      <Pane>
        <ListRow
          title="Careers"
          subtitle="Save and switch career, or start another"
          chevron
          onPress={() => void closeCareer()}
        />
        <ListRow
          title="Developer"
          subtitle="Seed, saves, API health, UI gallery"
          chevron
          onPress={() => router.push("/dev")}
          last
        />
      </Pane>
      <Caption color={colors.faint} style={shadow.text}>
        Today {formatShortDate(world.current_date)}
      </Caption>
      {retaining ? (
        <RetainSheet jockey={retaining} visible onClose={() => setRetaining(null)} />
      ) : null}
    </Screen>
  );
}

/** A ledger summary: the header with the net, then income and costs with their totals. */
function PnlSection({ title, pnl, empty }: { title: string; pnl: Pnl; empty: string }) {
  return (
    <>
      <SectionHeader
        title={title}
        right={
          <Caption color={pnl.net >= 0 ? colors.good : colors.bad}>
            net {pnl.net >= 0 ? "+" : "−"}
            {formatMoney(Math.abs(pnl.net))}
          </Caption>
        }
      />
      <Pane paddingVertical={6} paddingHorizontal={14}>
        {pnl.income.length === 0 && pnl.costs.length === 0 ? (
          <BodyText color={colors.muted} style={styles.empty}>
            {empty}
          </BodyText>
        ) : null}
        {pnl.income.map((l) => (
          <Line key={l.label} label={l.label} amount={l.amount} tone={colors.good} />
        ))}
        {pnl.income.length > 0 ? (
          <Line label="Income" amount={pnl.income_total} tone={colors.good} total />
        ) : null}
        {pnl.costs.map((l) => (
          <Line key={l.label} label={l.label} amount={-l.amount} />
        ))}
        {pnl.costs.length > 0 ? <Line label="Costs" amount={-pnl.costs_total} total /> : null}
      </Pane>
    </>
  );
}

function Line({
  label,
  amount,
  tone,
  total = false,
}: {
  label: string;
  amount: number;
  tone?: string;
  total?: boolean;
}) {
  return (
    <View style={[styles.line, total && styles.lineTotal]}>
      <BodyText
        size={type.row}
        color={total ? colors.text : colors.label}
        weight={total ? 700 : 400}
      >
        {label}
      </BodyText>
      <DisplayText
        size={total ? type.numberMd : type.numberSm}
        weight={total ? 800 : 700}
        color={tone ?? (amount < 0 ? colors.textSoft : colors.text)}
        tracking={0}
      >
        {amount < 0 ? "−" : ""}
        {formatMoney(Math.abs(amount))}
      </DisplayText>
    </View>
  );
}

const styles = StyleSheet.create({
  jFilters: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  licence: { gap: 2 },
  historyEmpty: { padding: 14 },
  tableRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  ourRow: { backgroundColor: lines.ourTint, marginHorizontal: -12, paddingHorizontal: 12 },
  lastRow: {},
  rank: { width: 18 },
  flex: { flex: 1, minWidth: 0 },
  tableCell: { width: 54 },
  prize: { width: 64 },
  tableNote: { paddingHorizontal: 4 },
  bank: { gap: 8 },
  bankRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  right: { alignItems: "flex-end" },
  bar: {
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(0,0,0,0.45)",
    overflow: "hidden",
  },
  barFill: { height: 10, borderRadius: 5 },
  barZero: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    backgroundColor: "rgba(255,255,255,0.7)",
  },
  empty: { paddingVertical: 10 },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: lines.row,
  },
  lineTotal: { borderBottomWidth: 0, paddingBottom: 10 },
  fee: { gap: 10 },
  feeRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  feeValue: { flex: 1, alignItems: "center" },
  bandTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(0,0,0,0.45)",
    marginHorizontal: 6,
  },
  bandMark: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  bandThumb: {
    position: "absolute",
    top: -4,
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: "#ffffff",
  },
});
