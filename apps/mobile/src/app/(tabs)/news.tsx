import { formatLengths } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Body,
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
  const [section, setSection] = useState<PaperSection>("results");
  const [resultsDay, setResultsDay] = useState<string | null>(null);
  const today = world?.current_date ?? "";
  const latest = useMemo(() => (world ? lastRacingDay(world) : null), [world]);
  const day = resultsDay ?? latest;
  const results = useMemo(() => (world && day ? paperResults(world, day) : []), [world, day]);
  const archive = useMemo(() => (world ? racingDaysBefore(world, today) : []), [world, today]);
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
                        router.push({ pathname: "/race/[id]", params: { id: row.race.id } })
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
          <>
            <Kicker>Today</Kicker>
            <Headline size={20}>The presses are warming up</Headline>
            <Body style={styles.lead}>
              The paper's writers arrive with the next build: two to four pieces a day on the racing
              that matters, mostly about other people, and about you when you have earned it. The
              results are in already, under Results.
            </Body>
          </>
        ) : null}
        {section === "column" ? (
          <>
            <Kicker>The column · Saturdays</Kicker>
            <Headline size={20}>No column yet</Headline>
            <Body style={styles.lead}>
              A named writer with opinions on the handicapper, the going, a yard in form and a horse
              to follow, every Saturday, comes with the paper's next build.
            </Body>
          </>
        ) : null}
        {section === "following" ? (
          <>
            <Kicker>Following</Kicker>
            <Headline size={20}>Nobody followed yet</Headline>
            <Body style={styles.lead}>
              When horses can be followed, the one that thrashed you will be listed here with your
              note, and the paper will tell you when it runs again.
            </Body>
          </>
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
});
