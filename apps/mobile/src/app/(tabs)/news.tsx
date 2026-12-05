import {
  columnDays,
  columnFor,
  columnist,
  followingRows,
  formatLengths,
  type Horse,
  paperPieces,
} from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FollowSheet } from "../../components/news/FollowSheet";
import {
  Body,
  Byline,
  Hairline,
  Headline,
  Kicker,
  PAPER,
  Paper,
  type PaperSection,
  Rule,
} from "../../components/news/Paper";
import { PlayerHeader } from "../../components/PlayerHeader";
import {
  issueNumber,
  lastRacingDay,
  mastheadGoing,
  paperDateline,
  paperResults,
  racingDaysBefore,
} from "../../lib/paper";
import { shortTrackName } from "../../lib/races";
import { placingWords } from "../../lib/tick-log";
import { useWorldStore } from "../../state/world-store";
import { Screen } from "../../ui";

/**
 * News: the paper (DESIGN.md §12 "The paper", §14 "News"; brief 6.3b §7). Built 4 Dec 2026
 * with the shell and the Results section; Today, the Column and Following fill as the
 * paper's sources arrive (brief §1, §4). Archive steps the results back a racing day.
 */
export default function NewsScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const [section, setSection] = useState<PaperSection>("today");
  const [resultsDay, setResultsDay] = useState<string | null>(null);
  const [followTarget, setFollowTarget] = useState<Horse | null>(null);
  // Select the stored list (a stable reference) and build the set in a memo: a selector that
  // returns a new Set re-renders forever (4 Dec 2026).
  const followingList = useWorldStore((s) => s.world?.player?.following);
  const followedIds = useMemo(
    () => new Set((followingList ?? []).map((f) => f.horse_id)),
    [followingList],
  );
  const following = useMemo(() => (world ? followingRows(world) : []), [world]);
  const today = world?.current_date ?? "";
  const latest = useMemo(() => (world ? lastRacingDay(world) : null), [world]);
  const day = resultsDay ?? latest;
  const results = useMemo(() => (world && day ? paperResults(world, day) : []), [world, day]);
  const archive = useMemo(() => (world ? racingDaysBefore(world, today) : []), [world, today]);
  // Today's pieces are written about the latest racing day: the paper comes out the morning after.
  const pieces = useMemo(
    () => (world && latest ? paperPieces(world, latest) : []),
    [world, latest],
  );

  const columns = useMemo(
    () =>
      world
        ? columnDays(world)
            .map((d) => columnFor(world, d))
            .filter((x): x is NonNullable<typeof x> => x !== null)
        : [],
    [world],
  );
  if (!world) return null;
  const ordinal = (n: number) => {
    const v = n % 100;
    return `${n}${v >= 11 && v <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th")}`;
  };
  const previous = day ? racingDaysBefore(world, day, 1)[0] : undefined;

  return (
    <Screen header={<PlayerHeader />} topInset={false} scroll={false}>
      <Paper
        dateline={paperDateline(today)}
        issue={issueNumber(world)}
        going={mastheadGoing(world)}
        section={section}
        onSection={(s) => {
          setSection(s);
          if (s === "results") setResultsDay(null);
        }}
        footerLeft={section === "results" && previous ? "Yesterday's paper" : undefined}
        onFooterLeft={previous ? () => setResultsDay(previous) : undefined}
      >
        {section === "results" ? (
          <>
            <Kicker>Results · {day ? paperDateline(day) : "no racing yet"}</Kicker>
            {results.length === 0 ? (
              <Body style={styles.empty}>
                No results to print. The season's first meetings are to come.
              </Body>
            ) : null}
            {results.map((meeting, mi) => (
              <View key={meeting.track.id}>
                {mi > 0 ? <Rule /> : null}
                <Headline size={18}>
                  {meeting.track.name}
                  <Text style={styles.goingTag}> · {meeting.going}</Text>
                </Headline>
                {meeting.rows.map((row, i) => (
                  <View key={row.race.id}>
                    {i > 0 ? <Hairline /> : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${row.race.off_time} ${row.title}, won by ${row.winner}`}
                      onPress={() =>
                        router.push({
                          pathname: "/race/live/[id]",
                          params: { id: row.race.id, mode: "result" },
                        })
                      }
                      style={styles.resultRow}
                    >
                      <Text style={styles.time}>{row.race.off_time}</Text>
                      <View style={styles.resultText}>
                        <Body size={11} style={styles.raceLine}>
                          {row.title} · {row.distance} · {row.runners} ran
                        </Body>
                        <Body size={12}>
                          <Text style={styles.bold}>{row.winner}</Text>
                          {row.sp ? ` (${row.sp})` : ""}
                          {row.margin > 0 ? ` by ${formatLengths(row.margin)}` : ""}
                          {row.jockey ? ` · ${row.jockey}` : ""}
                        </Body>
                        {row.ours.length > 0 ? (
                          <Body size={11} style={styles.ours}>
                            {row.ours
                              .map(
                                (o) =>
                                  `${o.name} ${o.position === 1 ? "won" : ordinal(o.position)}`,
                              )
                              .join(" · ")}
                          </Body>
                        ) : null}
                      </View>
                    </Pressable>
                  </View>
                ))}
              </View>
            ))}
            {archive.length > 0 && section === "results" ? (
              <>
                <Rule />
                <Kicker muted>Earlier editions</Kicker>
                <View style={styles.archiveRow}>
                  {archive.map((d) => (
                    <Pressable
                      key={d}
                      accessibilityRole="button"
                      onPress={() => setResultsDay(d)}
                      hitSlop={6}
                    >
                      <Text style={[styles.archiveLink, d === day && styles.archiveOn]}>
                        {paperDateline(d).split(" ").slice(0, 2).join(" ")}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </>
        ) : null}
        {section === "today" ? (
          pieces.length === 0 ? (
            <>
              <Kicker>Today</Kicker>
              <Headline size={20}>Nothing to report</Headline>
              <Body style={styles.lead}>
                No racing worth a line yet. The paper writes the morning after a meeting: a pattern
                race, a wide-margin winner, a two-year-old winning first time out, and this yard
                when it has earned it.
              </Body>
            </>
          ) : (
            pieces.map((p, i) => (
              <View key={p.id}>
                {i === 1 ? <Rule /> : i > 1 ? <Hairline /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={p.headline}
                  onPress={() =>
                    p.race_id
                      ? router.push({
                          pathname: "/race/live/[id]",
                          params: { id: p.race_id, mode: "result" },
                        })
                      : undefined
                  }
                >
                  <Kicker>{p.kicker}</Kicker>
                  <Headline size={i === 0 ? 22 : 15}>{p.headline}</Headline>
                  <Byline>{p.ours && i === 0 ? "By our racing staff" : p.dateline}</Byline>
                  {i === 0 ? (
                    <View style={styles.leadBody}>
                      <Text style={styles.dropCap}>{p.body.charAt(0)}</Text>
                      <Body style={styles.leadText}>{p.body.slice(1)}</Body>
                    </View>
                  ) : (
                    <Body size={11} style={styles.lead}>
                      {p.body}
                    </Body>
                  )}
                </Pressable>
              </View>
            ))
          )
        ) : null}
        {section === "column" ? (
          columns.length === 0 ? (
            <>
              <Kicker>The column · Saturdays</Kicker>
              <Headline size={20}>No column yet</Headline>
              <Body style={styles.lead}>
                {columnist(world)} writes on Saturdays once the season has a week of racing in it.
              </Body>
            </>
          ) : (
            columns.map((c, i) => (
              <View key={c.date}>
                {i > 0 ? <Rule /> : null}
                <Kicker>
                  {i === 0 ? "The column" : "Earlier"} · {paperDateline(c.date)}
                </Kicker>
                <Headline size={i === 0 ? 22 : 16}>{c.headline}</Headline>
                <Byline>By {c.writer}</Byline>
                {c.tip ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      const h = world.horses.find((x) => x.id === c.tip?.horse_id);
                      if (h) setFollowTarget(h);
                    }}
                    style={styles.tipRow}
                  >
                    <Text style={styles.tipText}>
                      {followedIds.has(c.tip.horse_id) ? "★ Following" : "☆ Follow"} {c.tip.name}
                      {" · the column's one to follow"}
                    </Text>
                  </Pressable>
                ) : null}
                {c.paragraphs.map((p, j) => (
                  <Pressable
                    key={`${c.date}/${p.topic}/${p.text.slice(0, 24)}`}
                    accessibilityRole={p.horse_id ? "button" : undefined}
                    disabled={!p.horse_id}
                    onPress={() =>
                      p.horse_id
                        ? router.push({ pathname: "/horse/[id]", params: { id: p.horse_id } })
                        : undefined
                    }
                  >
                    {i === 0 && j === 0 ? (
                      <View style={styles.leadBody}>
                        <Text style={styles.dropCap}>{p.text.charAt(0)}</Text>
                        <Body style={styles.leadText}>{p.text.slice(1)}</Body>
                      </View>
                    ) : (
                      <Body size={i === 0 ? 12 : 11} style={styles.lead}>
                        {p.text}
                      </Body>
                    )}
                  </Pressable>
                ))}
              </View>
            ))
          )
        ) : null}
        {section === "following" ? (
          following.length === 0 ? (
            <>
              <Kicker>Following</Kicker>
              <Headline size={20}>Nobody followed yet</Headline>
              <Body style={styles.lead}>
                Follow a horse from its page, from a result's star, or from the column's tip. The
                one that thrashed you will be listed here with your note, and the office will write
                when it runs again.
              </Body>
            </>
          ) : (
            <>
              <Kicker>Following · {following.length}</Kicker>
              {following.map((row, i) => (
                <View key={row.horse.id}>
                  {i > 0 ? <Hairline /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${row.horse.name}`}
                    onPress={() =>
                      router.push({ pathname: "/horse/[id]", params: { id: row.horse.id } })
                    }
                    style={styles.followRow}
                  >
                    <View style={styles.followText}>
                      <Headline size={16}>
                        {row.horse.name}
                        {row.mark !== null ? ` · OR ${row.mark}` : ""}
                      </Headline>
                      <Body size={11}>
                        {row.trainer}
                        {row.lastRun
                          ? ` · last ran ${paperDateline(row.lastRun.date)}, ${placingWords(row.lastRun.position, row.lastRun.runners)}`
                          : " · unraced on your watch"}
                      </Body>
                      <Body size={11}>
                        {row.next
                          ? `Next: ${row.next.race.name}, ${shortTrackName(world.tracks.find((t) => t.id === row.next?.race.track_id)?.name ?? "")}, ${paperDateline(row.next.date)}`
                          : "No entry yet"}
                      </Body>
                      {row.follow.note ? (
                        <Body size={11} style={styles.note}>
                          "{row.follow.note}"
                        </Body>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit the note on ${row.horse.name}`}
                      hitSlop={8}
                      onPress={() => setFollowTarget(row.horse)}
                      style={styles.followEdit}
                    >
                      <Text style={styles.followEditText}>Note</Text>
                    </Pressable>
                  </Pressable>
                </View>
              ))}
            </>
          )
        ) : null}
        {followTarget ? (
          <FollowSheet horse={followTarget} visible onClose={() => setFollowTarget(null)} />
        ) : null}
        {section === "archive" ? (
          <>
            <Kicker>Archive</Kicker>
            {archive.length === 0 ? (
              <Body style={styles.lead}>No earlier editions yet.</Body>
            ) : (
              archive.map((d, i) => (
                <View key={d}>
                  {i > 0 ? <Hairline /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setResultsDay(d);
                      setSection("results");
                    }}
                    style={styles.archiveItem}
                  >
                    <Headline size={15}>{paperDateline(d)}</Headline>
                    <Body size={11} style={styles.lead}>
                      Results · {paperResults(world, d).reduce((n, m) => n + m.rows.length, 0)}{" "}
                      races at{" "}
                      {paperResults(world, d)
                        .map((m) => shortTrackName(m.track.name))
                        .join(", ")}
                    </Body>
                  </Pressable>
                </View>
              ))
            )}
          </>
        ) : null}
      </Paper>
      <View style={styles.bottomGap} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { marginTop: 8 },
  lead: { marginTop: 6 },
  goingTag: { fontFamily: PAPER.fonts.italic, fontSize: 12, color: PAPER.faint },
  resultRow: { flexDirection: "row", gap: 10, paddingVertical: 4 },
  time: {
    fontFamily: PAPER.fonts.kicker,
    fontSize: 13,
    color: PAPER.faint,
    width: 38,
    marginTop: 2,
  },
  resultText: { flex: 1, minWidth: 0 },
  raceLine: { color: PAPER.faint },
  bold: { fontFamily: PAPER.fonts.bold },
  ours: { color: PAPER.ours, fontFamily: PAPER.fonts.bold },
  archiveRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 },
  archiveLink: { fontFamily: PAPER.fonts.italic, fontSize: 11, color: PAPER.faint },
  archiveOn: { color: PAPER.ink, textDecorationLine: "underline" },
  archiveItem: { paddingVertical: 4 },
  bottomGap: { height: 10 },
  leadBody: { flexDirection: "row", alignItems: "flex-start", marginTop: 8 },
  dropCap: {
    fontFamily: PAPER.fonts.mast,
    fontSize: 34,
    lineHeight: 34,
    color: PAPER.ink,
    marginRight: 5,
    marginTop: 2,
  },
  leadText: { flex: 1 },
  followRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 8 },
  followText: { flex: 1, gap: 2 },
  note: { fontStyle: "italic" },
  followEdit: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "#8a7f6a",
    borderRadius: 3,
  },
  followEditText: { fontSize: 11, color: "#5a5247", fontWeight: "700", letterSpacing: 0.5 },
  tipRow: { paddingVertical: 6 },
  tipText: { fontSize: 12, color: "#7a2e1d", fontWeight: "700" },
});
