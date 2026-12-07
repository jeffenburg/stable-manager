import {
  courseCharacterWords,
  eligibilityContext,
  entriesOpenAt,
  formatWeight,
  isEligible,
  isGameOver,
  silksFor,
  targetOf,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../../components/PlayerHeader";
import { BookingSheet } from "../../components/racing/BookingSheet";
import { EntrySheet } from "../../components/racing/EntrySheet";
import { PatternMasthead } from "../../components/racing/PatternMasthead";
import { RaceOrders } from "../../components/racing/RaceOrders";
import { TargetSheet } from "../../components/racing/TargetSheet";
import { WithdrawLink } from "../../components/racing/WithdrawLink";
import { Silks } from "../../components/Silks";
import {
  formatDayMonth,
  formatMoney,
  formatMoneyCompact,
  formatPersonShort,
  formatShortDate,
} from "../../lib/format";
import { ageSex } from "../../lib/horse";
import { meetingWords } from "../../lib/meetings";
import {
  acceptsEntries,
  assistantsView,
  DEFAULT_RACECARD_SORT,
  entriesLine,
  feeToday,
  goingColour,
  goingShort,
  goingTerm,
  nextRacecardSort,
  type RacecardSort,
  raceContext,
  racecardRows,
  raceStatusLine,
  sortRacecardRows,
} from "../../lib/racecard";
import {
  conditionsLine,
  distanceLabel,
  prizeBreakdown,
  raceTitle,
  shortTrackName,
} from "../../lib/races";
import { SURFACE_COLOUR, SURFACE_LABEL } from "../../lib/replay";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  Label,
  lines,
  Pane,
  RacecardHeader,
  RacecardRow,
  Screen,
  SectionHeader,
  shadow,
  space,
  type,
} from "../../ui";

/**
 * The race: conditions, course and prize money before the field forms; the
 * entries so far once anyone is in; the racecard once declared (DESIGN.md §14).
 * "Enter a horse" works while the race takes entries. The tick runs the race on its
 * day; once it is run the card offers the Result first and "Watch again" for the replay
 * (3 Dec 2026: it used to say "Go racing" after a race the player had just watched).
 */
/** "7/2", "5/4 F": the price as the card shows it. */
function priceLabel(price: { fraction: string; favourite: string | null } | null): string | null {
  if (!price) return null;
  return price.favourite ? `${price.fraction} ${price.favourite}` : price.fraction;
}

export default function RaceScreen() {
  // `horse`: opened from that horse's Find a race; its sheets offer it alone (7 Dec 2026).
  const { id, horse: fromHorse } = useLocalSearchParams<{ id: string; horse?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  const stable = usePlayerStable();
  const myHorses = usePlayerHorses();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [aimOpen, setAimOpen] = useState(false);
  const [booking, setBooking] = useState<string | null>(null);
  const askJockey = useWorldStore((s) => s.askJockey);
  const [sort, setSort] = useState<RacecardSort>(DEFAULT_RACECARD_SORT);

  const data = useMemo(() => {
    if (!world || !id) return null;
    const ctx = raceContext(world, id);
    if (!ctx) return null;
    const rows = racecardRows(world, ctx.race, playerStableId);
    return { ctx, rows };
  }, [world, id, playerStableId]);

  if (!world || !data) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Race not found.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const { ctx, rows } = data;
  const { race, fixture, track, course, jurisdiction } = ctx;
  const declared = race.status === "declared" || race.status === "run";
  const ours = rows.filter((r) => r.ours);
  // Opened from a horse (7 Dec 2026): the button names it and goes straight to its entry.
  const fromHorseName = fromHorse ? world.horses.find((h) => h.id === fromHorse)?.name : undefined;
  const fromHorseIn = fromHorse ? ours.some((r) => r.horse.id === fromHorse) : false;
  const prizes = prizeBreakdown(race.prize_fund, jurisdiction.rules.prize_distribution);
  const courseNote = `${describeCourse(course.handedness, course.straight_length_f)} ${courseCharacterWords(course, race.distance_f, ctx.going)}`;
  const raceDay = fixture.date === world.current_date;
  const open = acceptsEntries(race, world.current_date, fixture.date);
  const opens = entriesOpenAt(race, fixture.date);
  const beforeOpen = world.current_date < opens;
  const fee = feeToday(ctx, world.current_date);
  const supplementary = open && world.current_date > race.entries_close_at;
  const entries = entriesLine(race, world.current_date);
  // Something left to enter: one of ours that is eligible and not already in.
  const inRace = new Set(rows.map((r) => r.horse.id));
  const canEnter =
    open &&
    !isGameOver(world) &&
    myHorses.some(
      (h) =>
        !inRace.has(h.id) && isEligible(h, race, eligibilityContext(world, fixture.date)).eligible,
    );
  const aimed = myHorses.filter((h) => targetOf(h) === race.id).length;
  const canAim = (open || beforeOpen) && !raceDay && !isGameOver(world);
  const assistant = world.people.find(
    (p) =>
      p.role === "staff" &&
      p.stable_id === stable?.id &&
      p.attributes.staff_role === "assistant_trainer",
  );

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {race.status === "run" ? (
            <>
              <Button
                label="Watch again"
                variant="secondary"
                flex
                onPress={() =>
                  router.push({
                    pathname: "/race/live/[id]",
                    params: { id: race.id, mode: "watch" },
                  })
                }
              />
              <Button
                label="Result"
                flex
                onPress={() =>
                  router.push({
                    pathname: "/race/live/[id]",
                    params: { id: race.id, mode: "result" },
                  })
                }
              />
            </>
          ) : declared ? (
            <>
              <Button
                label="Instructions"
                variant="secondary"
                flex
                disabled={ours.length === 0}
                onPress={() =>
                  router.push({ pathname: "/race/prerace/[id]", params: { id: race.id } })
                }
              />
              <Button
                label="Go racing"
                flex
                disabled={ours.length === 0 || !raceDay}
                onPress={() =>
                  router.push({ pathname: "/race/prerace/[id]", params: { id: race.id } })
                }
              />
            </>
          ) : (
            <>
              {canAim ? (
                <Button
                  label={aimed > 0 ? `Aimed · ${aimed}` : "Aim"}
                  variant="secondary"
                  onPress={() => setAimOpen(true)}
                />
              ) : null}
              <Button
                label={
                  beforeOpen
                    ? `Entries open ${formatDayMonth(opens)}`
                    : fromHorseName
                      ? fromHorseIn
                        ? `Entered · ${fromHorseName}`
                        : `Enter ${fromHorseName}`
                      : ours.length > 0
                        ? canEnter
                          ? `Entered ${ours.length} · enter another`
                          : `Entered ${ours.length}`
                        : "Enter a horse"
                }
                variant={(fromHorseName ? fromHorseIn : ours.length > 0) ? "secondary" : "primary"}
                flex
                disabled={!canEnter || fromHorseIn}
                onPress={() => setSheetOpen(true)}
              />
            </>
          )}
        </View>
      }
    >
      {/* No back chevron (6 Dec 2026): the phone's Back does it. */}
      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          {race.pattern_level === null ? (
            <>
              <DisplayText
                size={15}
                weight={700}
                uppercase
                tracking={0.06}
                color={colors.textSoft}
                style={shadow.text}
              >
                {formatShortDate(fixture.date)} · {race.off_time} · {shortTrackName(track.name)}
                {meetingWords(fixture) ? ` · ${meetingWords(fixture)}` : ""}
              </DisplayText>
              <DisplayText
                size={type.screenTitleLong}
                weight={800}
                uppercase
                tracking={0.01}
                style={shadow.text}
              >
                {raceTitle(race)}
              </DisplayText>
              <BodyText
                size={type.row}
                color={colors.textSoft}
                style={[shadow.text, styles.subtitle]}
              >
                {[conditionsLine(race), formatMoney(race.prize_fund), raceStatusLine(race, rows)]
                  .filter(Boolean)
                  .join(" · ")}
              </BodyText>
              {entries ? (
                <BodyText size={type.row} weight={700} style={shadow.text}>
                  {entries}
                </BodyText>
              ) : null}
            </>
          ) : null}
        </View>
      </View>
      {race.pattern_level !== null ? (
        <PatternMasthead
          race={race}
          level={race.pattern_level}
          when={`${formatShortDate(fixture.date)} · ${race.off_time}`}
          where={meetingWords(fixture) ? `${track.name} · ${meetingWords(fixture)}` : track.name}
          line={[conditionsLine(race), raceStatusLine(race, rows)].filter(Boolean).join(" · ")}
          entries={entries}
          winnerPrize={prizes[0]?.amount ?? 0}
        />
      ) : null}

      <HeadlineStrip
        items={[
          {
            value: distanceLabel(race),
            label: SURFACE_LABEL[course.surface],
            dot: SURFACE_COLOUR[course.surface],
          },
          {
            value: goingShort(goingTerm(ctx)),
            label: ctx.goingAnnounced ? "Going" : "Forecast",
            color: goingColour(ctx.going, course.surface === "turf" ? "turf" : "aw"),
          },
          { value: formatMoneyCompact(prizes[0]?.amount ?? 0), label: "Winner" },
          declared
            ? { value: String(rows.length), label: "Runners" }
            : {
                value: String(rows.length),
                label: "Entered",
                color: ours.length > 0 ? colors.accent : undefined,
              },
          // The fee only while an entry can still be made, and last.
          ...(open
            ? [{ value: formatMoneyCompact(fee), label: supplementary ? "Supp. fee" : "Entry fee" }]
            : []),
        ]}
      />

      <Pane paddingVertical={9} paddingHorizontal={12} leftBorder={colors.good}>
        <BodyText size={12} color={colors.textSoft}>
          <DisplayText size={13} weight={700} uppercase tracking={0.05}>
            {course.name}{" "}
          </DisplayText>
          {courseNote}
        </BodyText>
      </Pane>

      {rows.length > 0 ? (
        <>
          <SectionHeader
            title={declared ? "Racecard" : "Entries so far"}
            right={
              !declared && race.status === "entries_closed" ? (
                <Label>Declarations {formatDayMonth(race.decs_close_at)}</Label>
              ) : undefined
            }
          />
          <Pane>
            <RacecardHeader
              hasLeading
              hasOdds={declared}
              sort={sort}
              onSort={(key) => setSort((s) => nextRacecardSort(s, key))}
            />
            {sortRacecardRows(rows, sort).map((row, i) => (
              <RacecardRow
                key={row.entry.id}
                number={row.number}
                leading={(() => {
                  const spec = silksFor(world, row.horse);
                  return spec ? <Silks spec={spec} size={26} framed={false} /> : null;
                })()}
                name={row.horse.name}
                subtitle={
                  <Caption numberOfLines={1}>
                    {row.jockey ? (
                      <>
                        {formatPersonShort(row.jockey.first_name, row.jockey.last_name)}
                        {row.claim > 0 ? (
                          <Caption color={colors.good}> ({row.claim})</Caption>
                        ) : null}
                        {" · "}
                      </>
                    ) : null}
                    {ageSex(row.horse, fixture.date)}
                  </Caption>
                }
                odds={declared ? priceLabel(row.price) : undefined}
                or={row.mark}
                weight={row.weight_lb === null ? "" : formatWeight(row.weight_lb)}
                draw={row.draw}
                ours={row.ours}
                onPress={() =>
                  router.push({ pathname: "/horse/[id]", params: { id: row.horse.id } })
                }
                last={i === rows.length - 1}
              />
            ))}
          </Pane>
        </>
      ) : null}

      <RaceOrders race={race} rows={rows} />

      {ours.map((row) => (
        <Pane
          key={row.entry.id}
          paddingVertical={9}
          paddingHorizontal={12}
          leftBorder={colors.accent}
        >
          <BodyText size={12} italic color={colors.textSoft}>
            "{assistantsView(row.horse, ctx, row.draw, rows.length)}"{" "}
            <BodyText size={12} color={colors.muted}>
              — {assistant ? assistant.first_name : "the yard"}
              {ours.length > 1 ? `, on ${row.horse.name}` : ""}
            </BodyText>
          </BodyText>
          {/* The jockey (DESIGN.md §7 "Booking a jockey"): booked, asked, or still to book. */}
          {race.status === "scheduled" ||
          race.status === "entries_open" ||
          race.status === "entries_closed" ? (
            <View style={styles.jockeyRow}>
              <Caption style={styles.flex} numberOfLines={2}>
                {(() => {
                  const booked = row.entry.jockey_person
                    ? world.people.find((p) => p.id === row.entry.jockey_person)
                    : null;
                  const asked = row.entry.booking
                    ? world.people.find((p) => p.id === row.entry.booking?.jockey_id)
                    : null;
                  if (asked)
                    return `Asked ${asked.first_name} ${asked.last_name}: the answer comes overnight`;
                  if (booked) return `Jockey: ${booked.first_name} ${booked.last_name}`;
                  return "Jockey: not booked. The office books one at declarations if you don't.";
                })()}
              </Caption>
              {row.entry.booking ? null : (
                <Button
                  label={row.entry.jockey_person ? "Change" : "Book"}
                  variant="secondary"
                  height={32}
                  onPress={() => setBooking(row.entry.id)}
                />
              )}
            </View>
          ) : null}
          {race.status !== "run" ? (
            <WithdrawLink
              entryId={row.entry.id}
              horse={row.horse}
              raceWords={`${raceTitle(race)} at ${shortTrackName(track.name)} on ${formatShortDate(fixture.date)}`}
            />
          ) : null}
        </Pane>
      ))}

      <SectionHeader title="Prize money" />
      <Pane paddingVertical={6} paddingHorizontal={14}>
        {prizes.map((p, i) => (
          <View key={p.place} style={[styles.kv, i < prizes.length - 1 && styles.kvDivider]}>
            <BodyText size={type.row} color={colors.label}>
              {p.place}
            </BodyText>
            <DisplayText size={type.numberMd} weight={700}>
              {formatMoney(p.amount)}
            </DisplayText>
          </View>
        ))}
      </Pane>
      <View style={{ height: space[2] }} />

      {booking ? (
        <BookingSheet
          entryId={booking}
          horseName={ours.find((r) => r.entry.id === booking)?.horse.name ?? ""}
          visible
          onAsk={(o) => {
            askJockey(booking, o.jockey.id);
            showToast(`Asked ${o.jockey.last_name}`, "The agent answers overnight");
            setBooking(null);
          }}
          onClose={() => setBooking(null)}
        />
      ) : null}
      {canAim ? (
        <TargetSheet
          ctx={ctx}
          visible={aimOpen}
          onClose={() => setAimOpen(false)}
          onlyHorseId={fromHorse}
        />
      ) : null}
      {!declared ? (
        <EntrySheet
          ctx={ctx}
          fee={fee}
          entered={new Set(rows.map((r) => r.horse.id))}
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onlyHorseId={fromHorse}
        />
      ) : null}
    </Screen>
  );
}

/** "Left-handed, 4.5f home straight." The ratings do the rest in courseCharacterWords. */
function describeCourse(handedness: "left" | "right" | "straight", straightF: number): string {
  if (handedness === "straight") return "Straight course.";
  const hand = handedness === "left" ? "Left" : "Right";
  return `${hand}-handed, ${straightF % 1 === 0 ? straightF : straightF.toFixed(1)}f home straight.`;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  jockeyRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  titleText: { flex: 1, minWidth: 0 },
  subtitle: { marginTop: 4 },
  kv: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 7,
  },
  kvDivider: { borderBottomWidth: 1, borderBottomColor: lines.row },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
